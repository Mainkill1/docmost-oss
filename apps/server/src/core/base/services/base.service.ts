import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sql } from 'kysely';
import { InjectKysely } from 'nestjs-kysely';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { executeTx, dbOrTx } from '@docmost/db/utils';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { PageService } from '../../page/services/page.service';
import { PageAccessService } from '../../page/page-access/page-access.service';
import SpaceAbilityFactory from '../../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../casl/interfaces/space-ability.type';
import {
  generateBasePropertyId,
  generateBaseChoiceId,
} from '../../../common/helpers/nanoid.utils';
import { BasePropertyRepo } from '../repos/base-property.repo';
import { BaseRowRepo } from '../repos/base-row.repo';
import { BaseViewRepo } from '../repos/base-view.repo';
import { BaseAccessService } from './base-access.service';
import {
  csvCell,
  decodeBaseCursor,
  encodeBaseCursor,
  propertyToDto,
  viewToDto,
} from '../base.mappers';
import {
  CSV_EXPORT_BATCH,
  DEFAULT_BASE_LIMIT,
  MAX_BASE_LIMIT,
  defaultStatusChoices,
} from '../base.constants';
import {
  IBase,
  IBasePermissions,
  IBaseProperty,
  IBaseView,
  Paginated,
} from '../base.types';

export interface CreateBaseInput {
  parentPageId?: string;
  spaceId?: string;
  name?: string;
  description?: string;
  icon?: string;
  template?: 'kanban';
}

/** IBase plus the `id` alias the AGPL base-embed editor node expects. */
export type BaseCreateResult = IBase & { id: string };

@Injectable()
export class BaseService {
  constructor(
    private readonly pageService: PageService,
    private readonly pageRepo: PageRepo,
    private readonly pageAccessService: PageAccessService,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly accessService: BaseAccessService,
    private readonly propertyRepo: BasePropertyRepo,
    private readonly rowRepo: BaseRowRepo,
    private readonly viewRepo: BaseViewRepo,
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  // ---------------------------------------------------------------------------
  // Create / convert
  // ---------------------------------------------------------------------------

  async create(
    user: User,
    workspace: Workspace,
    input: CreateBaseInput,
  ): Promise<BaseCreateResult> {
    let spaceId = input.spaceId;
    let parentPageId: string | undefined;

    if (input.parentPageId) {
      const parent = await this.pageRepo.findById(input.parentPageId);
      if (!parent || parent.deletedAt || parent.workspaceId !== workspace.id) {
        throw new NotFoundException('Parent page not found');
      }
      await this.pageAccessService.validateCanEdit(parent, user);
      parentPageId = parent.id;
      spaceId = parent.spaceId;
    } else {
      if (!spaceId) {
        throw new BadRequestException('spaceId or parentPageId is required');
      }
      const ability = await this.spaceAbility.createForUser(user, spaceId);
      if (ability.cannot(SpaceCaslAction.Create, SpaceCaslSubject.Page)) {
        throw new ForbiddenException();
      }
    }

    const page = await executeTx(this.db, async (trx) => {
      const created = await this.pageService.create(
        user.id,
        workspace.id,
        {
          title: input.name?.trim() || 'Untitled',
          icon: input.icon,
          parentPageId,
          spaceId: spaceId!,
        },
        trx,
        true, // isBase
      );
      await this.seedBase(trx, created, user, input.template);
      return created;
    });

    const permissions: IBasePermissions = { canEdit: true, hasRestriction: false };
    const base = await this.buildBaseDto(page, permissions);
    return { ...base, id: page.id };
  }

  async convert(
    user: User,
    workspace: Workspace,
    input: { pageId: string; template?: 'kanban' },
  ): Promise<IBase> {
    const page = await this.pageRepo.findById(input.pageId);
    if (!page || page.deletedAt || page.workspaceId !== workspace.id) {
      throw new NotFoundException('Page not found');
    }
    if (page.isBase) {
      throw new BadRequestException('Page is already a base');
    }
    const { hasRestriction } = await this.pageAccessService.validateCanEdit(
      page,
      user,
    );

    await executeTx(this.db, async (trx) => {
      await dbOrTx(this.db, trx)
        .updateTable('pages')
        .set({ isBase: true } as any)
        .where('id', '=', page.id)
        .execute();
      await this.seedBase(trx, { ...page, isBase: true }, user, input.template);
    });

    const converted = await this.pageRepo.findById(page.id);
    return this.buildBaseDto(converted, {
      canEdit: true,
      hasRestriction,
    });
  }

  /** Seed a fresh base: primary property + a table view (+ kanban template). */
  private async seedBase(
    trx: KyselyTransaction,
    page: Page,
    user: User,
    template?: 'kanban',
  ): Promise<void> {
    const p0 = generateJitteredKeyBetween(null, null);
    const primaryId = generateBasePropertyId();
    await this.propertyRepo.insert(
      {
        id: primaryId,
        pageId: page.id,
        name: 'Name',
        type: 'text',
        position: p0,
        isPrimary: true,
        workspaceId: page.workspaceId,
      },
      trx,
    );

    const v0 = generateJitteredKeyBetween(null, null);
    await this.viewRepo.insert(
      {
        pageId: page.id,
        name: 'Table',
        type: 'table',
        position: v0,
        config: {},
        creatorId: user.id,
        workspaceId: page.workspaceId,
      },
      trx,
    );

    if (template === 'kanban') {
      const statusChoices = defaultStatusChoices(generateBaseChoiceId);
      const statusId = generateBasePropertyId();
      const p1 = generateJitteredKeyBetween(p0, null);
      await this.propertyRepo.insert(
        {
          id: statusId,
          pageId: page.id,
          name: 'Status',
          type: 'status',
          position: p1,
          typeOptions: statusChoices,
          workspaceId: page.workspaceId,
        },
        trx,
      );

      const v1 = generateJitteredKeyBetween(v0, null);
      await this.viewRepo.insert(
        {
          pageId: page.id,
          name: 'Board',
          type: 'kanban',
          position: v1,
          config: {
            groupByPropertyId: statusId,
            choiceOrder: statusChoices.choiceOrder,
          },
          creatorId: user.id,
          workspaceId: page.workspaceId,
        },
        trx,
      );

      // Seed one card per lane so the board renders immediately.
      let rowPos = generateJitteredKeyBetween(null, null);
      const cards = [
        { name: 'First task', choice: statusChoices.choiceOrder[0] },
        { name: 'In-flight task', choice: statusChoices.choiceOrder[1] },
        { name: 'Finished task', choice: statusChoices.choiceOrder[2] },
      ];
      for (const card of cards) {
        await this.rowRepo.insert(
          {
            pageId: page.id,
            cells: { [primaryId]: card.name, [statusId]: card.choice },
            position: rowPos,
            creatorId: user.id,
            lastUpdatedById: user.id,
            workspaceId: page.workspaceId,
          },
          trx,
        );
        rowPos = generateJitteredKeyBetween(rowPos, null);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Read / update / delete
  // ---------------------------------------------------------------------------

  async info(page: Page, permissions: IBasePermissions): Promise<IBase> {
    return this.buildBaseDto(page, permissions);
  }

  async update(
    page: Page,
    permissions: IBasePermissions,
    input: { name?: string; icon?: string; description?: string },
  ): Promise<IBase> {
    const set: Record<string, unknown> = {};
    if (input.name !== undefined) set.title = input.name?.trim() || 'Untitled';
    if (input.icon !== undefined) set.icon = input.icon;
    // NOTE: `description` is accepted by the contract but the AGPL `pages`
    // schema has no description column, so it is not persisted here (see report
    // spec-ambiguity note). Name -> pages.title, icon -> pages.icon.
    if (Object.keys(set).length) {
      set.updatedAt = new Date();
      await this.db
        .updateTable('pages')
        .set(set as any)
        .where('id', '=', page.id)
        .execute();
    }
    const updated = await this.pageRepo.findById(page.id);
    return this.buildBaseDto(updated, permissions);
  }

  async delete(
    page: Page,
    user: User,
    workspace: Workspace,
  ): Promise<void> {
    await this.pageService.removePage(page.id, user.id, workspace.id);
  }

  // ---------------------------------------------------------------------------
  // List bases in a space (keyset by position)
  // ---------------------------------------------------------------------------

  async listBases(
    user: User,
    spaceId: string,
    input: { cursor?: string; limit?: number },
  ): Promise<Paginated<IBase>> {
    const ability = await this.spaceAbility.createForUser(user, spaceId);
    if (ability.cannot(SpaceCaslAction.Read, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }
    const canEdit = ability.can(SpaceCaslAction.Edit, SpaceCaslSubject.Page);
    const limit = Math.min(
      input.limit && input.limit > 0 ? input.limit : DEFAULT_BASE_LIMIT,
      MAX_BASE_LIMIT,
    );
    const cursor = input.cursor ? decodeBaseCursor(input.cursor) : null;

    let q = this.db
      .selectFrom('pages')
      .select([
        'id',
        'spaceId',
        'title',
        'icon',
        'baseSchemaVersion',
        'position',
      ])
      .where('spaceId', '=', spaceId)
      .where('isBase', '=', true)
      .where('deletedAt', 'is', null)
      .where('position', 'is not', null);

    if (cursor) {
      q = q.where(
        sql`("position" collate "C", "id") > (${cursor.position} collate "C", ${cursor.id})` as any,
      );
    }

    q = q
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc');

    const raw = await q.limit(limit + 1).execute();
    const hasMore = raw.length > limit;
    const pageRows = hasMore ? raw.slice(0, limit) : raw;

    const pageIds = pageRows.map((p) => p.id);
    const [propsByPage, viewsByPage] = await this.loadSchemaFor(pageIds);

    const items: IBase[] = pageRows.map((p) => ({
      pageId: p.id,
      spaceId: p.spaceId,
      name: p.title ?? 'Untitled',
      description: null,
      icon: p.icon ?? null,
      schemaVersion: p.baseSchemaVersion,
      properties: propsByPage.get(p.id) ?? [],
      views: viewsByPage.get(p.id) ?? [],
      // NOTE: list uses the space-level ability; per-base page restrictions are
      // resolved precisely in /bases/info. See report.
      permissions: { canEdit, hasRestriction: false },
    }));

    let nextCursor: string | null = null;
    if (hasMore && pageRows.length) {
      const last = pageRows[pageRows.length - 1];
      nextCursor = encodeBaseCursor({
        position: last.position as string,
        id: last.id,
      });
    }

    return { items, hasMore, nextCursor };
  }

  private async loadSchemaFor(
    pageIds: string[],
  ): Promise<
    [Map<string, IBaseProperty[]>, Map<string, IBaseView[]>]
  > {
    const props = new Map<string, IBaseProperty[]>();
    const views = new Map<string, IBaseView[]>();
    if (pageIds.length === 0) return [props, views];

    const propRows = await this.db
      .selectFrom('baseProperties')
      .selectAll()
      .where('pageId', 'in', pageIds)
      .where('deletedAt', 'is', null)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
    for (const r of propRows) {
      const list = props.get(r.pageId) ?? [];
      list.push(propertyToDto(r as any));
      props.set(r.pageId, list);
    }

    const viewRows = await this.db
      .selectFrom('baseViews')
      .selectAll()
      .where('pageId', 'in', pageIds)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
    for (const r of viewRows) {
      const list = views.get(r.pageId) ?? [];
      list.push(viewToDto(r as any));
      views.set(r.pageId, list);
    }

    return [props, views];
  }

  // ---------------------------------------------------------------------------
  // CSV export (drains rows through the keyset in bounded batches)
  // ---------------------------------------------------------------------------

  async exportCsv(
    page: Page,
  ): Promise<{ filename: string; csv: string }> {
    const properties = await this.propertyRepo.listByPage(page.id);
    const propertyById = new Map(properties.map((p) => [p.id, p]));

    const header = properties.map((p) => csvCell(p.name)).join(',');
    const lines: string[] = [header];

    let cursor: string | undefined;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const pageResult = await this.rowRepo.listRows(
        page.id,
        { limit: CSV_EXPORT_BATCH, cursor },
        propertyById,
      );
      for (const row of pageResult.rows) {
        const cells = (row.cells as Record<string, unknown>) ?? {};
        lines.push(
          properties.map((p) => csvCell(cells[p.id])).join(','),
        );
      }
      if (!pageResult.hasMore || !pageResult.nextCursor) break;
      cursor = pageResult.nextCursor;
    }

    const safeName = (page.title ?? 'base')
      .replace(/[^a-z0-9-_]+/gi, '_')
      .slice(0, 60);
    return { filename: `${safeName || 'base'}.csv`, csv: lines.join('\r\n') };
  }

  // ---------------------------------------------------------------------------
  // Assemble IBase
  // ---------------------------------------------------------------------------

  private async buildBaseDto(
    page: Page,
    permissions: IBasePermissions,
  ): Promise<IBase> {
    // pageRepo.findById does not select base_schema_version, so read it here.
    const [properties, views, meta] = await Promise.all([
      this.propertyRepo.listByPage(page.id),
      this.viewRepo.listByPage(page.id),
      this.db
        .selectFrom('pages')
        .select('baseSchemaVersion')
        .where('id', '=', page.id)
        .executeTakeFirst(),
    ]);
    return {
      pageId: page.id,
      spaceId: page.spaceId,
      name: page.title ?? 'Untitled',
      description: null,
      icon: page.icon ?? null,
      schemaVersion: meta?.baseSchemaVersion ?? 0,
      properties: properties.map(propertyToDto),
      views: views.map(viewToDto),
      permissions,
    };
  }
}
