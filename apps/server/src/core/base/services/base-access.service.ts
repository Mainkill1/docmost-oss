import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sql } from 'kysely';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx } from '@docmost/db/utils';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../page/page-access/page-access.service';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { IBasePermissions } from '../base.types';

export interface LoadedBase {
  page: Page;
  permissions: IBasePermissions;
}

/**
 * Loads a base's underlying page and enforces the caller's ability on it,
 * reusing the exact page/space permission stack used by page endpoints
 * (space CASL ability + page-level restrictions via PageAccessService).
 * Every base endpoint gates through here.
 */
@Injectable()
export class BaseAccessService {
  constructor(
    private readonly pageRepo: PageRepo,
    private readonly pageAccessService: PageAccessService,
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  private async loadPage(
    pageId: string,
    workspace: Workspace,
    requireBase: boolean,
  ): Promise<Page> {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.workspaceId !== workspace.id || page.deletedAt) {
      throw new NotFoundException('Base not found');
    }
    if (requireBase && !page.isBase) {
      throw new BadRequestException('Page is not a base');
    }
    return page;
  }

  /** View access (readers included). Returns page + effective permissions. */
  async forView(
    pageId: string,
    user: User,
    workspace: Workspace,
  ): Promise<LoadedBase> {
    const page = await this.loadPage(pageId, workspace, true);
    const { canEdit, hasRestriction } =
      await this.pageAccessService.validateCanViewWithPermissions(page, user);
    return { page, permissions: { canEdit, hasRestriction } };
  }

  /** Edit access. Throws ForbiddenException when the caller cannot edit. */
  async forEdit(
    pageId: string,
    user: User,
    workspace: Workspace,
  ): Promise<LoadedBase> {
    const page = await this.loadPage(pageId, workspace, true);
    const { hasRestriction } = await this.pageAccessService.validateCanEdit(
      page,
      user,
    );
    return { page, permissions: { canEdit: true, hasRestriction } };
  }

  /**
   * Bump `pages.base_schema_version` on structural (schema) changes and return
   * the new value (so the caller can announce it on the base realtime room).
   */
  async bumpSchemaVersion(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<number> {
    const row = await dbOrTx(this.db, trx)
      .updateTable('pages')
      .set({ baseSchemaVersion: sql`base_schema_version + 1` } as any)
      .where('id', '=', pageId)
      .returning('baseSchemaVersion')
      .executeTakeFirst();
    return row?.baseSchemaVersion ?? 0;
  }
}
