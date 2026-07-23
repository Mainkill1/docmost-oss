import { Injectable, Logger } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { ClsService } from 'nestjs-cls';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import {
  AuditLogPayload,
  ActorType,
  EXCLUDED_AUDIT_EVENTS,
} from '../../common/events/audit-events';
import {
  AuditContext,
  AUDIT_CONTEXT_KEY,
} from '../../common/middlewares/audit-context.middleware';

export type AuditLogContext = {
  workspaceId: string;
  actorId?: string;
  actorType?: ActorType;
  ipAddress?: string;
  userAgent?: string;
};

export type IAuditService = {
  log(payload: AuditLogPayload): void | Promise<void>;
  logWithContext(
    payload: AuditLogPayload,
    context: AuditLogContext,
  ): void | Promise<void>;
  logBatchWithContext(
    payloads: AuditLogPayload[],
    context: AuditLogContext,
  ): void | Promise<void>;
  setActorId(actorId: string): void;
  setActorType(actorType: ActorType): void;
  updateRetention(
    workspaceId: string,
    retentionDays: number,
  ): void | Promise<void>;
};

export const AUDIT_SERVICE = Symbol('AUDIT_SERVICE');

@Injectable()
export class LocalAuditService implements IAuditService {
  private readonly logger = new Logger(LocalAuditService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly cls: ClsService,
  ) {}

  log(payload: AuditLogPayload): void {
    const context = this.cls.get<AuditContext>(AUDIT_CONTEXT_KEY);
    if (!context?.workspaceId) return;

    this.insert(payload, context as AuditLogContext).catch((err) => {
      this.logger.warn(`Failed to write audit log: ${err.message}`);
    });
  }

  logWithContext(
    payload: AuditLogPayload,
    context: AuditLogContext,
  ): Promise<void> {
    return this.insert(payload, context);
  }

  logBatchWithContext(
    payloads: AuditLogPayload[],
    context: AuditLogContext,
  ): Promise<void> {
    return this.insertMany(payloads, context);
  }

  setActorId(actorId: string): void {
    const context = this.cls.get<AuditContext>(AUDIT_CONTEXT_KEY);
    if (!context) return;
    context.actorId = actorId;
    this.cls.set(AUDIT_CONTEXT_KEY, context);
  }

  setActorType(actorType: ActorType): void {
    const context = this.cls.get<AuditContext>(AUDIT_CONTEXT_KEY);
    if (!context) return;
    context.actorType = actorType;
    this.cls.set(AUDIT_CONTEXT_KEY, context);
  }

  async updateRetention(
    workspaceId: string,
    retentionDays: number,
  ): Promise<void> {
    await this.db
      .updateTable('workspaces')
      .set({ auditRetentionDays: retentionDays, updatedAt: new Date() })
      .where('id', '=', workspaceId)
      .execute();

    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    await this.db
      .deleteFrom('audit')
      .where('workspaceId', '=', workspaceId)
      .where('createdAt', '<', cutoff)
      .execute();
  }

  private async insert(
    payload: AuditLogPayload,
    context: AuditLogContext,
  ): Promise<void> {
    if (EXCLUDED_AUDIT_EVENTS.has(payload.event)) return;

    await this.db
      .insertInto('audit')
      .values(this.toAuditRow(payload, context))
      .execute();
  }

  private async insertMany(
    payloads: AuditLogPayload[],
    context: AuditLogContext,
  ): Promise<void> {
    const rows = payloads
      .filter((payload) => !EXCLUDED_AUDIT_EVENTS.has(payload.event))
      .map((payload) => this.toAuditRow(payload, context));

    if (rows.length === 0) return;

    await this.db.insertInto('audit').values(rows).execute();
  }

  private toAuditRow(payload: AuditLogPayload, context: AuditLogContext) {
    const metadata = {
      ...(payload.metadata ?? {}),
      ...(context.userAgent ? { userAgent: context.userAgent } : {}),
    };

    return {
      workspaceId: context.workspaceId,
      actorId: context.actorId ?? null,
      actorType: context.actorType ?? 'user',
      event: payload.event,
      resourceType: payload.resourceType,
      resourceId: payload.resourceId ?? null,
      spaceId: payload.spaceId ?? null,
      changes: payload.changes ?? null,
      metadata: Object.keys(metadata).length > 0 ? metadata : null,
      ipAddress: context.ipAddress ?? null,
    };
  }
}
