import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx } from '@docmost/db/utils';
import { BaseProperty } from '@docmost/db/types/entity.types';
import { IBaseTypeOptions } from '../base.types';

function jsonbOrNull(value: unknown) {
  if (value === null || value === undefined) return null;
  return sql`${JSON.stringify(value)}::text::jsonb`;
}

@Injectable()
export class BasePropertyRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  private select() {
    return [
      'id',
      'pageId',
      'name',
      'type',
      'position',
      'typeOptions',
      'pendingType',
      'pendingTypeOptions',
      'pendingToken',
      'isPrimary',
      'schemaVersion',
      'workspaceId',
      'createdAt',
      'updatedAt',
      'deletedAt',
    ] as const;
  }

  async listByPage(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty[]> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseProperties')
      .select(this.select())
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .orderBy('position', (ob) => ob.collate('C').asc())
      .orderBy('id', 'asc')
      .execute();
  }

  async findById(
    pageId: string,
    propertyId: string,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty | undefined> {
    return dbOrTx(this.db, trx)
      .selectFrom('baseProperties')
      .select(this.select())
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
  }

  async lastPosition(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<string | null> {
    const row = await dbOrTx(this.db, trx)
      .selectFrom('baseProperties')
      .select('position')
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .orderBy('position', (ob) => ob.collate('C').desc())
      .limit(1)
      .executeTakeFirst();
    return row?.position ?? null;
  }

  async insert(
    values: {
      id: string;
      pageId: string;
      name: string;
      type: string;
      position: string;
      typeOptions?: IBaseTypeOptions | null;
      isPrimary?: boolean;
      workspaceId: string;
    },
    trx?: KyselyTransaction,
  ): Promise<BaseProperty> {
    return dbOrTx(this.db, trx)
      .insertInto('baseProperties')
      .values({
        id: values.id,
        pageId: values.pageId,
        name: values.name,
        type: values.type,
        position: values.position,
        typeOptions: jsonbOrNull(values.typeOptions) as any,
        isPrimary: values.isPrimary ?? false,
        workspaceId: values.workspaceId,
      })
      .returning(this.select())
      .executeTakeFirstOrThrow();
  }

  async update(
    pageId: string,
    propertyId: string,
    patch: {
      name?: string;
      type?: string;
      typeOptions?: IBaseTypeOptions | null;
      pendingType?: string | null;
      pendingTypeOptions?: IBaseTypeOptions | null;
      pendingToken?: string | null;
      bumpSchema?: boolean;
    },
    trx?: KyselyTransaction,
  ): Promise<BaseProperty> {
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.type !== undefined) set.type = patch.type;
    if (patch.typeOptions !== undefined)
      set.typeOptions = jsonbOrNull(patch.typeOptions);
    if (patch.pendingType !== undefined) set.pendingType = patch.pendingType;
    if (patch.pendingTypeOptions !== undefined)
      set.pendingTypeOptions = jsonbOrNull(patch.pendingTypeOptions);
    if (patch.pendingToken !== undefined) set.pendingToken = patch.pendingToken;
    if (patch.bumpSchema) set.schemaVersion = sql`schema_version + 1`;

    return dbOrTx(this.db, trx)
      .updateTable('baseProperties')
      .set(set as any)
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .returning(this.select())
      .executeTakeFirstOrThrow();
  }

  /**
   * Commit a staged type conversion (Work Unit H) atomically, guarded by the
   * staging token: flip the live `type`/`type_options` to the staged kind, clear
   * the pending_* staging, and bump the property's schema_version — but ONLY
   * while `pending_token` still equals `token`. Returns undefined when the token
   * moved (a superseding re-stage won), so the caller can drop the commit.
   */
  async commitConversion(
    pageId: string,
    propertyId: string,
    token: string,
    values: { type: string; typeOptions?: IBaseTypeOptions | null },
    trx?: KyselyTransaction,
  ): Promise<BaseProperty | undefined> {
    return dbOrTx(this.db, trx)
      .updateTable('baseProperties')
      .set({
        type: values.type,
        typeOptions: jsonbOrNull(values.typeOptions),
        pendingType: null,
        pendingTypeOptions: null,
        pendingToken: null,
        schemaVersion: sql`schema_version + 1`,
        updatedAt: new Date(),
      } as any)
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('pendingToken', '=', token)
      .where('deletedAt', 'is', null)
      .returning(this.select())
      .executeTakeFirst();
  }

  async reorder(
    pageId: string,
    propertyId: string,
    position: string,
    trx?: KyselyTransaction,
  ): Promise<BaseProperty> {
    return dbOrTx(this.db, trx)
      .updateTable('baseProperties')
      .set({ position, updatedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .returning(this.select())
      .executeTakeFirstOrThrow();
  }

  async softDelete(
    pageId: string,
    propertyId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await dbOrTx(this.db, trx)
      .updateTable('baseProperties')
      .set({ deletedAt: new Date() })
      .where('pageId', '=', pageId)
      .where('id', '=', propertyId)
      .where('deletedAt', 'is', null)
      .execute();
  }
}
