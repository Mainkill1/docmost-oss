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
import { BaseRowService } from './services/base-row.service';
import { BaseAccessService } from './services/base-access.service';
import {
  CreateRowDto,
  DeleteManyRowsDto,
  DeleteRowDto,
  ListRowsDto,
  ReorderRowDto,
  RowInfoDto,
  UpdateRowDto,
} from './dto/row.dto';

@UseGuards(JwtAuthGuard)
@Controller('bases/rows')
export class BaseRowController {
  constructor(
    private readonly rowService: BaseRowService,
    private readonly accessService: BaseAccessService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(
    @Body() dto: ListRowsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forView(
      dto.pageId,
      user,
      workspace,
    );
    return this.rowService.list(page, {
      filter: dto.filter,
      sorts: dto.sorts,
      cursor: dto.cursor,
      limit: dto.limit,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreateRowDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.rowService.create(page, user, {
      cells: dto.cells,
      afterRowId: dto.afterRowId,
      position: dto.position,
      requestId: dto.requestId,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('info')
  async info(
    @Body() dto: RowInfoDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forView(
      dto.pageId,
      user,
      workspace,
    );
    return this.rowService.info(page, dto.rowId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(
    @Body() dto: UpdateRowDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.rowService.update(page, user, {
      rowId: dto.rowId,
      cells: dto.cells,
      position: dto.position,
      requestId: dto.requestId,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  async delete(
    @Body() dto: DeleteRowDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    await this.rowService.delete(page, dto.rowId, dto.requestId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-many')
  async deleteMany(
    @Body() dto: DeleteManyRowsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.rowService.deleteMany(page, dto.rowIds, dto.requestId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('reorder')
  async reorder(
    @Body() dto: ReorderRowDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.rowService.reorder(
      page,
      user,
      dto.rowId,
      dto.position,
      dto.requestId,
    );
  }
}
