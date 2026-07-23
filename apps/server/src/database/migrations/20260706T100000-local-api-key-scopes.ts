import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('api_keys')
    .addColumn('scopes', 'jsonb', (col) =>
      col.notNull().defaultTo(sql`'["wiki:read","wiki:write","files:read","files:write","search:read","spaces:write"]'::jsonb`),
    )
    .execute();

  await sql`
    update api_keys
    set scopes = scopes || '["spaces:write"]'::jsonb
    where not scopes ? 'spaces:write'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('api_keys').dropColumn('scopes').execute();
}
