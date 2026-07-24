import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { BaseProperty, BaseRow } from '@docmost/db/types/entity.types';
import { BasePropertyType, IBaseReferences } from '../base.types';

/**
 * Batch-resolve the person/page/user ids referenced by a page of rows into the
 * `references` side-table, so the client never N+1 fetches. Two queries total
 * (users, pages) regardless of row count.
 */
@Injectable()
export class ReferencesResolver {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async resolve(
    rows: BaseRow[],
    properties: BaseProperty[],
    workspaceId: string,
  ): Promise<IBaseReferences> {
    const personProps = properties.filter((p) => p.type === 'person');
    const pageProps = properties.filter(
      (p) => (p.type as BasePropertyType) === 'page',
    );

    const userIds = new Set<string>();
    const pageIds = new Set<string>();

    for (const row of rows) {
      // Always resolve editors/creators so lastEditedBy/system columns render.
      if (row.lastUpdatedById) userIds.add(row.lastUpdatedById);
      if (row.creatorId) userIds.add(row.creatorId);

      const cells = (row.cells as Record<string, unknown>) ?? {};
      for (const p of personProps) collectIds(cells[p.id], userIds);
      for (const p of pageProps) collectIds(cells[p.id], pageIds);
    }

    const [users, pages] = await Promise.all([
      this.loadUsers([...userIds], workspaceId),
      this.loadPages([...pageIds], workspaceId),
    ]);

    const refs: IBaseReferences = {};
    if (Object.keys(users).length) refs.users = users;
    if (Object.keys(pages).length) refs.pages = pages;
    return refs;
  }

  private async loadUsers(
    ids: string[],
    workspaceId: string,
  ): Promise<IBaseReferences['users']> {
    const out: NonNullable<IBaseReferences['users']> = {};
    if (ids.length === 0) return out;
    const rows = await this.db
      .selectFrom('users')
      .select(['id', 'name', 'avatarUrl'])
      .where('id', 'in', ids)
      .where('workspaceId', '=', workspaceId)
      .execute();
    for (const r of rows) {
      out[r.id] = { name: r.name ?? '', avatarUrl: r.avatarUrl ?? null };
    }
    return out;
  }

  private async loadPages(
    ids: string[],
    workspaceId: string,
  ): Promise<IBaseReferences['pages']> {
    const out: NonNullable<IBaseReferences['pages']> = {};
    if (ids.length === 0) return out;
    const rows = await this.db
      .selectFrom('pages')
      .select(['id', 'title', 'slugId', 'icon'])
      .where('id', 'in', ids)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .execute();
    for (const r of rows) {
      out[r.id] = {
        id: r.id,
        title: r.title ?? null,
        slugId: r.slugId,
        icon: r.icon ?? null,
      };
    }
    return out;
  }
}

function collectIds(value: unknown, into: Set<string>): void {
  if (value === null || value === undefined) return;
  if (Array.isArray(value)) {
    for (const v of value) if (typeof v === 'string' && v) into.add(v);
  } else if (typeof value === 'string' && value) {
    into.add(value);
  }
}
