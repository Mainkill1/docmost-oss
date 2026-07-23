import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { Workspace } from '@docmost/db/types/entity.types';
import { WorkspaceRepo } from '@docmost/db/repos/workspace/workspace.repo';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { SignupService } from '../auth/services/signup.service';
import { SessionService } from '../session/session.service';
import { SpaceRepo } from '@docmost/db/repos/space/space.repo';
import { SpaceService } from '../space/services/space.service';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import { SpaceMemberService } from '../space/services/space-member.service';
import { SpaceRole, UserRole } from '../../common/helpers/types/permission';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageService } from '../page/services/page.service';
import slugify from '@sindresorhus/slugify';
import { ExternalIdentityLinkRepo } from '@docmost/db/repos/external-identity/external-identity-link.repo';
import { UserSessionRepo } from '@docmost/db/repos/session/user-session.repo';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { AttachmentService } from '../attachment/services/attachment.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { sanitizeFileName } from '../../common/helpers';
import { SearchService } from '../search/search.service';

export type PlaneReferenceType =
  | 'workspace'
  | 'project'
  | 'issue'
  | 'cycle'
  | 'module'
  | 'page'
  | 'view';

export type PlaneReference = {
  url: string;
  type: PlaneReferenceType;
  title: string;
  workspaceSlug?: string;
  projectId?: string;
  issueId?: string;
  issueKey?: string;
  entityId?: string;
  state?: string;
  updatedAt?: string;
};

type ParsedPlaneUrl = Omit<PlaneReference, 'title'> & {
  title?: string;
};

type PlaneEmbedPayload = {
  exp: number;
  workspace: {
    slug: string;
  };
  project: {
    id: string;
    identifier: string;
    name: string;
    spaceSlug: string;
  };
  user: {
    id: string;
    email: string;
    name: string;
  };
  collection?: {
    provider: 'plane';
    key: string;
    workspaceSlug: string;
    projectId: string;
    projectIdentifier?: string;
    name?: string;
  };
  pages?: Array<{
    id: string;
    title: string;
    docmostSlugId: string;
    isDirectory?: boolean;
    collectionKey?: string;
    parentId?: string;
  }>;
  target: {
    mode: 'space' | 'page';
    view?: 'default' | 'files';
    presentation?: 'embed' | 'full';
    returnPath?: string;
  };
};

type PlaneIdentityStatus = 'active' | 'disabled' | 'banned' | 'deleted';

type PlaneIdentityLifecyclePayload = {
  exp: number;
  eventId?: string;
  status: PlaneIdentityStatus;
  reason?: string;
  occurredAt?: string;
  workspace?: {
    slug?: string;
  };
  user: {
    id: string;
    email: string;
    name?: string;
  };
};

const ISSUE_KEY_RE = /^([A-Z][A-Z0-9]{1,15})-(\d{1,8})$/;
const PLANE_PROVIDER = 'plane';

@Injectable()
export class PlaneService {
  private readonly logger = new Logger(PlaneService.name);

  constructor(
    private readonly environmentService: EnvironmentService,
    private readonly workspaceRepo: WorkspaceRepo,
    private readonly userRepo: UserRepo,
    private readonly signupService: SignupService,
    private readonly sessionService: SessionService,
    private readonly spaceRepo: SpaceRepo,
    private readonly spaceService: SpaceService,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly spaceMemberService: SpaceMemberService,
    private readonly pageRepo: PageRepo,
    private readonly pageService: PageService,
    private readonly externalIdentityLinkRepo: ExternalIdentityLinkRepo,
    private readonly userSessionRepo: UserSessionRepo,
    private readonly attachmentRepo: AttachmentRepo,
    private readonly attachmentService: AttachmentService,
    private readonly searchService: SearchService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  async resolveUrl(url: string): Promise<PlaneReference> {
    if (!this.environmentService.isPlaneEnabled()) {
      throw new ServiceUnavailableException('Plane integration is disabled');
    }

    const parsed = this.parseUrl(url);
    return this.withTitle(parsed);
  }

  async search(opts: {
    query: string;
    limit?: number;
    type?: PlaneReferenceType | 'all';
  }): Promise<PlaneReference[]> {
    const query = opts.query.trim();
    if (!query) return [];

    if (this.looksLikeUrl(query)) {
      try {
        const resolved = await this.resolveUrl(query);
        return this.matchesType(resolved, opts.type) ? [resolved] : [];
      } catch (err: any) {
        this.logger.warn(
          `Plane URL search resolve failed: ${err?.message ?? err}`,
        );
        return [];
      }
    }

    const issueKey = query.toUpperCase().match(ISSUE_KEY_RE);
    if (
      issueKey &&
      (!opts.type || opts.type === 'issue' || opts.type === 'all')
    ) {
      const defaultWorkspace =
        this.environmentService.getPlaneDefaultWorkspace();
      if (!defaultWorkspace) return [];

      return [
        this.withTitle({
          type: 'issue',
          workspaceSlug: defaultWorkspace,
          issueKey: issueKey[0],
          url: this.webUrl(`/${defaultWorkspace}/browse/${issueKey[0]}`),
        }),
      ];
    }

    return [];
  }

  async launchEmbeddedWiki(token: string, workspace: Workspace) {
    if (!this.environmentService.isPlaneEnabled()) {
      throw new ServiceUnavailableException('Plane integration is disabled');
    }

    const { payload, user, space, page } = await this.resolveEmbedContext(
      token,
      workspace,
    );
    const authToken = await this.sessionService.createSessionAndToken(user);

    return {
      authToken,
      redirectPath: this.buildEmbedPath(
        space.slug,
        page,
        payload.target?.view,
        payload.target?.presentation,
        payload.target?.returnPath,
      ),
    };
  }

  async unifiedSearch(
    token: string,
    workspace: Workspace,
    query: string,
    limit?: number,
  ) {
    if (!this.environmentService.isPlaneEnabled()) {
      throw new ServiceUnavailableException('Plane integration is disabled');
    }

    const normalizedQuery = query?.trim();
    if (!normalizedQuery || normalizedQuery.length > 256) {
      throw new BadRequestException('Search query is invalid');
    }

    const context = await this.resolveEmbedContext(token, workspace);
    return this.searchService.searchPage(
      {
        query: normalizedQuery,
        spaceId: context.space.id,
        limit: this.normalizeLimit(limit, 25, 100),
      },
      { userId: context.user.id, workspaceId: context.workspace.id },
    );
  }

  async listPageFiles(
    token: string,
    workspace: Workspace,
    opts: {
      cursor?: string;
      limit?: number;
      q?: string;
      typeGroup?: string;
    } = {},
  ) {
    const { page } = await this.resolveEmbedContext(token, workspace);
    if (!page?.id) {
      throw new BadRequestException('Plane page target is required');
    }

    const limit = this.normalizeLimit(opts.limit, 50, 100);
    let rows = await this.attachmentRepo.findByPageId(page.id, workspace.id, {
      cursor: opts.cursor,
      limit: limit + 1,
    });

    if (opts.q?.trim()) {
      const query = opts.q.trim().toLowerCase();
      rows = rows.filter((item: any) =>
        String(item.fileName ?? '')
          .toLowerCase()
          .includes(query),
      );
    }

    if (
      opts.typeGroup?.trim() &&
      opts.typeGroup.trim().toLowerCase() !== 'all'
    ) {
      const typeGroup = opts.typeGroup.trim().toLowerCase();
      rows = rows.filter(
        (item: any) => this.attachmentTypeGroup(item) === typeGroup,
      );
    }

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map((item: any) => this.toPlaneFileResponse(item)),
      meta: {
        nextCursor: hasMore
          ? (items[items.length - 1]?.createdAt?.toISOString?.() ??
            items[items.length - 1]?.createdAt)
          : null,
      },
    };
  }

  async uploadPageFile(opts: {
    token: string;
    workspace: Workspace;
    file: any;
  }) {
    const { user, page } = await this.resolveEmbedContext(
      opts.token,
      opts.workspace,
    );
    if (!page?.id) {
      throw new BadRequestException('Plane page target is required');
    }

    const uploaded = await this.attachmentService.uploadFile({
      filePromise: opts.file,
      pageId: page.id,
      spaceId: page.spaceId,
      userId: user.id,
      workspaceId: opts.workspace.id,
    });

    await this.auditService.logWithContext(
      {
        event: AuditEvent.ATTACHMENT_UPLOADED,
        resourceType: AuditResource.ATTACHMENT,
        resourceId: uploaded?.id,
        spaceId: page.spaceId,
        metadata: {
          pageId: page.id,
          fileName: uploaded?.fileName,
          source: 'plane-direct-storage',
        },
      },
      { workspaceId: opts.workspace.id, actorId: user.id, actorType: 'user' },
    );

    return this.toPlaneFileResponse(uploaded);
  }

  async renamePageFile(opts: {
    token: string;
    workspace: Workspace;
    attachmentId: string;
    fileName: string;
  }) {
    const { user, page } = await this.resolveEmbedContext(
      opts.token,
      opts.workspace,
    );
    const attachment = await this.getPageAttachment(
      opts.attachmentId,
      opts.workspace.id,
      page?.id,
    );

    const fileName = sanitizeFileName(opts.fileName).slice(0, 255);
    if (!fileName) {
      throw new BadRequestException('File name is required');
    }

    const updated = await this.attachmentRepo.renameAttachment(
      attachment.id,
      fileName,
    );

    await this.auditService.logWithContext(
      {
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
          source: 'plane-direct-storage',
        },
      },
      { workspaceId: opts.workspace.id, actorId: user.id, actorType: 'user' },
    );

    return this.toPlaneFileResponse(updated);
  }

  async deletePageFile(opts: {
    token: string;
    workspace: Workspace;
    attachmentId: string;
  }) {
    const { user, page } = await this.resolveEmbedContext(
      opts.token,
      opts.workspace,
    );
    const attachment = await this.getPageAttachment(
      opts.attachmentId,
      opts.workspace.id,
      page?.id,
    );

    await this.attachmentRepo.softDeleteAttachment(attachment.id);
    await this.auditService.logWithContext(
      {
        event: AuditEvent.ATTACHMENT_DELETED,
        resourceType: AuditResource.ATTACHMENT,
        resourceId: attachment.id,
        spaceId: attachment.spaceId,
        metadata: {
          pageId: attachment.pageId,
          fileName: attachment.fileName,
          source: 'plane-direct-storage',
        },
      },
      { workspaceId: opts.workspace.id, actorId: user.id, actorType: 'user' },
    );
  }

  async getPageFileForDownload(opts: {
    token: string;
    workspace: Workspace;
    attachmentId: string;
  }) {
    const { page } = await this.resolveEmbedContext(opts.token, opts.workspace);
    return this.getPageAttachment(
      opts.attachmentId,
      opts.workspace.id,
      page?.id,
    );
  }

  async applyIdentityLifecycle(token: string, workspace: Workspace) {
    if (!this.environmentService.isPlaneEnabled()) {
      throw new ServiceUnavailableException('Plane integration is disabled');
    }
    if (!workspace?.id) {
      throw new NotFoundException('Workspace not found');
    }

    const payload = this.verifyIdentityLifecycleToken(token);
    const externalUserId = payload.user.id.trim();
    const email = payload.user.email.trim().toLowerCase();
    const now = new Date();
    const disabledAt =
      payload.status === 'active' ? null : new Date(payload.occurredAt ?? now);
    const deletedAt =
      payload.status === 'deleted' ? new Date(payload.occurredAt ?? now) : null;

    const existing = await this.externalIdentityLinkRepo.findByExternalIdentity(
      {
        provider: PLANE_PROVIDER,
        workspaceId: workspace.id,
        externalUserId,
      },
    );

    if (!existing) {
      const link = await this.externalIdentityLinkRepo.insertStatusTombstone({
        provider: PLANE_PROVIDER,
        externalUserId,
        externalWorkspaceId: payload.workspace?.slug ?? null,
        workspaceId: workspace.id,
        userId: null,
        email,
        name: payload.user.name?.trim() || null,
        status: payload.status,
        lastAssertedAt: now,
        disabledAt,
        deletedAt,
        metadata: this.identityMetadata(payload),
      });

      return { status: 'stored', mapped: false, identityId: link.id };
    }

    const link = await this.externalIdentityLinkRepo.updateStatus(existing.id, {
      externalWorkspaceId:
        payload.workspace?.slug ?? existing.externalWorkspaceId ?? null,
      email,
      name: payload.user.name?.trim() || existing.name,
      status: payload.status,
      lastAssertedAt: now,
      disabledAt,
      deletedAt,
      metadata: this.identityMetadata(payload),
    });

    if (existing.userId) {
      if (payload.status === 'active') {
        await this.userRepo.updateUser(
          { deactivatedAt: null },
          existing.userId,
          workspace.id,
        );
      } else {
        await this.userRepo.updateUser(
          { deactivatedAt: disabledAt ?? now },
          existing.userId,
          workspace.id,
        );
        await this.userSessionRepo.revokeByUserId(
          existing.userId,
          workspace.id,
        );
      }
    }

    return {
      status: 'applied',
      mapped: !!existing.userId,
      identityId: link.id,
    };
  }

  private parseUrl(rawUrl: string): ParsedPlaneUrl {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch (err) {
      throw new BadRequestException('Invalid Plane URL');
    }

    if (!this.isAllowedLocalHost(url.hostname)) {
      throw new BadRequestException(
        'Only configured local Plane URLs are supported',
      );
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length === 0) {
      return { type: 'workspace', url: rawUrl };
    }

    const [workspaceSlug, section, firstId, subSection, secondId] = segments;

    if (section === 'browse' && firstId) {
      return {
        type: 'issue',
        workspaceSlug,
        issueKey: firstId.toUpperCase(),
        url: rawUrl,
      };
    }

    if (section === 'projects' && firstId) {
      if (!subSection || subSection === 'issues') {
        if (secondId) {
          return {
            type: 'issue',
            workspaceSlug,
            projectId: firstId,
            issueId: secondId,
            url: rawUrl,
          };
        }

        return {
          type: 'project',
          workspaceSlug,
          projectId: firstId,
          url: rawUrl,
        };
      }

      if (
        ['cycles', 'modules', 'pages', 'views'].includes(subSection) &&
        secondId
      ) {
        const type = subSection.slice(0, -1) as PlaneReferenceType;
        return {
          type,
          workspaceSlug,
          projectId: firstId,
          entityId: secondId,
          url: rawUrl,
        };
      }
    }

    if (section === 'wiki' && firstId) {
      return {
        type: 'page',
        workspaceSlug,
        entityId: firstId,
        url: rawUrl,
      };
    }

    return {
      type: 'workspace',
      workspaceSlug,
      url: rawUrl,
    };
  }

  private withTitle(reference: ParsedPlaneUrl): PlaneReference {
    if (reference.title) return reference as PlaneReference;

    const workspace = reference.workspaceSlug
      ? `${reference.workspaceSlug} / `
      : '';
    const title = (() => {
      if (reference.type === 'issue') {
        return reference.issueKey
          ? `Plane work item ${reference.issueKey}`
          : `Plane work item ${reference.issueId ?? reference.url}`;
      }
      if (reference.type === 'project') return `${workspace}Plane project`;
      if (reference.type === 'cycle') return `${workspace}Plane cycle`;
      if (reference.type === 'module') return `${workspace}Plane module`;
      if (reference.type === 'page') return `${workspace}Plane page`;
      if (reference.type === 'view') return `${workspace}Plane view`;
      return reference.workspaceSlug
        ? `Plane workspace ${reference.workspaceSlug}`
        : 'Plane';
    })();

    return {
      ...reference,
      title,
    };
  }

  private webUrl(path: string): string {
    const base = this.environmentService.getPlanePublicUrl();
    return new URL(path, base).toString();
  }

  private looksLikeUrl(value: string): boolean {
    return /^https?:\/\//i.test(value);
  }

  private matchesType(
    reference: PlaneReference,
    type?: PlaneReferenceType | 'all',
  ): boolean {
    return !type || type === 'all' || reference.type === type;
  }

  private isAllowedLocalHost(hostname: string): boolean {
    const host = hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === 'host.docker.internal' ||
      host === 'plane' ||
      host === 'plane-proxy' ||
      host === '::1' ||
      host.startsWith('127.')
    ) {
      return true;
    }

    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;

    const match = host.match(/^172\.(\d{1,2})\.\d{1,3}\.\d{1,3}$/);
    if (match) {
      const second = Number(match[1]);
      return second >= 16 && second <= 31;
    }

    return false;
  }

  private verifySignedToken<T>(token: string, label: string): T {
    const secret = this.environmentService.getLocalIntegrationSecret();
    if (!secret) {
      throw new ServiceUnavailableException(
        'Local integration secret is not configured',
      );
    }

    const [encodedPayload, signature] = token.split('.');
    if (!encodedPayload || !signature) {
      throw new BadRequestException(`Invalid ${label} token`);
    }

    const expectedSignature = this.signTokenSegment(encodedPayload, secret);
    const actualBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
    if (
      actualBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      throw new BadRequestException(`Invalid ${label} token signature`);
    }

    try {
      return JSON.parse(this.base64UrlDecode(encodedPayload)) as T;
    } catch {
      throw new BadRequestException(`Invalid ${label} token payload`);
    }
  }

  private verifyEmbedToken(token: string): PlaneEmbedPayload {
    const payload = this.verifySignedToken<PlaneEmbedPayload>(
      token,
      'Plane embed',
    );

    if (!payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      throw new BadRequestException('Plane embed token expired');
    }

    if (
      !payload?.user?.id ||
      !payload?.user?.email ||
      !payload?.project?.spaceSlug
    ) {
      throw new BadRequestException('Plane embed token is incomplete');
    }

    if (payload.collection) {
      const expectedKey = this.planeCollectionKey(
        payload.workspace?.slug,
        payload.project.id,
      );
      if (
        payload.collection.provider !== 'plane' ||
        payload.collection.key !== expectedKey ||
        payload.collection.workspaceSlug !== payload.workspace?.slug ||
        payload.collection.projectId !== payload.project.id
      ) {
        throw new BadRequestException(
          'Plane embed collection identity is invalid',
        );
      }
    }

    return payload;
  }

  private planeCollectionKey(workspaceSlug?: string, projectId?: string) {
    return `plane:${(workspaceSlug ?? '').trim()}:${(projectId ?? '').trim()}`;
  }

  private verifyIdentityLifecycleToken(
    token: string,
  ): PlaneIdentityLifecyclePayload {
    const payload = this.verifySignedToken<PlaneIdentityLifecyclePayload>(
      token,
      'Plane identity lifecycle',
    );

    if (!payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      throw new BadRequestException('Plane identity lifecycle token expired');
    }

    if (
      !payload?.user?.id ||
      !payload?.user?.email ||
      !['active', 'disabled', 'banned', 'deleted'].includes(payload.status)
    ) {
      throw new BadRequestException(
        'Plane identity lifecycle token is incomplete',
      );
    }

    return payload;
  }

  private signTokenSegment(value: string, secret: string): string {
    return this.base64UrlEncode(
      createHmac('sha256', secret).update(value).digest(),
    );
  }

  private base64UrlEncode(input: Buffer): string {
    return input
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }

  private base64UrlDecode(value: string): string {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padding = '='.repeat((4 - (normalized.length % 4 || 4)) % 4);
    return Buffer.from(`${normalized}${padding}`, 'base64').toString('utf8');
  }

  private async ensurePlaneUser(
    payload: PlaneEmbedPayload,
    workspaceId: string,
  ) {
    const email = payload.user.email.trim().toLowerCase();
    const externalUserId = payload.user.id.trim();
    const existingIdentity =
      await this.externalIdentityLinkRepo.findByExternalIdentity({
        provider: PLANE_PROVIDER,
        workspaceId,
        externalUserId,
      });

    if (existingIdentity?.status && existingIdentity.status !== 'active') {
      throw new ForbiddenException('Plane identity is not active');
    }

    if (existingIdentity?.userId) {
      const mappedUser = await this.userRepo.findById(
        existingIdentity.userId,
        workspaceId,
      );

      if (!mappedUser) {
        throw new ForbiddenException(
          'Mapped Plane identity user is unavailable',
        );
      }

      if (mappedUser.email.toLowerCase() !== email) {
        this.logger.warn(
          `Plane identity email mismatch for ${externalUserId}: mapped ${mappedUser.email}, asserted ${email}`,
        );
      }

      await this.cachePlaneIdentity(payload, workspaceId, mappedUser.id);
      return mappedUser;
    }

    let user = await this.userRepo.findByEmail(email, workspaceId);
    if (user) {
      await this.cachePlaneIdentity(payload, workspaceId, user.id);
      return user;
    }

    user = await this.signupService.signup(
      {
        name: payload.user.name?.trim() || email.split('@')[0],
        email,
        password: randomBytes(18).toString('hex'),
      },
      workspaceId,
    );

    await this.userRepo.updateUser(
      {
        emailVerifiedAt: new Date(),
        hasGeneratedPassword: true,
        role: user.role ?? UserRole.MEMBER,
      },
      user.id,
      workspaceId,
    );

    const createdUser =
      (await this.userRepo.findById(user.id, workspaceId)) ?? user;
    await this.cachePlaneIdentity(payload, workspaceId, createdUser.id);
    return createdUser;
  }

  private async resolveEmbedContext(token: string, workspace: Workspace) {
    const payload = this.verifyEmbedToken(token);
    workspace = await this.ensurePlaneWorkspace(payload, workspace);

    const user = await this.ensurePlaneUser(payload, workspace.id);
    const space = await this.ensureProjectSpace(payload, workspace.id, user.id);
    const page = await this.ensurePageChain(
      payload.pages ?? [],
      workspace.id,
      space.id,
      user.id,
      payload.collection?.key,
    );

    return { payload, workspace, user, space, page };
  }

  private async ensurePlaneWorkspace(
    payload: PlaneEmbedPayload,
    workspace?: Workspace,
  ): Promise<Workspace> {
    if (workspace?.id) return workspace;

    const existing = await this.workspaceRepo.findFirst();
    if (existing?.id) return existing;

    const email = payload.user.email.trim().toLowerCase();
    const name = (payload.user.name?.trim() || email.split('@')[0]).slice(
      0,
      50,
    );
    const workspaceName = (
      payload.workspace?.slug?.trim() ||
      payload.project?.name?.trim() ||
      'Plane Wiki'
    ).slice(0, 50);

    try {
      const setup = await this.signupService.initialSetup({
        name,
        email,
        password: randomBytes(24).toString('hex'),
        workspaceName,
      });
      return setup.workspace;
    } catch (error) {
      const concurrentlyCreated = await this.workspaceRepo.findFirst();
      if (concurrentlyCreated?.id) return concurrentlyCreated;
      throw error;
    }
  }

  private async cachePlaneIdentity(
    payload: PlaneEmbedPayload,
    workspaceId: string,
    userId: string,
  ) {
    return this.externalIdentityLinkRepo.upsertLink({
      provider: PLANE_PROVIDER,
      externalUserId: payload.user.id.trim(),
      externalWorkspaceId: payload.workspace?.slug ?? null,
      workspaceId,
      userId,
      email: payload.user.email.trim().toLowerCase(),
      name: payload.user.name?.trim() || null,
      status: 'active',
      lastAssertedAt: new Date(),
      disabledAt: null,
      deletedAt: null,
      metadata: {
        source: 'embed-launch',
        planeProjectId: payload.project.id,
        planeProjectIdentifier: payload.project.identifier,
      },
    });
  }

  private identityMetadata(payload: PlaneIdentityLifecyclePayload) {
    return {
      source: 'identity-lifecycle',
      eventId: payload.eventId ?? null,
      reason: payload.reason ?? null,
      occurredAt: payload.occurredAt ?? null,
    };
  }

  private async ensureProjectSpace(
    payload: PlaneEmbedPayload,
    workspaceId: string,
    userId: string,
  ) {
    let space = await this.spaceRepo.findBySlug(
      payload.project.spaceSlug,
      workspaceId,
      { includeMemberCount: false },
    );

    if (!space) {
      const user = await this.userRepo.findById(userId, workspaceId);
      space = await this.spaceService.createSpace(user, workspaceId, {
        name:
          payload.collection?.name?.trim() ||
          payload.project.name?.trim() ||
          payload.project.identifier ||
          'Project Wiki',
        slug: payload.project.spaceSlug,
        description: `Plane project wiki for ${payload.collection?.projectIdentifier || payload.project.identifier || payload.project.name || payload.project.id}`,
      });
    }

    const membership = await this.spaceMemberRepo.getSpaceMemberByTypeId(
      space.id,
      { userId },
    );
    if (!membership) {
      await this.spaceMemberService.addUserToSpace(
        userId,
        space.id,
        SpaceRole.WRITER,
        workspaceId,
      );
    }

    return space;
  }

  private async ensurePageChain(
    pages: NonNullable<PlaneEmbedPayload['pages']>,
    workspaceId: string,
    spaceId: string,
    userId: string,
    collectionKey?: string,
  ) {
    let parentPageId: string | undefined = undefined;
    let currentPage = null;
    let parentPlanePageId: string | undefined = undefined;

    for (const entry of pages) {
      if (
        (entry.collectionKey && entry.collectionKey !== collectionKey) ||
        (entry.parentId && entry.parentId !== parentPlanePageId)
      ) {
        throw new BadRequestException(
          'Plane page identity metadata is invalid',
        );
      }
      const title = entry.title?.trim() || 'Untitled';
      const existingPage = await this.pageRepo.findById(entry.docmostSlugId, {
        includeSpace: true,
      });

      if (existingPage && existingPage.workspaceId !== workspaceId) {
        this.logger.warn(
          `Plane embed page slug collision for ${entry.docmostSlugId}: existing workspace ${existingPage.workspaceId}, requested workspace ${workspaceId}`,
        );
        throw new BadRequestException(
          'Plane page maps to a different workspace',
        );
      }

      if (!existingPage) {
        currentPage = await this.pageRepo.insertPage({
          slugId: entry.docmostSlugId,
          title,
          position: await this.pageService.nextPagePosition(
            spaceId,
            parentPageId,
          ),
          parentPageId: parentPageId ?? null,
          spaceId,
          creatorId: userId,
          workspaceId,
          lastUpdatedById: userId,
          isBase: false,
        });
      } else {
        const needsUpdate =
          existingPage.title !== title ||
          existingPage.parentPageId !== (parentPageId ?? null) ||
          existingPage.spaceId !== spaceId;

        if (needsUpdate) {
          await this.pageRepo.updatePage(
            {
              title,
              parentPageId: parentPageId ?? null,
              spaceId,
              workspaceId,
              lastUpdatedById: userId,
            } as any,
            existingPage.id,
          );
          currentPage = await this.pageRepo.findById(existingPage.id, {
            includeSpace: true,
          });
        } else {
          currentPage = existingPage;
        }
      }

      parentPageId = currentPage?.id;
      parentPlanePageId = entry.id;
    }

    return currentPage;
  }

  private buildEmbedPath(
    spaceSlug: string,
    page?: { slugId?: string; title?: string } | null,
    view: 'default' | 'files' = 'default',
    presentation: 'embed' | 'full' = 'embed',
    returnPath?: string,
  ): string {
    const query = new URLSearchParams();
    if (presentation === 'embed') {
      query.set('embed', 'plane');
    } else {
      query.set('source', 'plane');
      if (this.isSafePlaneReturnPath(returnPath))
        query.set('return', returnPath);
    }
    const suffix = `?${query.toString()}`;
    if (!page?.slugId) {
      return `/s/${spaceSlug}${suffix}`;
    }

    const titleSlug = slugify(page.title?.substring(0, 70) || 'untitled', {
      customReplacements: [
        ['♥', ''],
        ['🦄', ''],
      ],
    });
    const pagePath = `/s/${spaceSlug}/p/${titleSlug}-${page.slugId}`;
    if (view === 'files') {
      return `${pagePath}/files${suffix}`;
    }
    return `${pagePath}${suffix}`;
  }

  private isSafePlaneReturnPath(value?: string): value is string {
    if (!value || !value.startsWith('/') || value.startsWith('//'))
      return false;
    try {
      return (
        new URL(value, 'http://plane.local').origin === 'http://plane.local'
      );
    } catch {
      return false;
    }
  }

  private normalizeLimit(
    value: number | undefined,
    defaultValue: number,
    max: number,
  ) {
    if (!Number.isInteger(value) || value < 1) return defaultValue;
    return Math.min(value, max);
  }

  private async getPageAttachment(
    attachmentId: string,
    workspaceId: string,
    pageId?: string | null,
  ) {
    if (!pageId) {
      throw new BadRequestException('Plane page target is required');
    }
    const attachment = await this.attachmentRepo.findById(attachmentId);
    if (
      !attachment ||
      attachment.workspaceId !== workspaceId ||
      attachment.pageId !== pageId ||
      attachment.deletedAt
    ) {
      throw new NotFoundException('File not found');
    }
    return attachment;
  }

  private toPlaneFileResponse(item: any) {
    return {
      id: item.id,
      fileName: item.fileName,
      fileSize: item.fileSize,
      fileExt: item.fileExt,
      mimeType: item.mimeType,
      type: item.type,
      directory: this.attachmentDirectory(item),
      isImage: this.attachmentTypeGroup(item) === 'image',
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

  private attachmentDirectory(item: any) {
    if (
      item.filePath?.includes('/Attached-Images/') ||
      this.attachmentTypeGroup(item) === 'image'
    ) {
      return 'Attached-Images';
    }
    return 'Files';
  }

  private attachmentTypeGroup(item: any) {
    const mimeType = String(item.mimeType ?? '').toLowerCase();
    const fileExt = String(item.fileExt ?? '').toLowerCase();
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('audio/')) return 'audio';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType === 'application/pdf' || fileExt === '.pdf') return 'pdf';
    if (
      [
        '.doc',
        '.docx',
        '.odt',
        '.rtf',
        '.txt',
        '.md',
        '.csv',
        '.xls',
        '.xlsx',
        '.ppt',
        '.pptx',
      ].includes(fileExt)
    ) {
      return 'document';
    }
    if (
      ['.zip', '.tar', '.gz', '.tgz', '.rar', '.7z', '.bz2'].includes(fileExt)
    ) {
      return 'archive';
    }
    return 'file';
  }
}
