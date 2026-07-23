import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('external_identity_links')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('provider', 'varchar', (col) => col.notNull())
    .addColumn('external_user_id', 'varchar', (col) => col.notNull())
    .addColumn('external_workspace_id', 'varchar')
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .addColumn('email', 'varchar', (col) => col.notNull())
    .addColumn('name', 'varchar')
    .addColumn('status', 'varchar', (col) =>
      col.notNull().defaultTo('active'),
    )
    .addColumn('last_asserted_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('disabled_at', 'timestamptz')
    .addColumn('deleted_at', 'timestamptz')
    .addColumn('metadata', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await db.schema
    .createIndex('idx_external_identity_links_unique_identity')
    .on('external_identity_links')
    .columns(['provider', 'workspace_id', 'external_user_id'])
    .unique()
    .execute();

  await db.schema
    .createIndex('idx_external_identity_links_user')
    .on('external_identity_links')
    .columns(['workspace_id', 'user_id'])
    .execute();

  await db.schema
    .createIndex('idx_external_identity_links_status')
    .on('external_identity_links')
    .columns(['workspace_id', 'provider', 'status'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('external_identity_links').execute();
}
