import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AttachmentService } from './services/attachment.service';
import { FastifyReply, FastifyRequest } from 'fastify';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import * as bytes from 'bytes';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Attachment, User, Workspace } from '@docmost/db/types/entity.types';
import { StorageService } from '../../integrations/storage/storage.service';
import {
  getAttachmentFolderPath,
  validAttachmentTypes,
} from './attachment.utils';
import {
  getAttachmentContentDisposition,
  getMimeType,
  sanitizeFileName,
} from '../../common/helpers';
import {
  AttachmentType,
  inlineFileExtensions,
  MAX_AVATAR_SIZE,
} from './attachment.constants';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../casl/interfaces/space-ability.type';
import SpaceAbilityFactory from '../casl/abilities/space-ability.factory';
import {
  WorkspaceCaslAction,
  WorkspaceCaslSubject,
} from '../casl/interfaces/workspace-ability.type';
import WorkspaceAbilityFactory from '../casl/abilities/workspace-ability.factory';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { validate as isValidUUID } from 'uuid';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { TokenService } from '../auth/services/token.service';
import { JwtAttachmentPayload, JwtType } from '../auth/dto/jwt-payload';
import * as path from 'path';
import {
  AttachmentActionDto,
  AttachmentInfoDto,
  AttachmentLoggedActionDto,
  PageAttachmentsDto,
  RemoveIconDto,
  RenameAttachmentDto,
} from './dto/attachment.dto';
import {
  BrowserDto,
  CreateFolderDto,
  DeleteFolderDto,
  ListFoldersDto,
  MoveFileDto,
  UpdateFolderDto,
} from './dto/file-folder.dto';
import { FileFolderService } from './services/file-folder.service';
import { FileFolderRepo } from '@docmost/db/repos/file-folder/file-folder.repo';
import { FileFolder, Page } from '@docmost/db/types/entity.types';
import { PageAccessService } from '../page/page-access/page-access.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';

@Controller()
export class AttachmentController {
  private readonly logger = new Logger(AttachmentController.name);

  constructor(
    private readonly attachmentService: AttachmentService,
    private readonly fileFolderService: FileFolderService,
    private readonly fileFolderRepo: FileFolderRepo,
    private readonly storageService: StorageService,
    private readonly workspaceAbility: WorkspaceAbilityFactory,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly pageRepo: PageRepo,
    private readonly attachmentRepo: AttachmentRepo,
    private readonly environmentService: EnvironmentService,
    private readonly tokenService: TokenService,
    private readonly pageAccessService: PageAccessService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/upload')
  @UseInterceptors(FileInterceptor)
  async uploadFile(
    @Req() req: any,
    @Res() res: FastifyReply,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const maxFileSize = bytes(this.environmentService.getFileUploadSizeLimit());

    let file = null;
    try {
      file = await req.file({
        limits: { fileSize: maxFileSize, fields: 3, files: 1 },
      });
    } catch (err: any) {
      this.logger.error(err.message);
      if (err?.statusCode === 413) {
        throw new BadRequestException(
          `File too large. Exceeds the ${this.environmentService.getFileUploadSizeLimit()} limit`,
        );
      }
    }

    if (!file) {
      throw new BadRequestException('Failed to upload file');
    }

    const pageId = file.fields?.pageId?.value;

    if (!pageId) {
      throw new BadRequestException('PageId is required');
    }

    const page = await this.pageRepo.findById(pageId);

    if (!page || page.workspaceId !== workspace.id || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }

    await this.pageAccessService.validateCanEdit(page, user);

    const spaceId = page.spaceId;

    const attachmentId = file.fields?.attachmentId?.value;
    if (attachmentId && !isValidUUID(attachmentId)) {
      throw new BadRequestException('Invalid attachment id');
    }

    try {
      const fileResponse = await this.attachmentService.uploadFile({
        filePromise: file,
        pageId: pageId,
        spaceId: spaceId,
        userId: user.id,
        workspaceId: workspace.id,
        attachmentId: attachmentId,
      });

      this.auditService.log({
        event: AuditEvent.ATTACHMENT_UPLOADED,
        resourceType: AuditResource.ATTACHMENT,
        resourceId: fileResponse?.id ?? attachmentId,
        spaceId,
        metadata: {
          fileName: fileResponse?.fileName,
          pageId,
          spaceId,
        },
      });

      return res.send(fileResponse);
    } catch (err: any) {
      if (err?.statusCode === 413) {
        const errMessage = `File too large. Exceeds the ${this.environmentService.getFileUploadSizeLimit()} limit`;
        this.logger.error(errMessage);
        throw new BadRequestException(errMessage);
      }
      this.logger.error(err);
      throw new BadRequestException('Error processing file upload.');
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('/files/:fileId/:fileName')
  async getFile(
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Param('fileId') fileId: string,
    @Param('fileName') fileName?: string,
  ) {
    if (!isValidUUID(fileId)) {
      throw new NotFoundException('Invalid file id');
    }

    const attachment = await this.attachmentRepo.findById(fileId);
    if (
      !attachment ||
      attachment.workspaceId !== workspace.id ||
      attachment.deletedAt
    ) {
      throw new NotFoundException();
    }

    if (attachment.aiChatId) {
      // Chat-owned attachment: only the user who uploaded (and therefore
      // owns the chat, per AttachmentRepo.claimAttachmentsForChat) can
      // read it back.
      if (attachment.creatorId !== user.id) {
        throw new NotFoundException();
      }
    } else {
      if (!attachment.pageId || !attachment.spaceId) {
        throw new NotFoundException();
      }

      const page = await this.pageRepo.findById(attachment.pageId);
      if (!page) {
        throw new NotFoundException();
      }

      await this.pageAccessService.validateCanView(page, user);
    }

    try {
      return await this.sendFileResponse(req, res, attachment, 'private');
    } catch (err) {
      this.logger.error(err);
      throw new NotFoundException('File not found');
    }
  }

  @Get('/files/public/:fileId/:fileName')
  async getPublicFile(
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
    @AuthWorkspace() workspace: Workspace,
    @Param('fileId') fileId: string,
    @Param('fileName') fileName?: string,
    @Query('jwt') jwtToken?: string,
  ) {
    let jwtPayload: JwtAttachmentPayload = null;
    try {
      jwtPayload = await this.tokenService.verifyJwt(
        jwtToken,
        JwtType.ATTACHMENT,
      );
    } catch (err) {
      throw new BadRequestException(
        'Expired or invalid attachment access token',
      );
    }

    if (
      !isValidUUID(fileId) ||
      fileId !== jwtPayload.attachmentId ||
      jwtPayload.workspaceId !== workspace.id
    ) {
      throw new NotFoundException('File not found');
    }

    const attachment = await this.attachmentRepo.findById(fileId);
    if (
      !attachment ||
      attachment.workspaceId !== workspace.id ||
      attachment.deletedAt ||
      !attachment.pageId ||
      !attachment.spaceId ||
      jwtPayload.pageId !== attachment.pageId
    ) {
      throw new NotFoundException('File not found');
    }

    try {
      return await this.sendFileResponse(req, res, attachment, 'public');
    } catch (err) {
      this.logger.error(err);
      throw new NotFoundException('File not found');
    }
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('attachments/upload-image')
  @UseInterceptors(FileInterceptor)
  async uploadAvatarOrLogo(
    @Req() req: any,
    @Res() res: FastifyReply,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const maxFileSize = bytes(MAX_AVATAR_SIZE);

    let file = null;
    try {
      file = await req.file({
        limits: { fileSize: maxFileSize, fields: 3, files: 1 },
      });
    } catch (err: any) {
      if (err?.statusCode === 413) {
        throw new BadRequestException(
          `File too large. Exceeds the ${MAX_AVATAR_SIZE} limit`,
        );
      }
    }

    if (!file) {
      throw new BadRequestException('Invalid file upload');
    }

    const attachmentType = file.fields?.type?.value;
    const spaceId = file.fields?.spaceId?.value;

    if (!attachmentType) {
      throw new BadRequestException('attachment type is required');
    }

    if (
      !validAttachmentTypes.includes(attachmentType) ||
      attachmentType === AttachmentType.File
    ) {
      throw new BadRequestException('Invalid image attachment type');
    }

    if (attachmentType === AttachmentType.WorkspaceIcon) {
      const ability = this.workspaceAbility.createForUser(user, workspace);
      if (
        ability.cannot(
          WorkspaceCaslAction.Manage,
          WorkspaceCaslSubject.Settings,
        )
      ) {
        throw new ForbiddenException();
      }
    }

    if (attachmentType === AttachmentType.SpaceIcon) {
      if (!spaceId) {
        throw new BadRequestException('spaceId is required');
      }

      const spaceAbility = await this.spaceAbility.createForUser(user, spaceId);
      if (
        spaceAbility.cannot(SpaceCaslAction.Manage, SpaceCaslSubject.Settings)
      ) {
        throw new ForbiddenException();
      }
    }

    try {
      const fileResponse = await this.attachmentService.uploadImage(
        file,
        attachmentType,
        user.id,
        workspace.id,
        spaceId,
      );

      return res.send(fileResponse);
    } catch (err: any) {
      this.logger.error(err);
      throw new BadRequestException('Error processing file upload.');
    }
  }

  @Get('attachments/img/:attachmentType/:fileName')
  async getLogoOrAvatar(
    @Res() res: FastifyReply,
    @AuthWorkspace() workspace: Workspace,
    @Param('attachmentType') attachmentType: AttachmentType,
    @Param('fileName') fileName?: string,
  ) {
    if (
      !validAttachmentTypes.includes(attachmentType) ||
      attachmentType === AttachmentType.File
    ) {
      throw new BadRequestException('Invalid image attachment type');
    }

    if (!fileName) {
      throw new BadRequestException('Invalid file name');
    }

    const ext = path.extname(fileName);
    const filenameWithoutExt = path.basename(fileName, ext);

    if (
      !ext ||
      !isValidUUID(filenameWithoutExt) ||
      `${filenameWithoutExt}${ext}` !== fileName
    ) {
      throw new BadRequestException('Invalid file name');
    }

    const filePath = `${getAttachmentFolderPath(attachmentType, workspace.id)}/${fileName}`;

    try {
      const fileStream = await this.storageService.readStream(filePath);
      res.headers({
        'Content-Type': getMimeType(filePath),
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.send(fileStream);
    } catch (err) {
      // this.logger.error(err);
      throw new NotFoundException('File not found');
    }
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/page')
  async listPageAttachments(
    @Body() dto: PageAttachmentsDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const page = await this.pageRepo.findById(dto.pageId);
    if (!page || page.workspaceId !== workspace.id || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }

    await this.pageAccessService.validateCanView(page, user);

    const limit = dto.limit ?? 50;
    const items = await this.attachmentRepo.findByPageId(
      page.id,
      workspace.id,
      {
        cursor: dto.cursor,
        limit: limit + 1,
        folderId: dto.folderId,
      },
    );

    const hasMore = items.length > limit;
    const pageItems = hasMore ? items.slice(0, limit) : items;

    return {
      items: pageItems.map((item: any) => this.toAttachmentResponse(item)),
      meta: {
        nextCursor: hasMore
          ? pageItems[pageItems.length - 1]?.createdAt?.toISOString?.() ??
            pageItems[pageItems.length - 1]?.createdAt
          : null,
      },
    };
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/rename')
  async renameAttachment(
    @Body() dto: RenameAttachmentDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const attachment = await this.getPageAttachmentForEdit(
      dto.attachmentId,
      workspace.id,
      user,
    );

    const fileName = sanitizeFileName(dto.fileName).slice(0, 255);
    if (!fileName) {
      throw new BadRequestException('File name is required');
    }

    const updated = await this.attachmentRepo.renameAttachment(
      attachment.id,
      fileName,
    );

    this.auditService.log({
      event: AuditEvent.ATTACHMENT_RENAMED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: attachment.id,
      spaceId: attachment.spaceId,
      changes: {
        before: { fileName: attachment.fileName },
        after: { fileName },
      },
      metadata: {
        pageId: attachment.pageId,
        oldFileName: attachment.fileName,
        fileName,
      },
    });

    return updated;
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/delete')
  async deleteAttachment(
    @Body() dto: AttachmentActionDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const attachment = await this.getPageAttachmentForEdit(
      dto.attachmentId,
      workspace.id,
      user,
    );

    const deleted = await this.attachmentRepo.softDeleteAttachment(
      attachment.id,
    );

    this.auditService.log({
      event: AuditEvent.ATTACHMENT_DELETED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: attachment.id,
      spaceId: attachment.spaceId,
      metadata: {
        pageId: attachment.pageId,
        fileName: attachment.fileName,
      },
    });

    return deleted;
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/history')
  async attachmentHistory(
    @Body() dto: AttachmentActionDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const attachment = await this.getPageAttachmentForView(
      dto.attachmentId,
      workspace.id,
      user,
      true,
    );

    const entries = await this.attachmentService.getAttachmentAuditHistory(
      attachment.id,
      workspace.id,
    );

    return { items: entries };
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('files/log-action')
  async logAttachmentAction(
    @Body() dto: AttachmentLoggedActionDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const attachment = await this.getPageAttachmentForView(
      dto.attachmentId,
      workspace.id,
      user,
    );

    const event =
      dto.action === 'download'
        ? AuditEvent.ATTACHMENT_DOWNLOADED
        : dto.action === 'copy-link'
          ? AuditEvent.ATTACHMENT_LINK_COPIED
          : AuditEvent.ATTACHMENT_PERMISSION_VIEWED;

    this.auditService.log({
      event,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: attachment.id,
      spaceId: attachment.spaceId,
      metadata: {
        pageId: attachment.pageId,
        fileName: attachment.fileName,
      },
    });
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/info')
  async getAttachmentInfo(
    @Body() dto: AttachmentInfoDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const attachment = await this.attachmentRepo.findById(dto.attachmentId);
    if (
      !attachment ||
      !attachment.pageId ||
      attachment.workspaceId !== workspace.id ||
      attachment.deletedAt
    ) {
      throw new NotFoundException('File not found');
    }

    const page = await this.pageRepo.findById(attachment.pageId);
    if (!page) {
      throw new NotFoundException('File not found');
    }

    await this.pageAccessService.validateCanView(page, user);

    return attachment;
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('attachments/remove-icon')
  async removeIcon(
    @Body() dto: RemoveIconDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { type, spaceId } = dto;

    // remove current user avatar
    if (type === AttachmentType.Avatar) {
      await this.attachmentService.removeUserAvatar(user);
      return;
    }

    // remove space icon
    if (type === AttachmentType.SpaceIcon) {
      if (!spaceId) {
        throw new BadRequestException(
          'spaceId is required to change space icons',
        );
      }

      const spaceAbility = await this.spaceAbility.createForUser(user, spaceId);
      if (
        spaceAbility.cannot(SpaceCaslAction.Manage, SpaceCaslSubject.Settings)
      ) {
        throw new ForbiddenException();
      }

      await this.attachmentService.removeSpaceIcon(spaceId, workspace.id);
      return;
    }

    // remove workspace icon
    if (type === AttachmentType.WorkspaceIcon) {
      const ability = this.workspaceAbility.createForUser(user, workspace);
      if (
        ability.cannot(
          WorkspaceCaslAction.Manage,
          WorkspaceCaslSubject.Settings,
        )
      ) {
        throw new ForbiddenException();
      }
      await this.attachmentService.removeWorkspaceIcon(workspace);
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // File-manager folders (space/page hierarchy over attachments)
  // ---------------------------------------------------------------------------

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/folders/list')
  async listFolders(
    @Body() dto: ListFoldersDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    if (dto.pageId) {
      const page = await this.loadPageInWorkspace(dto.pageId, workspace.id);
      if (page.spaceId !== dto.spaceId) {
        throw new NotFoundException('Page not found');
      }
      await this.pageAccessService.validateCanView(page, user);
    } else {
      await this.gateSpaceRead(dto.spaceId, user);
    }
    return this.fileFolderService.listFolders(dto, workspace.id);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/folders/create')
  async createFolder(
    @Body() dto: CreateFolderDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    if (dto.scope === 'page') {
      if (!dto.pageId) {
        throw new BadRequestException(
          'pageId is required for a page-scoped folder',
        );
      }
      const page = await this.loadPageInWorkspace(dto.pageId, workspace.id);
      if (page.spaceId !== dto.spaceId) {
        throw new NotFoundException('Page not found');
      }
      await this.pageAccessService.validateCanEdit(page, user);
    } else {
      await this.gateSpaceWrite(dto.spaceId, user);
    }
    return this.fileFolderService.createFolder(dto, user.id, workspace.id);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/folders/update')
  async updateFolder(
    @Body() dto: UpdateFolderDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const folder = await this.loadFolderForEdit(
      dto.folderId,
      workspace.id,
      user,
    );
    return this.fileFolderService.updateFolder(
      dto,
      folder,
      user.id,
      workspace.id,
    );
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('files/folders/delete')
  async deleteFolder(
    @Body() dto: DeleteFolderDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const folder = await this.loadFolderForEdit(
      dto.folderId,
      workspace.id,
      user,
    );
    await this.fileFolderService.deleteFolder(dto, folder, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/browser')
  async fileBrowser(
    @Body() dto: BrowserDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    if (dto.folderId) {
      const folder = await this.loadFolderForView(
        dto.folderId,
        workspace.id,
        user,
      );
      // browse within the folder's own space (defense in depth)
      return this.fileFolderService.browse(
        { ...dto, spaceId: folder.spaceId },
        workspace.id,
      );
    }
    if (dto.pageId) {
      const page = await this.loadPageInWorkspace(dto.pageId, workspace.id);
      if (page.spaceId !== dto.spaceId) {
        throw new NotFoundException('Page not found');
      }
      await this.pageAccessService.validateCanView(page, user);
      return this.fileFolderService.browse(dto, workspace.id);
    }
    await this.gateSpaceRead(dto.spaceId, user);
    return this.fileFolderService.browse(dto, workspace.id);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('files/move')
  async moveFile(
    @Body() dto: MoveFileDto,
    @AuthWorkspace() workspace: Workspace,
    @AuthUser() user: User,
  ) {
    const attachment = await this.getPageAttachmentForEdit(
      dto.attachmentId,
      workspace.id,
      user,
    );

    const folder = await this.fileFolderService.resolveMoveTargetFolder(
      dto,
      attachment,
      workspace.id,
    );

    const moved = await this.attachmentRepo.moveAttachmentToFolder(
      attachment.id,
      folder ? folder.id : null,
    );

    this.auditService.log({
      event: AuditEvent.ATTACHMENT_RENAMED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: attachment.id,
      spaceId: attachment.spaceId,
      changes: {
        before: { folderId: attachment.folderId ?? null },
        after: { folderId: folder ? folder.id : null },
      },
      metadata: {
        pageId: attachment.pageId,
        fileName: attachment.fileName,
        folderId: folder ? folder.id : null,
        folderPath: folder ? folder.path : null,
      },
    });

    return this.fileFolderService.toAttachmentDto(
      moved,
      folder ? folder.path : null,
    );
  }

  private async gateSpaceRead(spaceId: string, user: User) {
    const ability = await this.spaceAbility.createForUser(user, spaceId);
    if (ability.cannot(SpaceCaslAction.Read, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }
  }

  private async gateSpaceWrite(spaceId: string, user: User) {
    const ability = await this.spaceAbility.createForUser(user, spaceId);
    if (ability.cannot(SpaceCaslAction.Edit, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }
  }

  private async loadPageInWorkspace(
    pageId: string,
    workspaceId: string,
  ): Promise<Page> {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.workspaceId !== workspaceId || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  private async loadFolderForView(
    folderId: string,
    workspaceId: string,
    user: User,
  ): Promise<FileFolder> {
    const folder = await this.fileFolderRepo.findAliveById(folderId);
    if (!folder || folder.workspaceId !== workspaceId) {
      throw new NotFoundException('Folder not found');
    }
    if (folder.pageId) {
      const page = await this.loadPageInWorkspace(folder.pageId, workspaceId);
      await this.pageAccessService.validateCanView(page, user);
    } else {
      await this.gateSpaceRead(folder.spaceId, user);
    }
    return folder;
  }

  private async loadFolderForEdit(
    folderId: string,
    workspaceId: string,
    user: User,
  ): Promise<FileFolder> {
    const folder = await this.fileFolderRepo.findAliveById(folderId);
    if (!folder || folder.workspaceId !== workspaceId) {
      throw new NotFoundException('Folder not found');
    }
    if (folder.pageId) {
      const page = await this.loadPageInWorkspace(folder.pageId, workspaceId);
      await this.pageAccessService.validateCanEdit(page, user);
    } else {
      await this.gateSpaceWrite(folder.spaceId, user);
    }
    return folder;
  }

  private async sendFileResponse(
    req: FastifyRequest,
    res: FastifyReply,
    attachment: Attachment,
    cacheScope: 'private' | 'public',
  ) {
    const fileSize = Number(attachment.fileSize);
    const rangeHeader = req.headers.range;

    res.header('Accept-Ranges', 'bytes');
    res.header(
      'Content-Security-Policy',
      "base-uri 'none'; object-src 'self'; default-src 'self';",
    );

    if (!inlineFileExtensions.includes(attachment.fileExt)) {
      res.header(
        'Content-Disposition',
        getAttachmentContentDisposition(attachment.fileName),
      );
    }

    if (rangeHeader && fileSize) {
      const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2]
          ? Math.min(parseInt(match[2], 10), fileSize - 1)
          : fileSize - 1;

        if (start >= fileSize || start > end) {
          res.status(416);
          res.header('Content-Range', `bytes */${fileSize}`);
          return res.send();
        }

        const fileStream = await this.storageService.readRangeStream(
          attachment.filePath,
          { start, end },
        );

        res.status(206);
        res.headers({
          'Content-Type': attachment.mimeType,
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Content-Length': end - start + 1,
          'Cache-Control': `${cacheScope}, max-age=3600`,
          'X-Content-Type-Options': 'nosniff',
        });

        return res.send(fileStream);
      }
    }

    const fileStream = await this.storageService.readStream(
      attachment.filePath,
    );

    res.headers({
      'Content-Type': attachment.mimeType,
      'Cache-Control': `${cacheScope}, max-age=3600`,
      'X-Content-Type-Options': 'nosniff',
    });

    const isSvg = attachment.fileExt === '.svg';
    if (fileSize && !isSvg) {
      res.header('Content-Length', fileSize);
    }

    return res.send(fileStream);
  }

  private async getPageAttachmentForView(
    attachmentId: string,
    workspaceId: string,
    user: User,
    includeDeleted = false,
  ) {
    const attachment = await this.attachmentRepo.findById(attachmentId);
    if (
      !attachment ||
      attachment.workspaceId !== workspaceId ||
      !attachment.pageId ||
      (!includeDeleted && attachment.deletedAt)
    ) {
      throw new NotFoundException('File not found');
    }

    const page = await this.pageRepo.findById(attachment.pageId);
    if (!page) {
      throw new NotFoundException('Page not found');
    }

    await this.pageAccessService.validateCanView(page, user);
    return attachment;
  }

  private async getPageAttachmentForEdit(
    attachmentId: string,
    workspaceId: string,
    user: User,
  ) {
    const attachment = await this.getPageAttachmentForView(
      attachmentId,
      workspaceId,
      user,
    );

    const page = await this.pageRepo.findById(attachment.pageId);
    await this.pageAccessService.validateCanEdit(page, user);
    return attachment;
  }

  private toAttachmentResponse(item: any) {
    return {
      id: item.id,
      fileName: item.fileName,
      filePath: item.filePath,
      fileSize: item.fileSize,
      fileExt: item.fileExt,
      mimeType: item.mimeType,
      type: item.type,
      directory: this.getAttachmentDirectory(item),
      isImage: this.isImageAttachment(item),
      creatorId: item.creatorId,
      pageId: item.pageId,
      spaceId: item.spaceId,
      folderId: item.folderId ?? null,
      folderPath: item.folderPath ?? null,
      workspaceId: item.workspaceId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      deletedAt: item.deletedAt,
      creator: item.creatorUserId
        ? {
            id: item.creatorUserId,
            name: item.creatorName,
            email: item.creatorEmail,
            avatarUrl: item.creatorAvatarUrl,
          }
        : undefined,
      permissions: {
        mode: 'inherited',
        source: 'page',
      },
    };
  }

  private getAttachmentDirectory(
    item: Pick<Attachment, 'filePath' | 'fileExt' | 'mimeType'>,
  ) {
    if (
      item.filePath?.includes('/Attached-Images/') ||
      this.isImageAttachment(item)
    ) {
      return 'Attached-Images';
    }

    return 'Files';
  }

  private isImageAttachment(item: Pick<Attachment, 'fileExt' | 'mimeType'>) {
    const mimeType = item.mimeType?.toLowerCase() ?? '';
    const fileExt = item.fileExt?.toLowerCase() ?? '';

    return (
      mimeType.startsWith('image/') ||
      ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'].includes(
        fileExt,
      )
    );
  }
}
