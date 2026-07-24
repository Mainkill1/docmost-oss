import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx, executeTx } from '@docmost/db/utils';
import {
  FileFolder,
  InsertableFileFolder,
} from '@docmost/db/types/entity.types';

export type FileFolderScope = 'space' | 'page';

export interface FileFolderWithCounts extends FileFolder {
  fileCount: number;
  childCount: number;
}

export interface FileFolderLevelQuery {
  workspaceId: string;
  spaceId: string;
  scope: FileFolderScope;
  pageId?: string | null;
  parentId?: string | null;
}

@Injectable()
export class FileFolderRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  private baseFields: Array<keyof FileFolder> = [
    'id',
    'workspaceId',
    'spaceId',
    'pageId',
    'parentId',
    'name',
    'description',
    'scope',
    'path',
    'sortOrder',
    'isArchived',
    'createdAt',
    'updatedAt',
    'deletedAt',
    'createdById',
    'updatedById',
  ];

  async findAliveById(
    folderId: string,
    opts?: { trx?: KyselyTransaction },
  ): Promise<FileFolder | undefined> {
    const db = dbOrTx(this.db, opts?.trx);
    return db
      .selectFrom('fileFolders')
      .select(this.baseFields)
      .where('id', '=', folderId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
  }

  /**
   * One level of the folder tree, enriched with direct file/child counts using
   * two batched grouped queries (no N+1 regardless of folder count).
   */
  async listLevelWithCounts(
    q: FileFolderLevelQuery,
    opts?: { trx?: KyselyTransaction },
  ): Promise<FileFolderWithCounts[]> {
    const db = dbOrTx(this.db, opts?.trx);

    let query = db
      .selectFrom('fileFolders')
      .select(this.baseFields)
      .where('workspaceId', '=', q.workspaceId)
      .where('spaceId', '=', q.spaceId)
      .where('scope', '=', q.scope)
      .where('deletedAt', 'is', null);

    query =
      q.scope === 'page'
        ? query.where('pageId', '=', q.pageId ?? null)
        : query.where('pageId', 'is', null);

    query =
      q.parentId == null
        ? query.where('parentId', 'is', null)
        : query.where('parentId', '=', q.parentId);

    const folders = await query
      .orderBy('sortOrder', 'asc')
      .orderBy('name', 'asc')
      .orderBy('createdAt', 'asc')
      .orderBy('id', 'asc')
      .execute();

    return this.enrichWithCounts(folders, opts?.trx);
  }

  async getEnrichedById(
    folderId: string,
    opts?: { trx?: KyselyTransaction },
  ): Promise<FileFolderWithCounts | undefined> {
    const folder = await this.findAliveById(folderId, opts);
    if (!folder) return undefined;
    const [enriched] = await this.enrichWithCounts([folder], opts?.trx);
    return enriched;
  }

  private async enrichWithCounts(
    folders: FileFolder[],
    trx?: KyselyTransaction,
  ): Promise<FileFolderWithCounts[]> {
    if (folders.length === 0) return [];
    const db = dbOrTx(this.db, trx);
    const ids = folders.map((f) => f.id);

    const [childRows, fileRows] = await Promise.all([
      db
        .selectFrom('fileFolders')
        .select('parentId')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('parentId', 'in', ids)
        .where('deletedAt', 'is', null)
        .groupBy('parentId')
        .execute(),
      db
        .selectFrom('attachments')
        .select('folderId')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('folderId', 'in', ids)
        .where('deletedAt', 'is', null)
        .groupBy('folderId')
        .execute(),
    ]);

    const childCounts = new Map<string, number>();
    for (const row of childRows) {
      if (row.parentId) childCounts.set(row.parentId, Number(row.count));
    }
    const fileCounts = new Map<string, number>();
    for (const row of fileRows) {
      if (row.folderId) fileCounts.set(row.folderId, Number(row.count));
    }

    return folders.map((f) => ({
      ...f,
      childCount: childCounts.get(f.id) ?? 0,
      fileCount: fileCounts.get(f.id) ?? 0,
    }));
  }

  async insertFolder(
    values: InsertableFileFolder,
    opts?: { trx?: KyselyTransaction },
  ): Promise<FileFolder> {
    const db = dbOrTx(this.db, opts?.trx);
    return db
      .insertInto('fileFolders')
      .values(values)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async updateFolder(
    folderId: string,
    values: Partial<InsertableFileFolder>,
    opts?: { trx?: KyselyTransaction },
  ): Promise<FileFolder> {
    const db = dbOrTx(this.db, opts?.trx);
    return db
      .updateTable('fileFolders')
      .set({ ...values, updatedAt: new Date() })
      .where('id', '=', folderId)
      .where('deletedAt', 'is', null)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  /** ids of the folder and every alive descendant (self included). */
  async collectSubtreeIds(
    rootId: string,
    opts?: { trx?: KyselyTransaction },
  ): Promise<string[]> {
    const db = dbOrTx(this.db, opts?.trx);
    const result = await sql<{ id: string }>`
      WITH RECURSIVE tree AS (
        SELECT id FROM file_folders
          WHERE id = ${rootId} AND deleted_at IS NULL
        UNION ALL
        SELECT c.id FROM file_folders c
          JOIN tree ON c.parent_id = tree.id
          WHERE c.deleted_at IS NULL
      )
      SELECT id FROM tree
    `.execute(db);
    return result.rows.map((r) => r.id);
  }

  /**
   * Rebuild the materialized `path` for a folder and all its alive descendants.
   * The folder's own new path is derived from its (unchanged) parent's path, so
   * this is safe to call after a rename or a re-parent.
   */
  async recomputeSubtreePaths(
    rootId: string,
    opts?: { trx?: KyselyTransaction },
  ): Promise<void> {
    const db = dbOrTx(this.db, opts?.trx);
    await sql`
      WITH RECURSIVE tree AS (
        SELECT
          f.id,
          COALESCE(
            (SELECT p.path FROM file_folders p WHERE p.id = f.parent_id),
            ''
          ) || '/' || f.name AS path
        FROM file_folders f
        WHERE f.id = ${rootId} AND f.deleted_at IS NULL
        UNION ALL
        SELECT c.id, tree.path || '/' || c.name
        FROM file_folders c
        JOIN tree ON c.parent_id = tree.id
        WHERE c.deleted_at IS NULL
      )
      UPDATE file_folders ff
      SET path = tree.path, updated_at = now()
      FROM tree
      WHERE ff.id = tree.id
    `.execute(db);
  }

  /** Direct alive child folder ids of a folder. */
  async listChildFolderIds(
    parentId: string,
    opts?: { trx?: KyselyTransaction },
  ): Promise<string[]> {
    const db = dbOrTx(this.db, opts?.trx);
    const rows = await db
      .selectFrom('fileFolders')
      .select('id')
      .where('parentId', '=', parentId)
      .where('deletedAt', 'is', null)
      .execute();
    return rows.map((r) => r.id);
  }

  /**
   * Delete a folder, lifting its direct children (sub-folders and files) up to
   * the deleted folder's own parent.
   */
  async deleteReparent(
    folder: FileFolder,
    userId: string,
  ): Promise<void> {
    const newParent = folder.parentId; // may be null (space/page root)
    await executeTx(this.db, async (trx) => {
      const childIds = await this.listChildFolderIds(folder.id, { trx });

      await trx
        .updateTable('fileFolders')
        .set({ parentId: newParent, updatedAt: new Date(), updatedById: userId })
        .where('parentId', '=', folder.id)
        .where('deletedAt', 'is', null)
        .execute();

      await trx
        .updateTable('attachments')
        .set({ folderId: newParent, updatedAt: new Date() })
        .where('folderId', '=', folder.id)
        .where('deletedAt', 'is', null)
        .execute();

      await trx
        .updateTable('fileFolders')
        .set({
          deletedAt: new Date(),
          updatedAt: new Date(),
          updatedById: userId,
        })
        .where('id', '=', folder.id)
        .execute();

      // reparented children moved to a new parent -> refresh their subtree paths
      for (const childId of childIds) {
        await this.recomputeSubtreePaths(childId, { trx });
      }
    });
  }

  /**
   * Delete a folder and its entire subtree, soft-deleting every descendant
   * folder and every attachment placed anywhere within it.
   */
  async deleteCascade(folderId: string, userId: string): Promise<void> {
    await executeTx(this.db, async (trx) => {
      const ids = await this.collectSubtreeIds(folderId, { trx });
      if (ids.length === 0) return;

      await trx
        .updateTable('attachments')
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where('folderId', 'in', ids)
        .where('deletedAt', 'is', null)
        .execute();

      await trx
        .updateTable('fileFolders')
        .set({
          deletedAt: new Date(),
          updatedAt: new Date(),
          updatedById: userId,
        })
        .where('id', 'in', ids)
        .where('deletedAt', 'is', null)
        .execute();
    });
  }
}
