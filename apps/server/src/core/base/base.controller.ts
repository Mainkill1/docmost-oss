import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { BaseService } from './services/base.service';
import { BaseAccessService } from './services/base-access.service';
import {
  BasePageIdDto,
  ConvertBaseDto,
  CreateBaseDto,
  ListBasesDto,
  UpdateBaseDto,
} from './dto/base.dto';

@UseGuards(JwtAuthGuard)
@Controller('bases')
export class BaseController {
  constructor(
    private readonly baseService: BaseService,
    private readonly accessService: BaseAccessService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(
    @Body() dto: ListBasesDto,
    @AuthUser() user: User,
  ) {
    return this.baseService.listBases(user, dto.spaceId, {
      cursor: dto.cursor,
      limit: dto.limit,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreateBaseDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.baseService.create(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('info')
  async info(
    @Body() dto: BasePageIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page, permissions } = await this.accessService.forView(
      dto.pageId,
      user,
      workspace,
    );
    return this.baseService.info(page, permissions);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(
    @Body() dto: UpdateBaseDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page, permissions } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.baseService.update(page, permissions, {
      name: dto.name,
      icon: dto.icon,
      description: dto.description,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  async delete(
    @Body() dto: BasePageIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    await this.baseService.delete(page, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('convert')
  async convert(
    @Body() dto: ConvertBaseDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.baseService.convert(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('export-csv')
  async exportCsv(
    @Body() dto: BasePageIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Res() res: Response,
  ) {
    const { page } = await this.accessService.forView(
      dto.pageId,
      user,
      workspace,
    );
    const { filename, csv } = await this.baseService.exportCsv(page);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(csv);
  }
}
