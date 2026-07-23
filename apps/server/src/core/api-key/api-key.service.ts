import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { TokenService } from '../auth/services/token.service';
import { JwtApiKeyPayload } from '../auth/dto/jwt-payload';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { WorkspaceRepo } from '@docmost/db/repos/workspace/workspace.repo';
import { isUserDisabled } from '../../common/helpers';
import { CreateApiKeyDto, UpdateApiKeyDto } from './dto/api-key.dto';
import { DEFAULT_API_KEY_SCOPES } from './api-key.constants';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';

@Injectable()
export class ApiKeyService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly tokenService: TokenService,
    private readonly userRepo: UserRepo,
    private readonly workspaceRepo: WorkspaceRepo,
  ) {}

  async list(user: User, pagination: PaginationOptions) {
    const limit = pagination?.limit || 25;
    const items = await this.db
      .selectFrom('apiKeys')
      .leftJoin('users as creator', 'creator.id', 'apiKeys.creatorId')
      .select([
        'apiKeys.id',
        'apiKeys.name',
        'apiKeys.creatorId',
        'apiKeys.workspaceId',
        'apiKeys.expiresAt',
        'apiKeys.lastUsedAt',
        'apiKeys.createdAt',
        'apiKeys.updatedAt',
        'apiKeys.scopes',
        'creator.id as creator_id',
        'creator.name as creator_name',
        'creator.email as creator_email',
      ])
      .where('apiKeys.creatorId', '=', user.id)
      .where('apiKeys.workspaceId', '=', user.workspaceId)
      .where('apiKeys.deletedAt', 'is', null)
      .orderBy('apiKeys.createdAt', 'desc')
      .limit(limit)
      .execute();

    return {
      items: items.map((item: any) => this.serialize(item)),
      meta: {
        limit,
        hasNextPage: false,
        hasPrevPage: false,
        nextCursor: null,
        prevCursor: null,
      },
    };
  }

  async create(user: User, workspace: Workspace, dto: CreateApiKeyDto) {
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Expiration must be in the future');
    }

    const scopes = dto.scopes?.length ? dto.scopes : DEFAULT_API_KEY_SCOPES;
    const apiKey = await this.db
      .insertInto('apiKeys')
      .values({
        name: dto.name,
        creatorId: user.id,
        workspaceId: workspace.id,
        expiresAt,
        scopes: scopes as any,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const token = await this.tokenService.generateApiToken({
      apiKeyId: apiKey.id,
      user,
      workspaceId: workspace.id,
      expiresIn: expiresAt
        ? Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
        : undefined,
    });

    return { ...this.serialize(apiKey), token };
  }

  async update(user: User, dto: UpdateApiKeyDto) {
    const apiKey = await this.db
      .updateTable('apiKeys')
      .set({ name: dto.name, updatedAt: new Date() })
      .where('id', '=', dto.apiKeyId)
      .where('creatorId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .returningAll()
      .executeTakeFirst();

    if (!apiKey) {
      throw new BadRequestException('API key not found');
    }

    return this.serialize(apiKey);
  }

  async revoke(user: User, apiKeyId: string) {
    await this.db
      .updateTable('apiKeys')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('id', '=', apiKeyId)
      .where('creatorId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .execute();
  }

  async validateApiKey(payload: JwtApiKeyPayload) {
    const apiKey = await this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where('id', '=', payload.apiKeyId)
      .where('creatorId', '=', payload.sub)
      .where('workspaceId', '=', payload.workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();

    if (!apiKey || (apiKey.expiresAt && apiKey.expiresAt.getTime() <= Date.now())) {
      throw new UnauthorizedException();
    }

    const [workspace, user] = await Promise.all([
      this.workspaceRepo.findById(payload.workspaceId),
      this.userRepo.findById(payload.sub, payload.workspaceId),
    ]);

    if (!workspace || !user || isUserDisabled(user)) {
      throw new UnauthorizedException();
    }

    await this.db
      .updateTable('apiKeys')
      .set({ lastUsedAt: new Date() })
      .where('id', '=', apiKey.id)
      .execute();

    return {
      user,
      workspace,
      apiKey: this.serialize(apiKey),
    };
  }

  private serialize(apiKey: any) {
    let scopes =
      typeof apiKey.scopes === 'string' ? JSON.parse(apiKey.scopes) : apiKey.scopes;
    if (Array.isArray(scopes)) {
      scopes = scopes.flatMap((scope) => {
        if (typeof scope !== 'string') return [];
        if (!scope.trim().startsWith('[')) return [scope];
        try {
          const parsed = JSON.parse(scope);
          return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
        } catch {
          return [scope];
        }
      });
    }

    return {
      id: apiKey.id,
      name: apiKey.name,
      creatorId: apiKey.creatorId,
      workspaceId: apiKey.workspaceId,
      expiresAt: apiKey.expiresAt,
      lastUsedAt: apiKey.lastUsedAt,
      createdAt: apiKey.createdAt,
      updatedAt: apiKey.updatedAt,
      scopes: scopes?.length ? [...new Set(scopes)] : DEFAULT_API_KEY_SCOPES,
      creator: apiKey.creator_id
        ? {
            id: apiKey.creator_id,
            name: apiKey.creator_name,
            email: apiKey.creator_email,
          }
        : undefined,
    };
  }
}
