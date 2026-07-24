import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import {
  FileFolderRepo,
  FileFolderScope,
  FileFolderWithCounts,
} from '@docmost/db/repos/file-folder/file-folder.repo';
import { Attachment, FileFolder } from '@docmost/db/types/entity.types';
import { AttachmentType } from '../attachment.constants';
import {
  CreateFolderDto,
  DeleteFolderDto,
  ListFoldersDto,
  MoveFileDto,
  UpdateFolderDto,
  BrowserDto,
} from '../dto/file-folder.dto';

export interface IFileFolderDto {
  id: string;
  workspaceId: string;
  spaceId: string;
  pageId: string | null;
  parentId: string | null;
  name: string;
  description?: string | null;
  scope: FileFolderScope;
  path: string;
  sortOrder: number;
  isArchived: boolean;
  fileCount: number;
  childCount: number;
  createdAt: string;
  updatedAt: string;
  createdById: string | null;
  updatedById: string | null;
}

export interface IFileManagerAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  type?: string;
  spaceId?: string | null;
  pageId?: string | null;
  folderId: string | null;
  folderPath?: string | null;
  creatorId?: string | null;
  lastUpdatedById?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FileBrowserNode =
  | {
      id: string;
      kind: 'page';
      name: string;
      parentId: string | null;
      pageId: string;
      icon?: string | null;
      hasChildren?: boolean;
    }
  | {
      id: string;
      kind: 'folder';
      name: string;
      parentId: string | null;
      folder: IFileFolderDto;
    }
  | {
      id: string;
      kind: 'file';
      name: string;
      parentId: string | null;
      file: IFileManagerAttachment;
    };

export interface IFileBrowserResponse {
  spaceId: string;
  pageId?: string | null;
  folderId: string | null;
  nodes: FileBrowserNode[];
}

@Injectable()
export class FileFolderService {
  constructor(
    private readonly fileFolderRepo: FileFolderRepo,
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  // ---------------------------------------------------------------------------
  // Folder CRUD
  // ---------------------------------------------------------------------------

  async listFolders(
    dto: ListFoldersDto,
    workspaceId: string,
  ): Promise<IFileFolderDto[]> {
    const scope: FileFolderScope = dto.pageId ? 'page' : 'space';
    const folders = await this.fileFolderRepo.listLevelWithCounts({
      workspaceId,
      spaceId: dto.spaceId,
      scope,
      pageId: dto.pageId ?? null,
      parentId: dto.parentId ?? null,
    });
    return folders.map((f) => this.toFolderDto(f));
  }

  async createFolder(
    dto: CreateFolderDto,
    userId: string,
    workspaceId: string,
  ): Promise<IFileFolderDto> {
    const scope = dto.scope;
    const name = this.sanitizeFolderName(dto.name);
    if (!name) {
      throw new BadRequestException('Folder name is required');
    }

    let pageId: string | null = null;
    if (scope === 'page') {
      if (!dto.pageId) {
        throw new BadRequestException(
          'pageId is required for a page-scoped folder',
        );
      }
      pageId = dto.pageId;
    }

    let parentId: string | null = null;
    let parentPath = '';
    if (dto.parentId != null) {
      const parent = await this.loadFolderInScope(
        dto.parentId,
        workspaceId,
        dto.spaceId,
        scope,
        pageId,
      );
      parentId = parent.id;
      parentPath = parent.path;
    }

    const path = `${parentPath}/${name}`;

    const created = await this.fileFolderRepo.insertFolder({
      workspaceId,
      spaceId: dto.spaceId,
      pageId,
      parentId,
      name,
      description: dto.description ?? null,
      scope,
      path,
      sortOrder: 0,
      isArchived: false,
      createdById: userId,
      updatedById: userId,
    });

    return this.toFolderDto({ ...created, fileCount: 0, childCount: 0 });
  }

  async updateFolder(
    dto: UpdateFolderDto,
    folder: FileFolder,
    userId: string,
    workspaceId: string,
  ): Promise<IFileFolderDto> {
    const scope = folder.scope as FileFolderScope;
    const update: Record<string, unknown> = { updatedById: userId };

    let nameChanged = false;
    if (dto.name !== undefined) {
      const name = this.sanitizeFolderName(dto.name);
      if (!name) {
        throw new BadRequestException('Folder name is required');
      }
      if (name !== folder.name) {
        update.name = name;
        nameChanged = true;
      }
    }

    if (dto.description !== undefined) {
      update.description = dto.description ?? null;
    }
    if (dto.sortOrder !== undefined) {
      update.sortOrder = dto.sortOrder;
    }
    if (dto.isArchived !== undefined) {
      update.isArchived = dto.isArchived;
    }

    let parentChanged = false;
    if (dto.parentId !== undefined) {
      const newParentId = dto.parentId; // null (root) or uuid
      if (newParentId === null) {
        if (folder.parentId !== null) {
          update.parentId = null;
          parentChanged = true;
        }
      } else {
        if (newParentId === folder.id) {
          throw new BadRequestException('A folder cannot be its own parent');
        }
        // cycle guard: target parent must not live inside this folder's subtree
        const subtree = await this.fileFolderRepo.collectSubtreeIds(folder.id);
        if (subtree.includes(newParentId)) {
          throw new ConflictException(
            'Cannot move a folder into one of its own descendants',
          );
        }
        // scope / space / page consistency
        await this.loadFolderInScope(
          newParentId,
          workspaceId,
          folder.spaceId,
          scope,
          folder.pageId,
        );
        if (newParentId !== folder.parentId) {
          update.parentId = newParentId;
          parentChanged = true;
        }
      }
    }

    await this.fileFolderRepo.updateFolder(folder.id, update as any);

    // materialized path maintenance: rename or move rewrites the subtree
    if (nameChanged || parentChanged) {
      await this.fileFolderRepo.recomputeSubtreePaths(folder.id);
    }

    const enriched = await this.fileFolderRepo.getEnrichedById(folder.id);
    if (!enriched) {
      throw new NotFoundException('Folder not found');
    }
    return this.toFolderDto(enriched);
  }

  async deleteFolder(
    dto: DeleteFolderDto,
    folder: FileFolder,
    userId: string,
  ): Promise<void> {
    const strategy = dto.strategy ?? 'reparent';
    if (strategy === 'cascade') {
      await this.fileFolderRepo.deleteCascade(folder.id, userId);
    } else {
      await this.fileFolderRepo.deleteReparent(folder, userId);
    }
  }

  // ---------------------------------------------------------------------------
  // File move
  // ---------------------------------------------------------------------------

  async resolveMoveTargetFolder(
    dto: MoveFileDto,
    attachment: Attachment,
    workspaceId: string,
  ): Promise<FileFolder | null> {
    if (dto.folderId == null) return null;
    const folder = await this.loadFolderInScope(
      dto.folderId,
      workspaceId,
      attachment.spaceId,
      undefined,
      attachment.pageId ?? null,
    );
    return folder;
  }

  toAttachmentDto(
    attachment: Attachment,
    folderPath: string | null,
  ): IFileManagerAttachment {
    return {
      id: attachment.id,
      fileName: attachment.fileName,
      fileSize: Number(attachment.fileSize ?? 0),
      mimeType: attachment.mimeType,
      type: attachment.type ?? undefined,
      spaceId: attachment.spaceId,
      pageId: attachment.pageId,
      folderId: attachment.folderId ?? null,
      folderPath: folderPath ?? null,
      creatorId: attachment.creatorId ?? null,
      createdAt: this.iso(attachment.createdAt),
      updatedAt: this.iso(attachment.updatedAt),
    };
  }

  // ---------------------------------------------------------------------------
  // Browser (unifies page tree + folders + attachments)
  // ---------------------------------------------------------------------------

  async browse(
    dto: BrowserDto,
    workspaceId: string,
  ): Promise<IFileBrowserResponse> {
    const nodes: FileBrowserNode[] = [];
    const folderId = dto.folderId ?? null;
    const pageId = dto.pageId ?? null;

    if (folderId) {
      // Inside a folder: sub-folders + files. No page nodes at this level.
      const folder = await this.fileFolderRepo.findAliveById(folderId);
      if (!folder || folder.workspaceId !== workspaceId) {
        throw new NotFoundException('Folder not found');
      }
      const subFolders = await this.fileFolderRepo.listLevelWithCounts({
        workspaceId,
        spaceId: folder.spaceId,
        scope: folder.scope as FileFolderScope,
        pageId: folder.pageId,
        parentId: folder.id,
      });
      for (const f of subFolders) nodes.push(this.folderNode(f));

      const files = await this.loadBrowserFiles(workspaceId, {
        folderId: folder.id,
      });
      for (const file of files) {
        nodes.push(this.fileNode(file, folder.path));
      }
      return { spaceId: dto.spaceId, pageId, folderId, nodes };
    }

    if (pageId) {
      // Page root: sub-pages + page-scoped root folders + page's unfiled files.
      const pageNodes = await this.loadPageNodes(workspaceId, {
        spaceId: dto.spaceId,
        parentPageId: pageId,
      });
      nodes.push(...pageNodes);

      const folders = await this.fileFolderRepo.listLevelWithCounts({
        workspaceId,
        spaceId: dto.spaceId,
        scope: 'page',
        pageId,
        parentId: null,
      });
      for (const f of folders) nodes.push(this.folderNode(f));

      const files = await this.loadBrowserFiles(workspaceId, {
        pageId,
        folderId: null,
      });
      for (const file of files) nodes.push(this.fileNode(file, null));

      return { spaceId: dto.spaceId, pageId, folderId: null, nodes };
    }

    // Space root: top-level pages + space-scoped root folders + space-root files.
    const pageNodes = await this.loadPageNodes(workspaceId, {
      spaceId: dto.spaceId,
      parentPageId: null,
    });
    nodes.push(...pageNodes);

    const folders = await this.fileFolderRepo.listLevelWithCounts({
      workspaceId,
      spaceId: dto.spaceId,
      scope: 'space',
      pageId: null,
      parentId: null,
    });
    for (const f of folders) nodes.push(this.folderNode(f));

    const files = await this.loadBrowserFiles(workspaceId, {
      spaceId: dto.spaceId,
      pageId: null,
      folderId: null,
    });
    for (const file of files) nodes.push(this.fileNode(file, null));

    return { spaceId: dto.spaceId, pageId: null, folderId: null, nodes };
  }

  private async loadBrowserFiles(
    workspaceId: string,
    scope: {
      spaceId?: string;
      pageId?: string | null;
      folderId?: string | null;
    },
  ): Promise<Attachment[]> {
    let query = this.db
      .selectFrom('attachments')
      .select([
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
      ])
      .where('workspaceId', '=', workspaceId)
      .where('type', '=', AttachmentType.File)
      .where('deletedAt', 'is', null);

    if (scope.folderId !== undefined) {
      query =
        scope.folderId === null
          ? query.where('folderId', 'is', null)
          : query.where('folderId', '=', scope.folderId);
    }
    if (scope.pageId !== undefined) {
      query =
        scope.pageId === null
          ? query.where('pageId', 'is', null)
          : query.where('pageId', '=', scope.pageId);
    }
    if (scope.spaceId !== undefined) {
      query = query.where('spaceId', '=', scope.spaceId);
    }

    return query
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .execute() as unknown as Promise<Attachment[]>;
  }

  private async loadPageNodes(
    workspaceId: string,
    opts: { spaceId: string; parentPageId: string | null },
  ): Promise<FileBrowserNode[]> {
    let query = this.db
      .selectFrom('pages')
      .select(['id', 'title', 'icon', 'parentPageId'])
      .where('workspaceId', '=', workspaceId)
      .where('spaceId', '=', opts.spaceId)
      .where('deletedAt', 'is', null);

    query =
      opts.parentPageId === null
        ? query.where('parentPageId', 'is', null)
        : query.where('parentPageId', '=', opts.parentPageId);

    const pages = await query
      .orderBy('position', 'asc')
      .orderBy('title', 'asc')
      .orderBy('id', 'asc')
      .execute();

    if (pages.length === 0) return [];

    const ids = pages.map((p) => p.id);
    const withChildren = await this.pagesWithChildren(ids);

    return pages.map((p) => ({
      id: `page:${p.id}`,
      kind: 'page' as const,
      name: p.title ?? 'Untitled',
      parentId: null,
      pageId: p.id,
      icon: p.icon ?? null,
      hasChildren: withChildren.has(p.id),
    }));
  }

  /**
   * A page is navigable (hasChildren) if it has sub-pages, page-scoped folders,
   * or its own attachments. Computed with three batched grouped queries.
   */
  private async pagesWithChildren(pageIds: string[]): Promise<Set<string>> {
    const [subPages, folderPages, filePages] = await Promise.all([
      this.db
        .selectFrom('pages')
        .select('parentPageId')
        .distinct()
        .where('parentPageId', 'in', pageIds)
        .where('deletedAt', 'is', null)
        .execute(),
      this.db
        .selectFrom('fileFolders')
        .select('pageId')
        .distinct()
        .where('pageId', 'in', pageIds)
        .where('scope', '=', 'page')
        .where('deletedAt', 'is', null)
        .execute(),
      this.db
        .selectFrom('attachments')
        .select('pageId')
        .distinct()
        .where('pageId', 'in', pageIds)
        .where('type', '=', AttachmentType.File)
        .where('deletedAt', 'is', null)
        .execute(),
    ]);

    const set = new Set<string>();
    for (const r of subPages) if (r.parentPageId) set.add(r.parentPageId);
    for (const r of folderPages) if (r.pageId) set.add(r.pageId);
    for (const r of filePages) if (r.pageId) set.add(r.pageId);
    return set;
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Loads an alive folder and asserts it belongs to the expected
   * workspace/space (and, for page scope, the expected page). Guards against
   * cross-space / cross-page leakage and mismatched-scope parents.
   */
  private async loadFolderInScope(
    folderId: string,
    workspaceId: string,
    spaceId: string,
    scope: FileFolderScope | undefined,
    pageId: string | null,
  ): Promise<FileFolder> {
    const folder = await this.fileFolderRepo.findAliveById(folderId);
    if (
      !folder ||
      folder.workspaceId !== workspaceId ||
      folder.spaceId !== spaceId
    ) {
      throw new NotFoundException('Folder not found');
    }
    if (scope !== undefined && folder.scope !== scope) {
      throw new BadRequestException('Folder scope mismatch');
    }
    if (folder.scope === 'page' && folder.pageId !== pageId) {
      throw new BadRequestException(
        'Folder belongs to a different page',
      );
    }
    return folder;
  }

  private folderNode(f: FileFolderWithCounts): FileBrowserNode {
    return {
      id: `folder:${f.id}`,
      kind: 'folder',
      name: f.name,
      parentId: f.parentId,
      folder: this.toFolderDto(f),
    };
  }

  private fileNode(
    attachment: Attachment,
    folderPath: string | null,
  ): FileBrowserNode {
    return {
      id: `file:${attachment.id}`,
      kind: 'file',
      name: attachment.fileName,
      parentId: attachment.folderId ?? null,
      file: this.toAttachmentDto(attachment, folderPath),
    };
  }

  private toFolderDto(f: FileFolderWithCounts): IFileFolderDto {
    return {
      id: f.id,
      workspaceId: f.workspaceId,
      spaceId: f.spaceId,
      pageId: f.pageId,
      parentId: f.parentId,
      name: f.name,
      description: f.description,
      scope: f.scope as FileFolderScope,
      path: f.path,
      sortOrder: Number(f.sortOrder),
      isArchived: f.isArchived,
      fileCount: f.fileCount,
      childCount: f.childCount,
      createdAt: this.iso(f.createdAt),
      updatedAt: this.iso(f.updatedAt),
      createdById: f.createdById,
      updatedById: f.updatedById,
    };
  }

  private sanitizeFolderName(value: string): string {
    return (value ?? '')
      .replace(/\x00/g, '')
      .replace(/[\\/]/g, ' ')
      .replace(/\.\./g, '')
      .trim()
      .slice(0, 255);
  }

  private iso(value: Date | string): string {
    if (value instanceof Date) return value.toISOString();
    return value;
  }
}
