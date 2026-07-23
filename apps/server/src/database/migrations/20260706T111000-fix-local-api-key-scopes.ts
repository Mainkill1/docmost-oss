import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    update api_keys
    set scopes = '["wiki:read","wiki:write","files:read","files:write","search:read","spaces:write"]'::jsonb
  `.execute(db);
}

export async function down(_db: Kysely<any>): Promise<void> {
  return;
}
