import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx } from '@docmost/db/utils';
import { BaseView } from '@docmost/db/types/entity.types';
import { IBaseViewConfig } from '../base.types';

const VIEW_FIELDS = [
  'id',
  'pageId',
  'name',
  'type',
  'position',
  'config',
  'creatorId',
  'workspaceId',
  'createdAt',
  'updatedAt',
] as const;

@Injectable()
export class BaseViewRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async listByPage(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseView[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViews')
      .select([...VIEW_FIELDS])
      .where('pageId', '=', pageId)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
  }

  async findById(
    pageId: string,
    viewId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseView | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseViews')
      .select([...VIEW_FIELDS])
      .where('pageId', '=', pageId)
      .where('id', '=', viewId)
      .executeTakeFirst();
  }

  async lastPosition(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<string | null> {
    const row = await dbOrTx(this.db, trx)
      .selectFrom('baseViews')
      .select('position')
      .where('pageId', '=', pageId)
      .orderBy('position', (ob) => ob.collate('C').desc())
      .limit(1)
      .executeTakeFirst();
    return row?.position ?? null;
  }

  async insert(
    values: {
      pageId: string;
      name: string;
      type: string;
      position: string;
      config: IBaseViewConfig;
      creatorId: string;
      workspaceId: string;
    },
    trx?: KyselyTransaction,
  ): Promise<BaseView> {
    return dbOrTx(this.db, trx)
      .insertInto('baseViews')
      .values({
        pageId: values.pageId,
        name: values.name,
        type: values.type,
        position: values.position,
        config: sql`${JSON.stringify(values.config ?? {})}::text::jsonb` as any,
        creatorId: values.creatorId,
        workspaceId: values.workspaceId,
      })
      .returning([...VIEW_FIELDS])
      .executeTakeFirstOrThrow();
  }

  async update(
    pageId: string,
    viewId: string,
    patch: {
      name?: string;
      type?: string;
      position?: string;
      config?: IBaseViewConfig;
    },
    trx?: KyselyTransaction,
  ): Promise<BaseView> {
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.type !== undefined) set.type = patch.type;
    if (patch.position !== undefined) set.position = patch.position;
    if (patch.config !== undefined)
      set.config = sql`${JSON.stringify(patch.config)}::text::jsonb`;

    return dbOrTx(this.db, trx)
      .updateTable('baseViews')
      .set(set as any)
      .where('pageId', '=', pageId)
      .where('id', '=', viewId)
      .returning([...VIEW_FIELDS])
      .executeTakeFirstOrThrow();
  }

  async delete(
    pageId: string,
    viewId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .deleteFrom('baseViews')
      .where('pageId', '=', pageId)
      .where('id', '=', viewId)
      .execute();
  }

  async countByPage(pageId: string, trx?: KyselyTransaction): Promise<number> {
    const row = await dbOrTx(this.db, trx)
      .selectFrom('baseViews')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('pageId', '=', pageId)
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }
}
