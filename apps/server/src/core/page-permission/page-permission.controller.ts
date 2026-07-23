import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';
import { PagePermissionService } from './page-permission.service';
import {
  AddPagePermissionDto,
  PagePermissionMembersDto,
  PagePermissionPageIdDto,
  RemovePagePermissionDto,
  UpdatePagePermissionDto,
} from './dto/page-permission.dto';

@UseGuards(JwtAuthGuard)
@Controller('pages')
export class PagePermissionController {
  constructor(
    private readonly pagePermissionService: PagePermissionService,
    private readonly pageRepo: PageRepo,
  ) {}

  private async getPageOrThrow(
    pageId: string,
    workspace: Workspace,
  ): Promise<Page> {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.workspaceId !== workspace.id || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  @HttpCode(HttpStatus.OK)
  @Post('restrict')
  async restrict(
    @Body() dto: PagePermissionPageIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<void> {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    await this.pagePermissionService.restrict(page, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('remove-restriction')
  async removeRestriction(
    @Body() dto: PagePermissionPageIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<void> {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    await this.pagePermissionService.removeRestriction(page, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('add-permission')
  async addPermission(
    @Body() dto: AddPagePermissionDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<void> {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    await this.pagePermissionService.addPermission(page, user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('remove-permission')
  async removePermission(
    @Body() dto: RemovePagePermissionDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<void> {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    await this.pagePermissionService.removePermission(page, user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update-permission')
  async updatePermission(
    @Body() dto: UpdatePagePermissionDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<void> {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    await this.pagePermissionService.updatePermission(page, user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('permissions')
  async getPermissions(
    @Body() dto: PagePermissionMembersDto,
    @Body() pagination: PaginationOptions,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    return this.pagePermissionService.getMembers(page, user, pagination);
  }

  @HttpCode(HttpStatus.OK)
  @Post('permission-info')
  async getPermissionInfo(
    @Body() dto: PagePermissionPageIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const page = await this.getPageOrThrow(dto.pageId, workspace);
    return this.pagePermissionService.getPermissionInfo(page, user);
  }
}
