import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { executeTx } from '@docmost/db/utils';
import { Page, User } from '@docmost/db/types/entity.types';
import {
  PagePermissionMember,
  PagePermissionRepo,
} from '@docmost/db/repos/page/page-permission.repo';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';
import {
  CursorPaginationResult,
  emptyCursorPaginationResult,
} from '@docmost/db/pagination/cursor-pagination';
import SpaceAbilityFactory from '../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../casl/interfaces/space-ability.type';
import {
  AddPagePermissionDto,
  PageAccessRole,
  RemovePagePermissionDto,
  UpdatePagePermissionDto,
} from './dto/page-permission.dto';

/** Value stored in page_access.access_level for a locked page. */
const RESTRICTED_ACCESS_LEVEL = 'restricted';

/** The viewer's derived capabilities on a page. */
export interface PageUserAccess {
  canView: boolean;
  canEdit: boolean;
  canManage: boolean;
}

interface ResolvedAccess extends PageUserAccess {
  hasDirectRestriction: boolean;
  hasInheritedRestriction: boolean;
  hasAnyRestriction: boolean;
}

/** Response shape consumed by the client as IPageRestrictionInfo. */
export interface PageRestrictionInfo {
  hasDirectRestriction: boolean;
  restrictionId: string | null;
  hasInheritedRestriction: boolean;
  inheritedFrom: { id: string; slugId: string; title: string | null } | null;
  generalAccess: 'open' | 'restricted';
  userAccess: PageUserAccess;
}

@Injectable()
export class PagePermissionService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly spaceAbility: SpaceAbilityFactory,
  ) {}

  /**
   * Resolve what the current user may do on a page.
   *
   * - View/edit follow the same rules as the existing PageAccessService:
   *   when a restriction applies anywhere in the ancestor chain, the page
   *   permission list decides; otherwise the space CASL ability decides.
   * - Manage (mutating the access list) is granted to page writers and to
   *   space managers/admins (anyone with the space "manage page" ability —
   *   i.e. space writers and admins).
   */
  async resolveAccess(page: Page, user: User): Promise<ResolvedAccess> {
    const ability = await this.spaceAbility.createForUser(user, page.spaceId);

    // Must be at least a space member with read on pages.
    if (ability.cannot(SpaceCaslAction.Read, SpaceCaslSubject.Page)) {
      throw new ForbiddenException();
    }

    const level = await this.pagePermissionRepo.getUserPageAccessLevel(
      user.id,
      page.id,
    );

    const spaceCanManage = ability.can(
      SpaceCaslAction.Manage,
      SpaceCaslSubject.Page,
    );
    const spaceCanEdit = ability.can(SpaceCaslAction.Edit, SpaceCaslSubject.Page);

    if (level.hasAnyRestriction) {
      return {
        hasDirectRestriction: level.hasDirectRestriction,
        hasInheritedRestriction: level.hasInheritedRestriction,
        hasAnyRestriction: true,
        canView: level.canAccess,
        canEdit: level.canEdit,
        // page writer (writer on nearest restricted ancestor) OR space manager
        canManage: level.canEdit || spaceCanManage,
      };
    }

    return {
      hasDirectRestriction: false,
      hasInheritedRestriction: false,
      hasAnyRestriction: false,
      canView: true,
      canEdit: spaceCanEdit,
      canManage: spaceCanManage,
    };
  }

  /** Guard: only members who can manage the page may mutate it. */
  private async requireManage(page: Page, user: User): Promise<ResolvedAccess> {
    const access = await this.resolveAccess(page, user);
    if (!access.canManage) {
      throw new ForbiddenException(
        'You do not have permission to manage this page',
      );
    }
    return access;
  }

  /** Guard: reads require the ability to view the page (managers included). */
  private async requireRead(page: Page, user: User): Promise<ResolvedAccess> {
    const access = await this.resolveAccess(page, user);
    if (!access.canView && !access.canManage) {
      throw new ForbiddenException();
    }
    return access;
  }

  async getPermissionInfo(
    page: Page,
    user: User,
  ): Promise<PageRestrictionInfo> {
    const access = await this.requireRead(page, user);

    const pageAccess = await this.pagePermissionRepo.findPageAccessByPageId(
      page.id,
    );

    const inheritedFrom = access.hasInheritedRestriction
      ? ((await this.pagePermissionRepo.findNearestRestrictedAncestorPage(
          page.id,
        )) ?? null)
      : null;

    return {
      hasDirectRestriction: access.hasDirectRestriction,
      restrictionId: pageAccess?.id ?? null,
      hasInheritedRestriction: access.hasInheritedRestriction,
      inheritedFrom,
      generalAccess: access.hasDirectRestriction ? 'restricted' : 'open',
      userAccess: {
        canView: access.canView,
        canEdit: access.canEdit,
        canManage: access.canManage,
      },
    };
  }

  async getMembers(
    page: Page,
    user: User,
    pagination: PaginationOptions,
  ): Promise<CursorPaginationResult<PagePermissionMember>> {
    await this.requireRead(page, user);

    const pageAccess = await this.pagePermissionRepo.findPageAccessByPageId(
      page.id,
    );
    if (!pageAccess) {
      return emptyCursorPaginationResult<PagePermissionMember>(
        pagination.limit,
      );
    }

    return this.pagePermissionRepo.getPagePermissionsPaginated(
      pageAccess.id,
      pagination,
    );
  }

  /**
   * Create a direct restriction on a page. The acting manager is granted a
   * writer permission so the page is never left restricted with no editor and
   * so the person locking it keeps access. Idempotent when already restricted.
   */
  async restrict(page: Page, user: User): Promise<void> {
    await this.requireManage(page, user);

    const existing = await this.pagePermissionRepo.findPageAccessByPageId(
      page.id,
    );
    if (existing) {
      return;
    }

    await executeTx(this.db, async (trx) => {
      const pageAccess = await this.pagePermissionRepo.insertPageAccess(
        {
          pageId: page.id,
          workspaceId: page.workspaceId,
          spaceId: page.spaceId,
          accessLevel: RESTRICTED_ACCESS_LEVEL,
          creatorId: user.id,
        },
        trx,
      );

      await this.pagePermissionRepo.insertPagePermissions(
        [
          {
            pageAccessId: pageAccess.id,
            userId: user.id,
            role: 'writer',
            addedById: user.id,
          },
        ],
        trx,
      );
    });
  }

  /** Remove the direct restriction, cascading its permission rows away. */
  async removeRestriction(page: Page, user: User): Promise<void> {
    await this.requireManage(page, user);
    await this.pagePermissionRepo.deletePageAccess(page.id);
  }

  /** Grant a role to a batch of users/groups. Re-granting updates the role. */
  async addPermission(
    page: Page,
    user: User,
    dto: AddPagePermissionDto,
  ): Promise<void> {
    await this.requireManage(page, user);

    const userIds = dto.userIds ?? [];
    const groupIds = dto.groupIds ?? [];
    if (userIds.length === 0 && groupIds.length === 0) {
      throw new BadRequestException('No members supplied');
    }

    const pageAccess = await this.pagePermissionRepo.findPageAccessByPageId(
      page.id,
    );
    if (!pageAccess) {
      throw new BadRequestException('Page is not restricted');
    }

    await executeTx(this.db, async (trx) => {
      // Upsert semantics: clear any existing grants for these ids, then insert
      // with the requested role (unique constraints forbid duplicates).
      await this.pagePermissionRepo.deletePagePermissionsByUserIds(
        pageAccess.id,
        userIds,
        trx,
      );
      await this.pagePermissionRepo.deletePagePermissionsByGroupIds(
        pageAccess.id,
        groupIds,
        trx,
      );

      const rows = [
        ...userIds.map((userId) => ({
          pageAccessId: pageAccess.id,
          userId,
          role: dto.role,
          addedById: user.id,
        })),
        ...groupIds.map((groupId) => ({
          pageAccessId: pageAccess.id,
          groupId,
          role: dto.role,
          addedById: user.id,
        })),
      ];

      await this.pagePermissionRepo.insertPagePermissions(rows, trx);

      // Re-granting the sole writer as a reader must not orphan the page.
      if (dto.role === 'reader') {
        const writerCount =
          await this.pagePermissionRepo.countWritersByPageAccessId(
            pageAccess.id,
            { trx },
          );
        if (writerCount === 0) {
          throw new BadRequestException(
            'A restricted page must keep at least one editor',
          );
        }
      }
    });
  }

  /** Revoke access from a batch of users/groups; keeps at least one writer. */
  async removePermission(
    page: Page,
    user: User,
    dto: RemovePagePermissionDto,
  ): Promise<void> {
    await this.requireManage(page, user);

    const userIds = dto.userIds ?? [];
    const groupIds = dto.groupIds ?? [];
    if (userIds.length === 0 && groupIds.length === 0) {
      throw new BadRequestException('No members supplied');
    }

    const pageAccess = await this.pagePermissionRepo.findPageAccessByPageId(
      page.id,
    );
    if (!pageAccess) {
      return;
    }

    await executeTx(this.db, async (trx) => {
      await this.pagePermissionRepo.deletePagePermissionsByUserIds(
        pageAccess.id,
        userIds,
        trx,
      );
      await this.pagePermissionRepo.deletePagePermissionsByGroupIds(
        pageAccess.id,
        groupIds,
        trx,
      );

      const writerCount =
        await this.pagePermissionRepo.countWritersByPageAccessId(
          pageAccess.id,
          { trx },
        );
      if (writerCount === 0) {
        throw new BadRequestException(
          'A restricted page must keep at least one editor',
        );
      }
    });
  }

  /** Change exactly one grantee's role; keeps at least one writer. */
  async updatePermission(
    page: Page,
    user: User,
    dto: UpdatePagePermissionDto,
  ): Promise<void> {
    await this.requireManage(page, user);

    if ((!dto.userId && !dto.groupId) || (dto.userId && dto.groupId)) {
      throw new BadRequestException(
        'Specify exactly one of userId or groupId',
      );
    }

    const pageAccess = await this.pagePermissionRepo.findPageAccessByPageId(
      page.id,
    );
    if (!pageAccess) {
      throw new BadRequestException('Page is not restricted');
    }

    await executeTx(this.db, async (trx) => {
      await this.pagePermissionRepo.updatePagePermissionRole(
        pageAccess.id,
        dto.role,
        { userId: dto.userId, groupId: dto.groupId },
        trx,
      );

      if ((dto.role as PageAccessRole) === 'reader') {
        const writerCount =
          await this.pagePermissionRepo.countWritersByPageAccessId(
            pageAccess.id,
            { trx },
          );
        if (writerCount === 0) {
          throw new BadRequestException(
            'A restricted page must keep at least one editor',
          );
        }
      }
    });
  }
}
