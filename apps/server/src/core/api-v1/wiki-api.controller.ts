import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import * as bytes from 'bytes';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ApiScopeGuard } from './api-scope.guard';
import { RequireApiScopes } from './api-scope.decorator';
import { ApiKeyScope } from '../api-key/api-key.constants';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { SpaceMemberService } from '../space/services/space-member.service';
import { SpaceService } from '../space/services/space.service';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { TemplateRepo } from '@docmost/db/repos/template/template.repo';
import { PageService } from '../page/services/page.service';
import { PageAccessService } from '../page/page-access/page-access.service';
import { SearchService } from '../search/search.service';
import { AttachmentService } from '../attachment/services/attachment.service';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { StorageService } from '../../integrations/storage/storage.service';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import SpaceAbilityFactory from '../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../casl/interfaces/space-ability.type';
import WorkspaceAbilityFactory from '../casl/abilities/workspace-ability.factory';
import {
  WorkspaceCaslAction,
  WorkspaceCaslSubject,
} from '../casl/interfaces/workspace-ability.type';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import {
  getAttachmentContentDisposition,
  getMimeType,
  sanitizeFileName,
} from '../../common/helpers';
import { validate as isValidUUID } from 'uuid';
import { WikiApiService } from './wiki-api.service';
import {
  V1CreatePageDto,
  V1CreateSpaceDto,
  V1CreateTemplateDto,
  V1ListPagesQuery,
  V1ListTemplatesQuery,
  V1PageFormatQuery,
  V1SearchDto,
  V1TemplateFormatQuery,
  V1UpdatePageDto,
  V1UpdateAttachmentDto,
  V1UpdateTemplateDto,
  V1UseTemplateDto,
} from './dto/wiki-api.dto';
import { Template } from '@docmost/db/types/entity.types';
import { UserRole } from '../../common/helpers/types/permission';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { PlaneService } from '../plane/plane.service';
import {
  ResolvePlaneReferenceDto,
  SearchPlaneReferencesDto,
} from '../plane/dto/plane.dto';

@UseGuards(JwtAuthGuard, ApiScopeGuard)
@Controller('v1')
export class WikiApiController {
  private readonly logger = new Logger(WikiApiController.name);

  constructor(
    private readonly spaceMemberService: SpaceMemberService,
    private readonly spaceService: SpaceService,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly pageRepo: PageRepo,
    private readonly templateRepo: TemplateRepo,
    private readonly pageService: PageService,
    private readonly pageAccessService: PageAccessService,
    private readonly searchService: SearchService,
    private readonly attachmentService: AttachmentService,
    private readonly attachmentRepo: AttachmentRepo,
    private readonly storageService: StorageService,
    private readonly environmentService: EnvironmentService,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly workspaceAbility: WorkspaceAbilityFactory,
    private readonly wikiApiService: WikiApiService,
    private readonly planeService: PlaneService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  @Get('me')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  me(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: any,
  ) {
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      workspace: {
        id: workspace.id,
        name: workspace.name,
      },
      apiKey: req.user.apiKey,
    };
  }

  @Get('spaces')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  async spaces(@AuthUser() user: User) {
    return this.spaceMemberService.getUserSpaces(user.id, {
      limit: 100,
    } as any);
  }

  @Post('spaces')
  @RequireApiScopes(ApiKeyScope.SpacesWrite)
  async createSpace(
    @Body() dto: V1CreateSpaceDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const ability = this.workspaceAbility.createForUser(user, workspace);
    if (
      ability.cannot(WorkspaceCaslAction.Manage, WorkspaceCaslSubject.Space)
    ) {
      throw new ForbiddenException();
    }
    return this.spaceService.createSpace(user, workspace.id, dto);
  }

  @Get('templates')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  async templates(
    @Query() query: V1ListTemplatesQuery,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const accessibleSpaceIds = await this.spaceMemberRepo.getUserSpaceIds(
      user.id,
    );

    return this.templateRepo.findTemplates(
      workspace.id,
      accessibleSpaceIds,
      {
        limit: this.normalizeLimit(query.limit, 100, 100),
        cursor: query.cursor,
        beforeCursor: query.beforeCursor,
      } as any,
      { spaceId: query.spaceId },
    );
  }

  @Get('templates/:templateId')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  async template(
    @Param('templateId') templateId: string,
    @Query() query: V1TemplateFormatQuery,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const template = await this.templateRepo.findById(
      templateId,
      workspace.id,
      { includeContent: true },
    );

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.ensureCanReadTemplate(user, template);
    return this.wikiApiService.serializeTemplate(
      template,
      query.format || 'markdown',
    );
  }

  @Post('templates')
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async createTemplate(
    @Body() dto: V1CreateTemplateDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.ensureCanManageTemplate(user, workspace, dto.spaceId ?? null);

    const content =
      dto.content === undefined
        ? null
        : await this.wikiApiService.parseContent(
            dto.content,
            dto.format || 'markdown',
          );

    const result = await this.templateRepo.insertTemplate({
      title: dto.title,
      description: dto.description ?? null,
      content,
      icon: dto.icon ?? null,
      spaceId: dto.spaceId ?? null,
      workspaceId: workspace.id,
      creatorId: user.id,
      lastUpdatedById: user.id,
      textContent: this.wikiApiService.textContent(content),
    });

    const template = await this.templateRepo.findById(result.id, workspace.id, {
      includeContent: true,
    });

    return this.wikiApiService.serializeTemplate(
      template,
      dto.format || 'markdown',
    );
  }

  @Patch('templates/:templateId')
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async updateTemplate(
    @Param('templateId') templateId: string,
    @Body() dto: V1UpdateTemplateDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const existing = await this.templateRepo.findById(
      templateId,
      workspace.id,
      { includeContent: true },
    );

    if (!existing) {
      throw new NotFoundException('Template not found');
    }

    const nextSpaceId =
      dto.spaceId === undefined ? existing.spaceId : dto.spaceId;
    await this.ensureCanManageTemplate(user, workspace, existing.spaceId);
    await this.ensureCanManageTemplate(user, workspace, nextSpaceId);

    const update: Record<string, any> = {
      lastUpdatedById: user.id,
    };

    if (dto.title !== undefined) update.title = dto.title;
    if (dto.description !== undefined) update.description = dto.description;
    if (dto.icon !== undefined) update.icon = dto.icon;
    if (dto.spaceId !== undefined) update.spaceId = dto.spaceId;
    if (dto.content !== undefined) {
      update.content = await this.wikiApiService.parseContent(
        dto.content,
        dto.format || 'markdown',
      );
      update.textContent = this.wikiApiService.textContent(update.content);
    }

    await this.templateRepo.updateTemplate(update, templateId, workspace.id);

    const template = await this.templateRepo.findById(
      templateId,
      workspace.id,
      {
        includeContent: true,
      },
    );

    return this.wikiApiService.serializeTemplate(
      template,
      dto.format || 'markdown',
    );
  }

  @Delete('templates/:templateId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async deleteTemplate(
    @Param('templateId') templateId: string,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const template = await this.templateRepo.findById(templateId, workspace.id);

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.ensureCanManageTemplate(user, workspace, template.spaceId);
    await this.templateRepo.deleteTemplate(template.id, workspace.id);
  }

  @Post('templates/:templateId/use')
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async useTemplate(
    @Param('templateId') templateId: string,
    @Body() dto: V1UseTemplateDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const template = await this.templateRepo.findById(
      templateId,
      workspace.id,
      { includeContent: true },
    );

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.ensureCanReadTemplate(user, template);

    const ability = await this.spaceAbility.createForUser(user, dto.spaceId);
    if (ability.cannot(SpaceCaslAction.Create, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }

    await this.validateParentPageForCreate(
      dto.parentPageId,
      dto.spaceId,
      workspace.id,
      user,
    );

    const page = await this.pageService.create(user.id, workspace.id, {
      title: dto.title || template.title,
      icon: template.icon,
      spaceId: dto.spaceId,
      parentPageId: dto.parentPageId,
      content: (template.content ?? undefined) as object,
      format: 'json',
    });

    const fullPage = await this.pageRepo.findById(page.id, {
      includeContent: true,
    });
    return this.wikiApiService.serializePage(fullPage, 'markdown');
  }

  @Get('spaces/:spaceId/pages')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  async pages(
    @Param('spaceId') spaceId: string,
    @Query() query: V1ListPagesQuery,
    @AuthUser() user: User,
  ) {
    const ability = await this.spaceAbility.createForUser(user, spaceId);
    if (ability.cannot(SpaceCaslAction.Read, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }

    return this.pageService.getSidebarPages(
      spaceId,
      {
        limit: this.normalizeLimit(query.limit, 100, 100),
        cursor: query.cursor,
        beforeCursor: query.beforeCursor,
      } as any,
      query.parentPageId,
      user.id,
      ability.can(SpaceCaslAction.Edit, SpaceCaslSubject.Page),
    );
  }

  @Get('pages/:pageId')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  async page(
    @Param('pageId') pageId: string,
    @Query() query: V1PageFormatQuery,
    @AuthUser() user: User,
  ) {
    const page = await this.pageRepo.findById(pageId, { includeContent: true });
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccessService.validateCanView(page, user);
    return this.wikiApiService.serializePage(page, query.format || 'markdown');
  }

  @Post('pages')
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async createPage(
    @Body() dto: V1CreatePageDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const ability = await this.spaceAbility.createForUser(user, dto.spaceId);
    if (ability.cannot(SpaceCaslAction.Create, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }

    await this.validateParentPageForCreate(
      dto.parentPageId,
      dto.spaceId,
      workspace.id,
      user,
    );

    const page = await this.pageService.create(user.id, workspace.id, {
      spaceId: dto.spaceId,
      parentPageId: dto.parentPageId,
      title: dto.title,
      content: dto.content,
      format: dto.content === undefined ? undefined : dto.format || 'markdown',
    });

    const fullPage = await this.pageRepo.findById(page.id, {
      includeContent: true,
    });
    return this.wikiApiService.serializePage(
      fullPage,
      dto.format || 'markdown',
    );
  }

  @Patch('pages/:pageId')
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async updatePage(
    @Param('pageId') pageId: string,
    @Body() dto: V1UpdatePageDto,
    @AuthUser() user: User,
  ) {
    const page = await this.pageRepo.findById(pageId, { includeContent: true });
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }

    await this.pageAccessService.validateCanEdit(page, user);
    const updated = await this.pageService.update(
      page,
      {
        pageId: page.id,
        title: dto.title,
        content: dto.content,
        format:
          dto.content === undefined ? undefined : dto.format || 'markdown',
        operation:
          dto.content === undefined ? undefined : dto.operation || 'replace',
      },
      user,
    );

    return this.wikiApiService.serializePage(updated, dto.format || 'markdown');
  }

  @Delete('pages/:pageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireApiScopes(ApiKeyScope.WikiWrite)
  async deletePage(@Param('pageId') pageId: string, @AuthUser() user: User) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccessService.validateCanEdit(page, user);
    await this.pageService.removePage(page.id, user.id, page.workspaceId);
  }

  @Post('search')
  @RequireApiScopes(ApiKeyScope.SearchRead)
  async search(
    @Body() dto: V1SearchDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    if (dto.spaceId) {
      const ability = await this.spaceAbility.createForUser(user, dto.spaceId);
      if (ability.cannot(SpaceCaslAction.Read, SpaceCaslSubject.Page)) {
        throw new ForbiddenException();
      }
    }

    return this.searchService.searchPage(
      {
        ...dto,
        limit: this.normalizeLimit(dto.limit, 20, 100),
        offset: this.normalizeOffset(dto.offset),
      } as any,
      {
        userId: user.id,
        workspaceId: workspace.id,
      },
    );
  }

  @Post('plane/resolve')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  resolvePlaneReference(@Body() dto: ResolvePlaneReferenceDto) {
    return this.planeService.resolveUrl(dto.url);
  }

  @Post('plane/search')
  @RequireApiScopes(ApiKeyScope.WikiRead)
  searchPlaneReferences(@Body() dto: SearchPlaneReferencesDto) {
    return this.planeService.search(dto);
  }

  @Post('pages/:pageId/attachments')
  @UseInterceptors(FileInterceptor)
  @RequireApiScopes(ApiKeyScope.FilesWrite)
  async uploadAttachment(
    @Param('pageId') pageId: string,
    @Req() req: any,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const maxFileSize = bytes(this.environmentService.getFileUploadSizeLimit());
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== workspace.id) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccessService.validateCanEdit(page, user);

    let file = null;
    try {
      file = await req.file({
        limits: { fileSize: maxFileSize, fields: 1, files: 1 },
      });
    } catch (err: any) {
      if (err?.statusCode === 413) {
        throw new BadRequestException(
          `File too large. Exceeds the ${this.environmentService.getFileUploadSizeLimit()} limit`,
        );
      }
      this.logger.warn(
        `v1 attachment upload failed for page ${page.id}: ${err?.message}`,
      );
      throw err;
    }

    if (!file) {
      throw new BadRequestException('Failed to upload file');
    }

    const uploaded = await this.attachmentService.uploadFile({
      filePromise: file,
      pageId: page.id,
      spaceId: page.spaceId,
      userId: user.id,
      workspaceId: workspace.id,
    });

    this.auditService.log({
      event: AuditEvent.ATTACHMENT_UPLOADED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: uploaded?.id,
      spaceId: page.spaceId,
      metadata: {
        pageId: page.id,
        fileName: uploaded?.fileName,
      },
    });

    return uploaded;
  }

  @Get('pages/:pageId/attachments')
  @RequireApiScopes(ApiKeyScope.FilesRead)
  async listAttachments(
    @Param('pageId') pageId: string,
    @Query('cursor') cursor: string,
    @Query('limit') limit: string,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== workspace.id) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccessService.validateCanView(page, user);

    const normalizedLimit = this.normalizeLimit(Number(limit), 50, 100);
    const rows = await this.attachmentRepo.findByPageId(
      page.id,
      workspace.id,
      {
        cursor,
        limit: normalizedLimit + 1,
      },
    );
    const hasMore = rows.length > normalizedLimit;
    const items = hasMore ? rows.slice(0, normalizedLimit) : rows;

    return {
      items: items.map((item: any) => this.toAttachmentResponse(item)),
      meta: {
        nextCursor: hasMore
          ? items[items.length - 1]?.createdAt?.toISOString?.() ??
            items[items.length - 1]?.createdAt
          : null,
      },
    };
  }

  @Get('attachments/:fileId/history')
  @RequireApiScopes(ApiKeyScope.FilesRead)
  async attachmentHistory(
    @Param('fileId') fileId: string,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const attachment = await this.getAttachmentForView(
      fileId,
      workspace.id,
      user,
      true,
    );

    return {
      items: await this.attachmentService.getAttachmentAuditHistory(
        attachment.id,
        workspace.id,
      ),
    };
  }

  @Patch('attachments/:fileId')
  @RequireApiScopes(ApiKeyScope.FilesWrite)
  async updateAttachment(
    @Param('fileId') fileId: string,
    @Body() dto: V1UpdateAttachmentDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const attachment = await this.getAttachmentForEdit(
      fileId,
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
    if (!updated) {
      this.logger.warn(
        `v1 attachment rename returned no row for ${attachment.id}`,
      );
      throw new NotFoundException('File not found');
    }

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

  @Delete('attachments/:fileId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireApiScopes(ApiKeyScope.FilesWrite)
  async deleteAttachment(
    @Param('fileId') fileId: string,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const attachment = await this.getAttachmentForEdit(
      fileId,
      workspace.id,
      user,
    );

    await this.attachmentRepo.softDeleteAttachment(attachment.id);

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
  }

  @Get('attachments/:fileId')
  @RequireApiScopes(ApiKeyScope.FilesRead)
  async getAttachment(
    @Param('fileId') fileId: string,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    if (!isValidUUID(fileId)) {
      throw new NotFoundException('Invalid file id');
    }

    const attachment = await this.attachmentRepo.findById(fileId);
    if (
      !attachment ||
      attachment.workspaceId !== workspace.id ||
      !attachment.pageId ||
      attachment.deletedAt
    ) {
      throw new NotFoundException('File not found');
    }

    const page = await this.pageRepo.findById(attachment.pageId);
    if (!page) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccessService.validateCanView(page, user);

    let stream;
    try {
      stream = await this.storageService.readStream(attachment.filePath);
    } catch (err: any) {
      this.logger.warn(
        `v1 attachment read failed for ${attachment.id}: ${err?.message}`,
      );
      throw new NotFoundException('File not found');
    }
    res.headers({
      'Content-Type': attachment.mimeType || getMimeType(attachment.fileExt),
      'Content-Disposition': getAttachmentContentDisposition(
        attachment.fileName,
      ),
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    if (attachment.fileSize) {
      res.header('Content-Length', Number(attachment.fileSize));
    }

    return res.send(stream);
  }

  private async getAttachmentForView(
    fileId: string,
    workspaceId: string,
    user: User,
    includeDeleted = false,
  ) {
    if (!isValidUUID(fileId)) {
      throw new NotFoundException('Invalid file id');
    }

    const attachment = await this.attachmentRepo.findById(fileId);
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

  private async getAttachmentForEdit(
    fileId: string,
    workspaceId: string,
    user: User,
  ) {
    const attachment = await this.getAttachmentForView(fileId, workspaceId, user);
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

  private getAttachmentDirectory(item: {
    filePath?: string;
    fileExt?: string;
    mimeType?: string;
  }) {
    if (
      item.filePath?.includes('/Attached-Images/') ||
      this.isImageAttachment(item)
    ) {
      return 'Attached-Images';
    }

    return 'Files';
  }

  private isImageAttachment(item: { fileExt?: string; mimeType?: string }) {
    const mimeType = item.mimeType?.toLowerCase() ?? '';
    const fileExt = item.fileExt?.toLowerCase() ?? '';

    return (
      mimeType.startsWith('image/') ||
      ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'].includes(
        fileExt,
      )
    );
  }

  private normalizeLimit(
    value: number | undefined,
    defaultValue: number,
    max: number,
  ) {
    if (!Number.isInteger(value) || value < 1) {
      return defaultValue;
    }
    return Math.min(value, max);
  }

  private normalizeOffset(value: number | undefined) {
    if (!Number.isInteger(value) || value < 0) {
      return 0;
    }
    return Math.min(value, 10000);
  }

  private async validateParentPageForCreate(
    parentPageId: string | undefined,
    spaceId: string,
    workspaceId: string,
    user: User,
  ) {
    if (!parentPageId) {
      return;
    }

    const parentPage = await this.pageRepo.findById(parentPageId);
    if (
      !parentPage ||
      parentPage.deletedAt ||
      parentPage.spaceId !== spaceId ||
      parentPage.workspaceId !== workspaceId
    ) {
      throw new NotFoundException('Parent page not found');
    }

    await this.pageAccessService.validateCanEdit(parentPage, user);
  }

  private async ensureCanReadTemplate(user: User, template: Template) {
    if (!template.spaceId) return;

    const roles = await this.spaceMemberRepo.getUserSpaceRoles(
      user.id,
      template.spaceId,
    );

    if (!roles || roles.length === 0) {
      throw new ForbiddenException();
    }
  }

  private async ensureCanManageTemplate(
    user: User,
    workspace: Workspace,
    spaceId: string | null,
  ) {
    if (this.isWorkspaceAdmin(user)) {
      if (spaceId) await this.ensureSpaceExists(spaceId, workspace.id);
      return;
    }

    if (!spaceId || !this.membersCanManageTemplates(workspace)) {
      throw new ForbiddenException();
    }

    const ability = await this.spaceAbility.createForUser(user, spaceId);
    if (ability.cannot(SpaceCaslAction.Manage, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }
  }

  private async ensureSpaceExists(spaceId: string, workspaceId: string) {
    const space = await this.spaceService.getSpaceInfo(spaceId, workspaceId);

    if (!space) {
      throw new NotFoundException('Space not found');
    }
  }

  private isWorkspaceAdmin(user: User) {
    return user.role === UserRole.OWNER || user.role === UserRole.ADMIN;
  }

  private membersCanManageTemplates(workspace: Workspace) {
    const settings = (workspace.settings ?? {}) as Record<string, any>;
    return settings.templates?.allowMemberTemplates === true;
  }
}
