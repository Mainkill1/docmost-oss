import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import {
  Page,
  PageVerification,
  User,
  Workspace,
} from '@docmost/db/types/entity.types';
import {
  CreateVerificationDto,
  UpdateVerificationDto,
  VerificationListDto,
} from '../dto/page-verification.dto';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import {
  CursorPaginationResult,
  executeWithCursorPagination,
} from '@docmost/db/pagination/cursor-pagination';

type Mode = 'period' | 'fixed' | 'indefinite';
type PeriodUnit = 'day' | 'week' | 'month' | 'year';

// Mirrors the client's PERIOD_LIMITS so the stored expiry lines up with the
// "next due" preview the user saw when configuring the schedule.
const PERIOD_LIMITS: Record<PeriodUnit, { max: number; daysPer: number }> = {
  day: { max: 3650, daysPer: 1 },
  week: { max: 520, daysPer: 7 },
  month: { max: 120, daysPer: 30 },
  year: { max: 20, daysPer: 365 },
};

/**
 * Server-side implementation of the page-verification mutations.
 *
 * State machines
 * --------------
 * expiring (recurring): verified <-> (expiring/expired, time-derived offline).
 *   create/verify stamp verifiedAt + recompute expiresAt (fixed dates never move).
 * qms (approval): draft -> in_approval -> approved -> obsolete.
 *   - submit-for-approval: draft|approved -> in_approval (re-submit allowed)
 *   - verify (== approve): in_approval -> approved
 *   - reject-approval: in_approval -> draft (records who/when/why)
 *   - mark-obsolete: approved -> obsolete (terminal; only removal restores)
 */
/** Slim user stub carried on each list row (name falls back to email). */
type ListVerifier = {
  id: string;
  name: string;
  avatarUrl: string | null;
};

@Injectable()
export class PageVerificationService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly spaceMemberRepo: SpaceMemberRepo,
  ) {}

  private async getVerification(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<PageVerification | undefined> {
    const db = trx ?? this.db;
    return db
      .selectFrom('pageVerifications')
      .selectAll()
      .where('pageId', '=', pageId)
      .executeTakeFirst();
  }

  private async getVerifierIds(
    verificationId: string,
    trx?: KyselyTransaction,
  ): Promise<string[]> {
    const db = trx ?? this.db;
    const rows = await db
      .selectFrom('pageVerifiers')
      .select('userId')
      .where('pageVerificationId', '=', verificationId)
      .execute();
    return rows.map((row) => row.userId);
  }

  /** Replace the full verifier set for a verification (used by setup + inline edit). */
  private async replaceVerifiers(
    verificationId: string,
    verifierIds: string[],
    addedById: string,
    trx: KyselyTransaction,
  ): Promise<void> {
    const unique = [...new Set(verifierIds)];
    if (unique.length < 1 || unique.length > 5) {
      throw new BadRequestException('A page needs between 1 and 5 verifiers');
    }
    await trx
      .deleteFrom('pageVerifiers')
      .where('pageVerificationId', '=', verificationId)
      .execute();
    await trx
      .insertInto('pageVerifiers')
      .values(
        unique.map((userId, index) => ({
          pageVerificationId: verificationId,
          userId,
          isPrimary: index === 0,
          addedById,
        })),
      )
      .execute();
  }

  /** Resolve the expiry timestamp for a recurring schedule (null = indefinite). */
  private computeExpiresAt(
    mode: Mode | undefined,
    periodAmount: number | undefined,
    periodUnit: PeriodUnit | undefined,
    fixedExpiresAt: string | undefined,
    base: Date,
  ): Date | null {
    if (mode === 'indefinite') return null;

    if (mode === 'fixed') {
      if (!fixedExpiresAt) {
        throw new BadRequestException('A fixed expiration date is required');
      }
      const date = new Date(fixedExpiresAt);
      if (Number.isNaN(date.getTime())) {
        throw new BadRequestException('Invalid fixed expiration date');
      }
      return date;
    }

    if (mode === 'period') {
      if (
        !periodUnit ||
        periodAmount == null ||
        !Number.isInteger(periodAmount)
      ) {
        throw new BadRequestException('A valid period is required');
      }
      const limit = PERIOD_LIMITS[periodUnit];
      if (periodAmount < 1 || periodAmount > limit.max) {
        throw new BadRequestException(
          `Maximum is ${limit.max} ${periodUnit} for this unit`,
        );
      }
      const next = new Date(base);
      next.setDate(next.getDate() + periodAmount * limit.daysPer);
      return next;
    }

    throw new BadRequestException('A valid expiration mode is required');
  }

  // -------------------------------------------------------------------------
  // Mutations
  // -------------------------------------------------------------------------

  /** create-verification: enable verification on a page that has none. */
  async create(page: Page, user: User, dto: CreateVerificationDto) {
    const existing = await this.getVerification(page.id);
    if (existing) {
      throw new BadRequestException('This page already has verification');
    }

    const now = new Date();
    const isRecurring = dto.type === 'expiring';

    // Recurring setup doubles as the first verification (the client only
    // submits once the "reviewed for accuracy" box is ticked). Approval setup
    // lands the document in Draft with nothing verified yet.
    const expiresAt = isRecurring
      ? this.computeExpiresAt(
          dto.mode,
          dto.periodAmount,
          dto.periodUnit,
          dto.fixedExpiresAt,
          now,
        )
      : null;

    await this.db.transaction().execute(async (trx) => {
      const inserted = await trx
        .insertInto('pageVerifications')
        .values({
          pageId: page.id,
          workspaceId: page.workspaceId,
          spaceId: page.spaceId,
          type: dto.type,
          status: isRecurring ? 'verified' : 'draft',
          mode: isRecurring ? (dto.mode ?? null) : null,
          periodAmount: isRecurring ? (dto.periodAmount ?? null) : null,
          periodUnit: isRecurring ? (dto.periodUnit ?? null) : null,
          verifiedAt: isRecurring ? now : null,
          verifiedById: isRecurring ? user.id : null,
          expiresAt,
          creatorId: user.id,
          updatedAt: now,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      await this.replaceVerifiers(
        inserted.id,
        dto.verifierIds,
        user.id,
        trx,
      );
    });
  }

  /** update-verification: replace verifiers and/or reschedule (recurring only). */
  async update(page: Page, dto: UpdateVerificationDto) {
    const verification = await this.getVerification(page.id);
    if (!verification) {
      throw new BadRequestException('This page has no verification');
    }
    if (verification.type === 'qms' && verification.status === 'obsolete') {
      throw new BadRequestException(
        'An obsolete document can no longer be edited',
      );
    }

    const scheduleTouched =
      dto.mode !== undefined ||
      dto.periodAmount !== undefined ||
      dto.periodUnit !== undefined ||
      dto.fixedExpiresAt !== undefined;

    await this.db.transaction().execute(async (trx) => {
      if (scheduleTouched && verification.type === 'expiring') {
        // "next due" is measured from the last verification, falling back to now.
        const base = verification.verifiedAt
          ? new Date(verification.verifiedAt)
          : new Date();
        const expiresAt = this.computeExpiresAt(
          dto.mode,
          dto.periodAmount,
          dto.periodUnit,
          dto.fixedExpiresAt,
          base,
        );
        await trx
          .updateTable('pageVerifications')
          .set({
            mode: dto.mode ?? null,
            periodAmount: dto.mode === 'period' ? (dto.periodAmount ?? null) : null,
            periodUnit: dto.mode === 'period' ? (dto.periodUnit ?? null) : null,
            expiresAt,
            updatedAt: new Date(),
          })
          .where('id', '=', verification.id)
          .execute();
      }

      if (dto.verifierIds) {
        await this.replaceVerifiers(
          verification.id,
          dto.verifierIds,
          verification.creatorId ?? verification.id,
          trx,
        );
      }
    });
  }

  /** delete-verification: turn verification off entirely (verifiers cascade). */
  async remove(page: Page) {
    await this.db
      .deleteFrom('pageVerifications')
      .where('pageId', '=', page.id)
      .execute();
  }

  /**
   * verify: recurring re-verification, or approval of an in-review document.
   * Requires the caller to be an assigned verifier (canVerify).
   */
  async verify(page: Page, user: User) {
    const verification = await this.getVerification(page.id);
    if (!verification) {
      throw new BadRequestException('This page has no verification');
    }

    const verifierIds = await this.getVerifierIds(verification.id);
    if (!verifierIds.includes(user.id)) {
      throw new ForbiddenException('Only assigned verifiers can verify');
    }

    const now = new Date();

    if (verification.type === 'qms') {
      if (verification.status !== 'in_approval') {
        throw new BadRequestException(
          'Only a document in approval can be approved',
        );
      }
      await this.db
        .updateTable('pageVerifications')
        .set({
          status: 'approved',
          verifiedAt: now,
          verifiedById: user.id,
          rejectedAt: null,
          rejectedById: null,
          rejectionComment: null,
          updatedAt: now,
        })
        .where('id', '=', verification.id)
        .execute();
      return;
    }

    // Recurring: re-stamp verification. A fixed deadline never moves.
    const mode = verification.mode as Mode | null;
    const expiresAt =
      mode === 'fixed'
        ? (verification.expiresAt ? new Date(verification.expiresAt) : null)
        : this.computeExpiresAt(
            mode ?? undefined,
            verification.periodAmount ?? undefined,
            (verification.periodUnit as PeriodUnit | null) ?? undefined,
            undefined,
            now,
          );

    await this.db
      .updateTable('pageVerifications')
      .set({
        status: 'verified',
        verifiedAt: now,
        verifiedById: user.id,
        expiresAt,
        updatedAt: now,
      })
      .where('id', '=', verification.id)
      .execute();
  }

  /** submit-for-approval: draft|approved -> in_approval (canSubmitForApproval). */
  async submitForApproval(page: Page, user: User) {
    const verification = await this.getVerification(page.id);
    if (!verification) {
      throw new BadRequestException('This page has no verification');
    }
    if (verification.type !== 'qms') {
      throw new BadRequestException(
        'Only approval-workflow pages can be submitted for approval',
      );
    }
    const status = verification.status ?? 'draft';
    if (status !== 'draft' && status !== 'approved') {
      throw new BadRequestException(
        'This document cannot be submitted in its current state',
      );
    }

    const now = new Date();
    await this.db
      .updateTable('pageVerifications')
      .set({
        status: 'in_approval',
        requestedAt: now,
        requestedById: user.id,
        rejectedAt: null,
        rejectedById: null,
        rejectionComment: null,
        updatedAt: now,
      })
      .where('id', '=', verification.id)
      .execute();
  }

  /** reject-approval: in_approval -> draft, recording the reviewer/comment (canVerify). */
  async rejectApproval(page: Page, user: User, comment?: string) {
    const verification = await this.getVerification(page.id);
    if (!verification) {
      throw new BadRequestException('This page has no verification');
    }
    if (verification.type !== 'qms' || verification.status !== 'in_approval') {
      throw new BadRequestException(
        'Only a document in approval can be rejected',
      );
    }

    const verifierIds = await this.getVerifierIds(verification.id);
    if (!verifierIds.includes(user.id)) {
      throw new ForbiddenException('Only assigned verifiers can reject');
    }

    const now = new Date();
    await this.db
      .updateTable('pageVerifications')
      .set({
        status: 'draft',
        rejectedAt: now,
        rejectedById: user.id,
        rejectionComment: comment?.trim() ? comment.trim() : null,
        requestedAt: null,
        requestedById: null,
        updatedAt: now,
      })
      .where('id', '=', verification.id)
      .execute();
  }

  /** mark-obsolete: approved -> obsolete (terminal) (canMarkObsolete). */
  async markObsolete(page: Page) {
    const verification = await this.getVerification(page.id);
    if (!verification) {
      throw new BadRequestException('This page has no verification');
    }
    if (verification.type !== 'qms' || verification.status !== 'approved') {
      throw new BadRequestException(
        'Only an approved document can be marked obsolete',
      );
    }

    const now = new Date();
    await this.db
      .updateTable('pageVerifications')
      .set({ status: 'obsolete', updatedAt: now })
      .where('id', '=', verification.id)
      .execute();
  }

  // -------------------------------------------------------------------------
  // List
  // -------------------------------------------------------------------------

  /**
   * verifications: cursor-paginated list of tracked pages in the caller's
   * workspace, restricted to spaces the caller can read. Powers the
   * "Verified pages" settings screen. Ordered newest-first (createdAt, id).
   */
  async list(user: User, workspace: Workspace, dto: VerificationListDto) {
    let query = this.db
      .selectFrom('pageVerifications')
      .innerJoin('pages', 'pages.id', 'pageVerifications.pageId')
      .innerJoin('spaces', 'spaces.id', 'pageVerifications.spaceId')
      .select([
        'pageVerifications.id as id',
        'pageVerifications.pageId as pageId',
        'pageVerifications.spaceId as spaceId',
        'pageVerifications.type as type',
        'pageVerifications.status as status',
        'pageVerifications.mode as mode',
        'pageVerifications.periodAmount as periodAmount',
        'pageVerifications.periodUnit as periodUnit',
        'pageVerifications.verifiedAt as verifiedAt',
        'pageVerifications.expiresAt as expiresAt',
        'pageVerifications.createdAt as createdAt',
        'pages.title as pageTitle',
        'pages.slugId as pageSlugId',
        'pages.icon as pageIcon',
        'spaces.name as spaceName',
        'spaces.slug as spaceSlug',
      ])
      .where('pageVerifications.workspaceId', '=', workspace.id)
      .where('pages.deletedAt', 'is', null)
      // read gate: only spaces the caller is a member of (direct or via group).
      .where(
        'pageVerifications.spaceId',
        'in',
        this.spaceMemberRepo.getUserSpaceIdsQuery(user.id),
      );

    if (dto.spaceIds?.length) {
      query = query.where('pageVerifications.spaceId', 'in', dto.spaceIds);
    }
    if (dto.type) {
      query = query.where('pageVerifications.type', '=', dto.type);
    }
    if (dto.query?.trim()) {
      query = query.where('pages.title', 'ilike', `%${dto.query.trim()}%`);
    }
    if (dto.verifierId) {
      const verifierId = dto.verifierId;
      query = query.where((eb) =>
        eb.exists(
          eb
            .selectFrom('pageVerifiers')
            .select(sql`1`.as('one'))
            .whereRef(
              'pageVerifiers.pageVerificationId',
              '=',
              'pageVerifications.id',
            )
            .where('pageVerifiers.userId', '=', verifierId),
        ),
      );
    }

    const result = await executeWithCursorPagination(query, {
      perPage: dto.limit,
      cursor: dto.cursor,
      beforeCursor: dto.beforeCursor,
      fields: [
        {
          expression: 'pageVerifications.createdAt',
          direction: 'desc',
          key: 'createdAt',
        },
        { expression: 'pageVerifications.id', direction: 'desc', key: 'id' },
      ],
      parseCursor: (cursor) => ({
        createdAt: new Date(cursor.createdAt),
        id: cursor.id,
      }),
    });

    const verifiersByVerification = await this.loadListVerifiers(
      result.items.map((item) => item.id),
    );

    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        verifiers: verifiersByVerification.get(item.id) ?? [],
      })),
    } as CursorPaginationResult<
      (typeof result.items)[number] & { verifiers: ListVerifier[] }
    >;
  }

  /** Batch-load verifier user refs for a set of verifications (primary first). */
  private async loadListVerifiers(
    verificationIds: string[],
  ): Promise<Map<string, ListVerifier[]>> {
    const map = new Map<string, ListVerifier[]>();
    if (verificationIds.length === 0) return map;

    const rows = await this.db
      .selectFrom('pageVerifiers')
      .innerJoin('users', 'users.id', 'pageVerifiers.userId')
      .select([
        'pageVerifiers.pageVerificationId as pageVerificationId',
        'users.id as id',
        'users.name as name',
        'users.email as email',
        'users.avatarUrl as avatarUrl',
      ])
      .where('pageVerifiers.pageVerificationId', 'in', verificationIds)
      .orderBy('pageVerifiers.isPrimary', 'desc')
      .orderBy('pageVerifiers.createdAt', 'asc')
      .execute();

    for (const row of rows) {
      const list = map.get(row.pageVerificationId) ?? [];
      list.push({
        id: row.id,
        name: row.name ?? row.email,
        avatarUrl: row.avatarUrl,
      });
      map.set(row.pageVerificationId, list);
    }
    return map;
  }
}
