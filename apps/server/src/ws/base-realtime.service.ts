import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectKysely } from 'nestjs-kysely';
import { Server, Socket } from 'socket.io';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import { EventName } from '../common/events/event.contants';
import {
  BASE_INBOUND_EVENTS,
  getBaseRoomName,
  getSpaceRoomName,
} from './ws.utils';
import type {
  IBaseProperty,
  IBaseRow,
  IBaseView,
} from '../core/base/base.types';

/**
 * Outbound base realtime event names (socket.io channels). Kept in lockstep with
 * the client `BASE_WS_EVENTS` contract
 * (`apps/client/src/features/base/types/base.types.ts`). Each is emitted to a
 * single base room (`base-<pageId>`); only sockets that ran `base:subscribe` for
 * that base are members.
 */
const OUT = {
  propertyCreated: 'base:property:created',
  propertyUpdated: 'base:property:updated',
  propertyDeleted: 'base:property:deleted',
  propertyReordered: 'base:property:reordered',
  rowCreated: 'base:row:created',
  rowUpdated: 'base:row:updated',
  rowDeleted: 'base:row:deleted',
  rowReordered: 'base:row:reordered',
  rowsUpdated: 'base:rows:updated',
  rowsDeleted: 'base:rows:deleted',
  viewCreated: 'base:view:created',
  viewUpdated: 'base:view:updated',
  viewDeleted: 'base:view:deleted',
  schemaBumped: 'base:schema:bumped',
  formulaRecomputeStarted: 'base:formula:recompute:started',
  formulaRecomputeCompleted: 'base:formula:recompute:completed',
} as const;

/** Recompute event payload shape emitted by BaseRecomputeService via EventEmitter2. */
interface RecomputeEvent {
  pageId: string;
  workspaceId: string;
  propertyIds: string[];
  reason?: string;
  rowsUpdated?: number;
}

/**
 * Completion signal emitted by BaseConversionService (Work Unit H) via
 * EventEmitter2 once a property type-conversion has rewritten every cell and
 * committed the new type. Bridged to the base room as `base:schema:bumped`.
 */
interface SchemaBumpedEvent {
  pageId: string;
  workspaceId: string;
  propertyId?: string;
  schemaVersion: number;
}

/**
 * Bases realtime fan-out (Work Unit I).
 *
 * Replaces the old no-op `BaseRealtimeBridge`. Owns:
 *  - inbound `base:subscribe` / `base:unsubscribe` (routed by `WsGateway` via the
 *    shared `message` channel, using the same `isBaseEvent` / `handleInbound` /
 *    `handleDisconnect` API the gateway already called), authorising the socket
 *    against the base page's space membership + per-page restrictions before
 *    joining the base room;
 *  - outbound granular event emission (`emit*` methods the base services call on
 *    each mutation) to the base room, carrying the mutation's `requestId` so the
 *    originating client can suppress its own echo;
 *  - bridging the app-global EventEmitter2 formula-recompute events onto the base
 *    room as `base:formula:recompute:{started,completed}` (+ a `base:rows:updated`
 *    when a completed recompute actually rewrote cells).
 *
 * Emission is deliberately cheap: a room-scoped `server.to(room).emit(...)` with
 * no per-socket work and no DB access. All authorisation cost is paid once, on
 * subscribe. State is a single `Map<socketId, Set<pageId>>` of subscriptions
 * (strings only) so a disconnect can drop cleanly; socket.io auto-leaves rooms.
 */
@Injectable()
export class BaseRealtimeService {
  private readonly logger = new Logger(BaseRealtimeService.name);
  private server: Server | null = null;

  /** socketId -> set of base pageIds it is subscribed to. */
  private readonly subscriptions = new Map<string, Set<string>>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pagePermissionRepo: PagePermissionRepo,
  ) {}

  setServer(server: Server): void {
    this.server = server;
  }

  // ---------------------------------------------------------------------------
  // Inbound (delegated by WsGateway from the `message` channel)
  // ---------------------------------------------------------------------------

  isBaseEvent(data: any): boolean {
    return BASE_INBOUND_EVENTS.has(data?.operation) && !!data?.pageId;
  }

  async handleInbound(client: Socket, data: any): Promise<void> {
    const pageId: string = data.pageId;
    switch (data.operation) {
      case 'base:subscribe':
        await this.subscribe(client, pageId);
        break;
      case 'base:unsubscribe':
        this.unsubscribe(client, pageId);
        break;
      // presence events are accepted by BASE_INBOUND_EVENTS but not part of this
      // unit; ignore them rather than error so the socket stays healthy.
      default:
        break;
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    // socket.io auto-leaves every room on disconnect; just drop our bookkeeping.
    this.subscriptions.delete(client.id);
  }

  private async subscribe(client: Socket, pageId: string): Promise<void> {
    const userId = client.data.userId as string | undefined;
    const workspaceId = client.data.workspaceId as string | undefined;
    if (!userId || !workspaceId) return;

    const authorised = await this.canSubscribe(client, pageId, workspaceId);
    if (!authorised) return;

    client.join(getBaseRoomName(pageId));
    let set = this.subscriptions.get(client.id);
    if (!set) {
      set = new Set<string>();
      this.subscriptions.set(client.id, set);
    }
    set.add(pageId);
  }

  private unsubscribe(client: Socket, pageId: string): void {
    client.leave(getBaseRoomName(pageId));
    const set = this.subscriptions.get(client.id);
    if (set) {
      set.delete(pageId);
      if (set.size === 0) this.subscriptions.delete(client.id);
    }
  }

  /**
   * Authorise a subscribe: the target page must exist, be a live base in the
   * socket's workspace, the user must be a member of its space (proven by the
   * socket already being in that space room, the same trust model the tree WS
   * uses), and — for restricted pages — the user must hold page access.
   */
  private async canSubscribe(
    client: Socket,
    pageId: string,
    workspaceId: string,
  ): Promise<boolean> {
    const page = await this.db
      .selectFrom('pages')
      .select(['spaceId', 'isBase', 'workspaceId', 'deletedAt'])
      .where('id', '=', pageId)
      .executeTakeFirst();

    if (
      !page ||
      page.deletedAt ||
      !page.isBase ||
      page.workspaceId !== workspaceId
    ) {
      return false;
    }

    // Space membership: the gateway joins every socket to its user's space rooms
    // at connect, so room presence is proof of membership.
    if (!client.rooms.has(getSpaceRoomName(page.spaceId))) {
      return false;
    }

    // Per-page restriction check (no-ops to allowed when the page/ancestors are
    // unrestricted). Reuses the exact permission stack the REST layer trusts.
    const userId = client.data.userId as string;
    return this.pagePermissionRepo.canUserAccessPage(userId, pageId);
  }

  // ---------------------------------------------------------------------------
  // Outbound emission (called by the base services on each mutation)
  // ---------------------------------------------------------------------------

  /** Room-scoped fan-out. Cheap: one emit, no per-socket work, no DB. */
  private emit(
    pageId: string,
    event: string,
    payload: Record<string, unknown>,
  ): void {
    if (!this.server) return;
    this.server
      .to(getBaseRoomName(pageId))
      .emit(event, { pageId, ...payload });
  }

  // Properties
  emitPropertyCreated(
    pageId: string,
    property: IBaseProperty,
    requestId?: string,
  ): void {
    this.emit(pageId, OUT.propertyCreated, { property, requestId });
  }

  emitPropertyUpdated(
    pageId: string,
    property: IBaseProperty,
    requestId?: string,
  ): void {
    this.emit(pageId, OUT.propertyUpdated, { property, requestId });
  }

  emitPropertyDeleted(
    pageId: string,
    propertyId: string,
    requestId?: string,
  ): void {
    this.emit(pageId, OUT.propertyDeleted, { propertyId, requestId });
  }

  emitPropertyReordered(
    pageId: string,
    propertyId: string,
    position: string,
    requestId?: string,
  ): void {
    this.emit(pageId, OUT.propertyReordered, {
      propertyId,
      position,
      requestId,
    });
  }

  // Rows
  emitRowCreated(pageId: string, row: IBaseRow, requestId?: string): void {
    this.emit(pageId, OUT.rowCreated, { row, requestId });
  }

  emitRowUpdated(pageId: string, row: IBaseRow, requestId?: string): void {
    this.emit(pageId, OUT.rowUpdated, { row, requestId });
  }

  emitRowReordered(
    pageId: string,
    rowId: string,
    position: string,
    requestId?: string,
  ): void {
    this.emit(pageId, OUT.rowReordered, { rowId, position, requestId });
  }

  emitRowDeleted(pageId: string, rowId: string, requestId?: string): void {
    this.emit(pageId, OUT.rowDeleted, { rowId, requestId });
  }

  emitRowsDeleted(
    pageId: string,
    rowIds: string[],
    requestId?: string,
  ): void {
    this.emit(pageId, OUT.rowsDeleted, { rowIds, requestId });
  }

  // Views (no requestId in the view contract; reconcile idempotently)
  emitViewCreated(pageId: string, view: IBaseView): void {
    this.emit(pageId, OUT.viewCreated, { view });
  }

  emitViewUpdated(pageId: string, view: IBaseView): void {
    this.emit(pageId, OUT.viewUpdated, { view });
  }

  emitViewDeleted(pageId: string, viewId: string): void {
    this.emit(pageId, OUT.viewDeleted, { viewId });
  }

  // Schema
  emitSchemaBumped(pageId: string, schemaVersion: number): void {
    this.emit(pageId, OUT.schemaBumped, { schemaVersion });
  }

  // ---------------------------------------------------------------------------
  // Formula recompute bridge (app-global EventEmitter2 -> base room)
  // ---------------------------------------------------------------------------

  /**
   * A background job (Unit H type-conversion) committed a schema change out of
   * band. Announce the new version to the base room so clients drop any
   * "converting" state and refetch; since the conversion rewrote cell data the
   * granular row events never carried, also nudge a rows refetch.
   */
  @OnEvent(EventName.BASE_SCHEMA_BUMPED)
  onSchemaBumped(event: SchemaBumpedEvent): void {
    this.emit(event.pageId, OUT.schemaBumped, {
      schemaVersion: event.schemaVersion,
    });
    this.emit(event.pageId, OUT.rowsUpdated, { rowIds: [] as string[] });
  }

  @OnEvent(EventName.BASE_FORMULA_RECOMPUTE_STARTED)
  onRecomputeStarted(event: RecomputeEvent): void {
    this.emit(event.pageId, OUT.formulaRecomputeStarted, {
      propertyIds: event.propertyIds,
    });
  }

  @OnEvent(EventName.BASE_FORMULA_RECOMPUTE_COMPLETED)
  onRecomputeCompleted(event: RecomputeEvent): void {
    this.emit(event.pageId, OUT.formulaRecomputeCompleted, {
      propertyIds: event.propertyIds,
      rowsUpdated: event.rowsUpdated ?? 0,
    });
    // A recompute that actually rewrote formula cells changed row data the
    // granular row events never carried; nudge subscribers to refetch rows.
    if ((event.rowsUpdated ?? 0) > 0) {
      this.emit(event.pageId, OUT.rowsUpdated, {
        rowIds: [] as string[],
      });
    }
  }
}
