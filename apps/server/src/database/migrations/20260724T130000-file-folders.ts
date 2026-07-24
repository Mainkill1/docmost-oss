import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('file_folders')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('space_id', 'uuid', (col) =>
      col.notNull().references('spaces.id').onDelete('cascade'),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.references('pages.id').onDelete('cascade'),
    )
    .addColumn('parent_id', 'uuid', (col) =>
      col.references('file_folders.id').onDelete('cascade'),
    )
    .addColumn('name', 'varchar', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('scope', 'varchar', (col) => col.notNull().defaultTo('space'))
    .addColumn('path', 'varchar', (col) => col.notNull().defaultTo(''))
    .addColumn('sort_order', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('is_archived', 'boolean', (col) =>
      col.notNull().defaultTo(false),
    )
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('deleted_at', 'timestamptz')
    .addColumn('created_by_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .addColumn('updated_by_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .execute();

  // "alive" partial indexes for the two browse axes (space tree / page tree).
  await sql`
    CREATE INDEX idx_file_folders_space_parent
      ON file_folders (space_id, parent_id)
      WHERE deleted_at IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_file_folders_page_parent
      ON file_folders (page_id, parent_id)
      WHERE deleted_at IS NULL
  `.execute(db);

  // folder_id is the source of truth for an attachment's placement; folder_path
  // is derived on read from the folder's materialized path.
  await db.schema
    .alterTable('attachments')
    .addColumn('folder_id', 'uuid', (col) =>
      col.references('file_folders.id').onDelete('set null'),
    )
    .execute();

  await sql`
    CREATE INDEX idx_attachments_folder_id
      ON attachments (folder_id)
      WHERE deleted_at IS NULL
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_attachments_folder_id`.execute(db);
  await db.schema.alterTable('attachments').dropColumn('folder_id').execute();
  await db.schema.dropTable('file_folders').execute();
}
