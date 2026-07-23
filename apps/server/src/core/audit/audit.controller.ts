import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { executeWithCursorPagination } from '@docmost/db/pagination/cursor-pagination';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { UserRole } from '../../common/helpers/types/permission';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { getPageTitle } from '../../common/helpers';

class AuditListDto extends PaginationOptions {
  @IsOptional()
  @IsString()
  event?: string;

  @IsOptional()
  @IsString()
  resourceType?: string;

  @IsOptional()
  @IsString()
  actorId?: string;

  @IsOptional()
  @IsString()
  spaceId?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;
}

class UpdateAuditRetentionDto {
  @IsInt()
  @Min(1)
  @Max(36500)
  auditRetentionDays: number;
}

@UseGuards(JwtAuthGuard)
@Controller('audit')
export class AuditController {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('/')
  async list(
    @Body() dto: AuditListDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    this.ensureOwner(user);

    let query = this.db
      .selectFrom('audit')
      .leftJoin('users as actor', 'actor.id', 'audit.actorId')
      .leftJoin(
        'spaces as resourceSpace',
        'resourceSpace.id',
        'audit.resourceId',
      )
      .leftJoin(
        'groups as resourceGroup',
        'resourceGroup.id',
        'audit.resourceId',
      )
      .leftJoin('pages as resourcePage', 'resourcePage.id', 'audit.resourceId')
      .select([
        'audit.id',
        'audit.workspaceId',
        'audit.actorId',
        'audit.actorType',
        'audit.event',
        'audit.resourceType',
        'audit.resourceId',
        'audit.spaceId',
        'audit.changes',
        'audit.metadata',
        'audit.ipAddress',
        'audit.createdAt',
        'actor.id as actorUserId',
        'actor.name as actorName',
        'actor.email as actorEmail',
        'actor.avatarUrl as actorAvatarUrl',
        'resourceSpace.id as resourceSpaceId',
        'resourceSpace.name as resourceSpaceName',
        'resourceSpace.slug as resourceSpaceSlug',
        'resourceGroup.id as resourceGroupId',
        'resourceGroup.name as resourceGroupName',
        'resourcePage.id as resourcePageId',
        'resourcePage.title as resourcePageTitle',
        'resourcePage.slugId as resourcePageSlugId',
      ])
      .where('audit.workspaceId', '=', workspace.id);

    if (dto.event) {
      query = query.where('audit.event', '=', dto.event);
    }
    if (dto.resourceType) {
      query = query.where('audit.resourceType', '=', dto.resourceType);
    }
    if (dto.actorId) {
      query = query.where('audit.actorId', '=', dto.actorId);
    }
    if (dto.spaceId) {
      query = query.where('audit.spaceId', '=', dto.spaceId);
    }
    if (dto.startDate) {
      query = query.where('audit.createdAt', '>=', new Date(dto.startDate));
    }
    if (dto.endDate) {
      query = query.where('audit.createdAt', '<=', new Date(dto.endDate));
    }

    const result = await executeWithCursorPagination(query, {
      perPage: dto.limit,
      cursor: dto.cursor,
      beforeCursor: dto.beforeCursor,
      fields: [
        { expression: 'audit.createdAt', direction: 'desc', key: 'createdAt' },
        { expression: 'audit.id', direction: 'desc', key: 'id' },
      ],
      parseCursor: (cursor) => ({
        createdAt: new Date(cursor.createdAt),
        id: cursor.id,
      }),
    });

    return {
      ...result,
      items: result.items.map((entry) => this.toAuditResponse(entry)),
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('/retention')
  async getRetention(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    this.ensureOwner(user);

    const row = await this.db
      .selectFrom('workspaces')
      .select(['auditRetentionDays'])
      .where('id', '=', workspace.id)
      .executeTakeFirst();

    return { retentionDays: row?.auditRetentionDays ?? 365 };
  }

  @HttpCode(HttpStatus.OK)
  @Post('/retention/update')
  async updateRetention(
    @Body() dto: UpdateAuditRetentionDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    this.ensureOwner(user);

    await this.auditService.updateRetention(
      workspace.id,
      dto.auditRetentionDays,
    );

    return { retentionDays: dto.auditRetentionDays };
  }

  private ensureOwner(user: User) {
    if (user.role !== UserRole.OWNER) {
      throw new ForbiddenException();
    }
  }

  private toAuditResponse(entry: any) {
    const resource = this.getResource(entry);

    return {
      id: entry.id,
      workspaceId: entry.workspaceId,
      actorId: entry.actorId,
      actorType: entry.actorType,
      event: entry.event,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      spaceId: entry.spaceId,
      changes: entry.changes,
      metadata: entry.metadata,
      ipAddress: entry.ipAddress,
      createdAt: entry.createdAt,
      actor: entry.actorUserId
        ? {
            id: entry.actorUserId,
            name: entry.actorName,
            email: entry.actorEmail,
            avatarUrl: entry.actorAvatarUrl,
          }
        : undefined,
      resource,
    };
  }

  private getResource(entry: any) {
    if (entry.resourceSpaceId) {
      return {
        id: entry.resourceSpaceId,
        name: entry.resourceSpaceName,
        slug: entry.resourceSpaceSlug,
      };
    }

    if (entry.resourceGroupId) {
      return {
        id: entry.resourceGroupId,
        name: entry.resourceGroupName,
      };
    }

    if (entry.resourcePageId) {
      return {
        id: entry.resourcePageId,
        name: getPageTitle(entry.resourcePageTitle),
        slugId: entry.resourcePageSlugId,
      };
    }

    const metadata = entry.metadata ?? {};
    const name =
      metadata.resourceName ??
      metadata.name ??
      metadata.title ??
      metadata.email ??
      metadata.spaceName ??
      metadata.userId ??
      metadata.groupId;

    if (!entry.resourceId && !name) return undefined;

    return {
      id: entry.resourceId,
      name: name ?? entry.resourceId,
    };
  }
}
