import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { BaseViewService } from './services/base-view.service';
import { BaseAccessService } from './services/base-access.service';
import {
  CreateViewDto,
  DeleteViewDto,
  ListViewsDto,
  UpdateViewDto,
} from './dto/view.dto';

@UseGuards(JwtAuthGuard)
@Controller('bases/views')
export class BaseViewController {
  constructor(
    private readonly viewService: BaseViewService,
    private readonly accessService: BaseAccessService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(
    @Body() dto: ListViewsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forView(
      dto.pageId,
      user,
      workspace,
    );
    return this.viewService.list(page);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreateViewDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.viewService.create(page, user, {
      name: dto.name,
      type: dto.type,
      config: dto.config,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(
    @Body() dto: UpdateViewDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.viewService.update(page, {
      viewId: dto.viewId,
      name: dto.name,
      type: dto.type,
      config: dto.config,
      position: dto.position,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  async delete(
    @Body() dto: DeleteViewDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    await this.viewService.delete(page, dto.viewId);
  }
}
