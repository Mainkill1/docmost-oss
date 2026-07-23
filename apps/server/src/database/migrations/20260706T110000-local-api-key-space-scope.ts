import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('api_keys')
    .alterColumn('scopes', (col) =>
      col.setDefault(sql`'["wiki:read","wiki:write","files:read","files:write","search:read","spaces:write"]'::jsonb`),
    )
    .execute();

  await sql`
    update api_keys
    set scopes = '["wiki:read","wiki:write","files:read","files:write","search:read","spaces:write"]'::jsonb
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('api_keys')
    .alterColumn('scopes', (col) =>
      col.setDefault(sql`'["wiki:read","wiki:write","files:read","files:write","search:read"]'::jsonb`),
    )
    .execute();
}
