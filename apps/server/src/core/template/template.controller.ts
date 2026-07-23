import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { TemplateRepo } from '@docmost/db/repos/template/template.repo';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import { Template, User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { UserRole } from '../../common/helpers/types/permission';
import SpaceAbilityFactory from '../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../casl/interfaces/space-ability.type';
import { PageAccessService } from '../page/page-access/page-access.service';
import { PageService } from '../page/services/page.service';
import { jsonToNode, jsonToText } from '../../collaboration/collaboration.util';
import {
  CreateTemplateDto,
  ListTemplatesDto,
  TemplateIdDto,
  UpdateTemplateDto,
  UseTemplateDto,
} from './dto/template.dto';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';

@UseGuards(JwtAuthGuard)
@Controller('templates')
export class TemplateController {
  constructor(
    private readonly templateRepo: TemplateRepo,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly pageAccessService: PageAccessService,
    private readonly pageService: PageService,
    @InjectKysely() private readonly db: KyselyDB,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('/')
  async list(
    @Body() dto: ListTemplatesDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const accessibleSpaceIds = await this.spaceMemberRepo.getUserSpaceIds(
      user.id,
    );

    return this.templateRepo.findTemplates(
      workspace.id,
      accessibleSpaceIds,
      dto,
      { spaceId: dto.spaceId },
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('/info')
  async info(@Body() dto: TemplateIdDto, @AuthUser() user: User) {
    const template = await this.templateRepo.findById(
      dto.templateId,
      user.workspaceId,
      { includeContent: true },
    );

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.ensureCanReadTemplate(user, template);

    return template;
  }

  @HttpCode(HttpStatus.OK)
  @Post('/create')
  async create(
    @Body() dto: CreateTemplateDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.ensureCanManageTemplate(user, workspace, dto.spaceId ?? null);

    const content = this.normalizeTemplateContent(dto.content ?? null);
    const result = await this.templateRepo.insertTemplate({
      title: dto.title,
      description: dto.description ?? null,
      content: content as any,
      icon: dto.icon ?? null,
      spaceId: dto.spaceId ?? null,
      workspaceId: workspace.id,
      creatorId: user.id,
      lastUpdatedById: user.id,
      textContent: this.toTextContent(content),
    });

    const template = await this.templateRepo.findById(result.id, workspace.id, {
      includeContent: true,
    });

    this.auditService.log({
      event: AuditEvent.TEMPLATE_CREATED,
      resourceType: AuditResource.TEMPLATE,
      resourceId: template.id,
      spaceId: template.spaceId,
      changes: {
        after: {
          title: template.title,
          spaceId: template.spaceId,
        },
      },
    });

    return template;
  }

  @HttpCode(HttpStatus.OK)
  @Post('/update')
  async update(
    @Body() dto: UpdateTemplateDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const existing = await this.templateRepo.findById(
      dto.templateId,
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
      update.content = this.normalizeTemplateContent(dto.content);
      update.textContent = this.toTextContent(update.content);
    }

    await this.templateRepo.updateTemplate(
      update,
      dto.templateId,
      workspace.id,
    );

    const template = await this.templateRepo.findById(
      dto.templateId,
      workspace.id,
      { includeContent: true },
    );

    this.auditService.log({
      event: AuditEvent.TEMPLATE_UPDATED,
      resourceType: AuditResource.TEMPLATE,
      resourceId: template.id,
      spaceId: template.spaceId,
      changes: {
        before: {
          title: existing.title,
          spaceId: existing.spaceId,
        },
        after: {
          title: template.title,
          spaceId: template.spaceId,
        },
      },
    });

    return template;
  }

  @HttpCode(HttpStatus.OK)
  @Post('/delete')
  async delete(
    @Body() dto: TemplateIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const template = await this.templateRepo.findById(
      dto.templateId,
      workspace.id,
    );

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    await this.ensureCanManageTemplate(user, workspace, template.spaceId);
    await this.templateRepo.deleteTemplate(template.id, workspace.id);

    this.auditService.log({
      event: AuditEvent.TEMPLATE_DELETED,
      resourceType: AuditResource.TEMPLATE,
      resourceId: template.id,
      spaceId: template.spaceId,
      changes: {
        before: {
          title: template.title,
          spaceId: template.spaceId,
        },
      },
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('/use')
  async use(
    @Body() dto: UseTemplateDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const template = await this.templateRepo.findById(
      dto.templateId,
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
      title: template.title,
      icon: template.icon,
      spaceId: dto.spaceId,
      parentPageId: dto.parentPageId,
      content: (template.content ?? undefined) as object,
      format: 'json',
    });

    this.auditService.log({
      event: AuditEvent.TEMPLATE_USED,
      resourceType: AuditResource.TEMPLATE,
      resourceId: template.id,
      spaceId: dto.spaceId,
      metadata: {
        templateTitle: template.title,
        pageId: page.id,
        pageTitle: page.title,
      },
    });

    return page;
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
    const space = await this.db
      .selectFrom('spaces')
      .select(['id'])
      .where('id', '=', spaceId)
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();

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

  private async validateParentPageForCreate(
    parentPageId: string | undefined,
    spaceId: string,
    workspaceId: string,
    user: User,
  ) {
    if (!parentPageId) {
      return;
    }

    const parentPage = await this.pageService.findById(parentPageId);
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

  private toTextContent(content: unknown): string | null {
    if (!content || typeof content !== 'object') return null;
    return jsonToText(content as any);
  }

  private normalizeTemplateContent(content: unknown): object | null {
    if (content === undefined || content === null) {
      return null;
    }

    if (typeof content !== 'object') {
      throw new BadRequestException('Invalid template content');
    }

    try {
      jsonToNode(content as any);
    } catch {
      throw new BadRequestException('Invalid template content');
    }

    return content as object;
  }
}
