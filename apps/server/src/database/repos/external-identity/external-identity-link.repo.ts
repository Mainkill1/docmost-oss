import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Insertable, Selectable, Updateable } from 'kysely';
import { ExternalIdentityLinks } from '@docmost/db/types/db';

export type ExternalIdentityLink = Selectable<ExternalIdentityLinks>;
export type InsertableExternalIdentityLink = Insertable<ExternalIdentityLinks>;
export type UpdatableExternalIdentityLink = Updateable<ExternalIdentityLinks>;

@Injectable()
export class ExternalIdentityLinkRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async findByExternalIdentity(opts: {
    provider: string;
    workspaceId: string;
    externalUserId: string;
  }): Promise<ExternalIdentityLink | undefined> {
    return this.db
      .selectFrom('externalIdentityLinks')
      .selectAll()
      .where('provider', '=', opts.provider)
      .where('workspaceId', '=', opts.workspaceId)
      .where('externalUserId', '=', opts.externalUserId)
      .executeTakeFirst();
  }

  async upsertLink(
    values: InsertableExternalIdentityLink,
  ): Promise<ExternalIdentityLink> {
    return this.db
      .insertInto('externalIdentityLinks')
      .values(values)
      .onConflict((oc) =>
        oc
          .columns(['provider', 'workspaceId', 'externalUserId'])
          .doUpdateSet({
            userId: values.userId,
            externalWorkspaceId: values.externalWorkspaceId,
            email: values.email,
            name: values.name,
            status: values.status ?? 'active',
            lastAssertedAt: values.lastAssertedAt ?? new Date(),
            disabledAt: values.disabledAt ?? null,
            deletedAt: values.deletedAt ?? null,
            metadata: values.metadata,
            updatedAt: new Date(),
          }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async insertStatusTombstone(
    values: InsertableExternalIdentityLink,
  ): Promise<ExternalIdentityLink> {
    return this.db
      .insertInto('externalIdentityLinks')
      .values(values)
      .onConflict((oc) =>
        oc
          .columns(['provider', 'workspaceId', 'externalUserId'])
          .doUpdateSet({
            externalWorkspaceId: values.externalWorkspaceId,
            email: values.email,
            name: values.name,
            status: values.status,
            lastAssertedAt: values.lastAssertedAt ?? new Date(),
            disabledAt: values.disabledAt,
            deletedAt: values.deletedAt,
            metadata: values.metadata,
            updatedAt: new Date(),
          }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async updateStatus(
    id: string,
    values: UpdatableExternalIdentityLink,
  ): Promise<ExternalIdentityLink> {
    return this.db
      .updateTable('externalIdentityLinks')
      .set({ ...values, updatedAt: new Date() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }
}
