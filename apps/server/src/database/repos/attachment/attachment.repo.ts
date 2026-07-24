import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx } from '@docmost/db/utils';
import {
  Attachment,
  InsertableAttachment,
  UpdatableAttachment,
} from '@docmost/db/types/entity.types';
import { AttachmentType } from '../../../core/attachment/attachment.constants';

@Injectable()
export class AttachmentRepo {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  private baseFields: Array<keyof Attachment> = [
    'id',
    'fileName',
    'filePath',
    'fileSize',
    'fileExt',
    'mimeType',
    'type',
    'creatorId',
    'pageId',
    'spaceId',
    'folderId',
    'aiChatId',
    'workspaceId',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ];

  async findById(
    attachmentId: string,
    opts?: {
      trx?: KyselyTransaction;
    },
  ): Promise<Attachment> {
    const db = dbOrTx(this.db, opts?.trx);

    return db
      .selectFrom('attachments')
      .select(this.baseFields)
      .where('id', '=', attachmentId)
      .executeTakeFirst();
  }

  async findByIdWithContent(
    attachmentId: string,
    opts?: {
      trx?: KyselyTransaction;
    },
  ): Promise<Attachment> {
    const db = dbOrTx(this.db, opts?.trx);

    return db
      .selectFrom('attachments')
      .select([...this.baseFields, 'textContent'])
      .where('id', '=', attachmentId)
      .executeTakeFirst();
  }

  async insertAttachment(
    insertableAttachment: InsertableAttachment,
    trx?: KyselyTransaction,
  ): Promise<Attachment> {
    const db = dbOrTx(this.db, trx);

    return db
      .insertInto('attachments')
      .values(insertableAttachment)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async findBySpaceId(
    spaceId: string,
    opts?: {
      trx?: KyselyTransaction;
    },
  ): Promise<Attachment[]> {
    const db = dbOrTx(this.db, opts?.trx);

    return db
      .selectFrom('attachments')
      .select(this.baseFields)
      .where('spaceId', '=', spaceId)
      .execute();
  }

  async findByPageId(
    pageId: string,
    workspaceId: string,
    opts?: {
      includeDeleted?: boolean;
      limit?: number;
      cursor?: string;
      // undefined = no folder filter; null = only root (unfiled) attachments;
      // string = only attachments in that folder.
      folderId?: string | null;
      trx?: KyselyTransaction;
    },
  ) {
    const db = dbOrTx(this.db, opts?.trx);

    let query = db
      .selectFrom('attachments')
      .leftJoin('users as creator', 'creator.id', 'attachments.creatorId')
      .leftJoin('fileFolders as folder', 'folder.id', 'attachments.folderId')
      .select([
        'attachments.id',
        'attachments.fileName',
        'attachments.filePath',
        'attachments.fileSize',
        'attachments.fileExt',
        'attachments.mimeType',
        'attachments.type',
        'attachments.creatorId',
        'attachments.pageId',
        'attachments.spaceId',
        'attachments.folderId',
        'attachments.aiChatId',
        'attachments.workspaceId',
        'attachments.createdAt',
        'attachments.updatedAt',
        'attachments.deletedAt',
        'folder.path as folderPath',
        'creator.id as creatorUserId',
        'creator.name as creatorName',
        'creator.email as creatorEmail',
        'creator.avatarUrl as creatorAvatarUrl',
      ])
      .where('attachments.pageId', '=', pageId)
      .where('attachments.workspaceId', '=', workspaceId);

    if (opts?.folderId !== undefined) {
      query =
        opts.folderId === null
          ? query.where('attachments.folderId', 'is', null)
          : query.where('attachments.folderId', '=', opts.folderId);
    }

    if (!opts?.includeDeleted) {
      query = query.where('attachments.deletedAt', 'is', null);
    }

    if (opts?.cursor) {
      query = query.where('attachments.createdAt', '<', new Date(opts.cursor));
    }

    return query
      .orderBy('attachments.createdAt', 'desc')
      .limit(opts?.limit ?? 50)
      .execute();
  }

  async findByIds(
    ids: string[],
    opts?: {
      trx?: KyselyTransaction;
    },
  ): Promise<Attachment[]> {
    if (ids.length === 0) return [];
    const db = dbOrTx(this.db, opts?.trx);

    return db
      .selectFrom('attachments')
      .select(this.baseFields)
      .where('id', 'in', ids)
      .execute();
  }

  async findByAiChatId(
    aiChatId: string,
    opts?: {
      trx?: KyselyTransaction;
    },
  ): Promise<Attachment[]> {
    const db = dbOrTx(this.db, opts?.trx);

    return db
      .selectFrom('attachments')
      .select(this.baseFields)
      .where('aiChatId', '=', aiChatId)
      .execute();
  }

  updateAttachmentsByPageId(
    updatableAttachment: UpdatableAttachment,
    pageIds: string[],
    trx?: KyselyTransaction,
  ) {
    return dbOrTx(this.db, trx)
      .updateTable('attachments')
      .set(updatableAttachment)
      .where('pageId', 'in', pageIds)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async updateAttachment(
    updatableAttachment: UpdatableAttachment,
    attachmentId: string,
  ): Promise<Attachment> {
    return await this.db
      .updateTable('attachments')
      .set(updatableAttachment)
      .where('id', '=', attachmentId)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async renameAttachment(
    attachmentId: string,
    fileName: string,
  ): Promise<Attachment> {
    return await this.db
      .updateTable('attachments')
      .set({ fileName, updatedAt: new Date() })
      .where('id', '=', attachmentId)
      .where('deletedAt', 'is', null)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async moveAttachmentToFolder(
    attachmentId: string,
    folderId: string | null,
  ): Promise<Attachment> {
    return await this.db
      .updateTable('attachments')
      .set({ folderId, updatedAt: new Date() })
      .where('id', '=', attachmentId)
      .where('deletedAt', 'is', null)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async softDeleteAttachment(attachmentId: string): Promise<Attachment> {
    return await this.db
      .updateTable('attachments')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('id', '=', attachmentId)
      .where('deletedAt', 'is', null)
      .returning(this.baseFields)
      .executeTakeFirst();
  }

  async claimAttachmentsForChat(
    attachmentIds: string[],
    aiChatId: string,
    creatorId: string,
    workspaceId: string,
  ): Promise<void> {
    if (attachmentIds.length === 0) return;

    await this.db
      .updateTable('attachments')
      .set({ aiChatId })
      .where('id', 'in', attachmentIds)
      .where('creatorId', '=', creatorId)
      .where('workspaceId', '=', workspaceId)
      .where('type', '=', AttachmentType.Chat)
      .where('aiChatId', 'is', null)
      .execute();
  }

  async deleteAttachmentById(attachmentId: string): Promise<void> {
    await this.db
      .deleteFrom('attachments')
      .where('id', '=', attachmentId)
      .executeTakeFirst();
  }

  async deleteAttachmentByFilePath(attachmentFilePath: string): Promise<void> {
    await this.db
      .deleteFrom('attachments')
      .where('filePath', '=', attachmentFilePath)
      .executeTakeFirst();
  }
}
