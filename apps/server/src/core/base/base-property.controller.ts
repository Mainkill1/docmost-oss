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
import { BasePropertyService } from './services/base-property.service';
import { BaseAccessService } from './services/base-access.service';
import {
  CreatePropertyDto,
  DeletePropertyDto,
  ReorderPropertyDto,
  UpdatePropertyDto,
} from './dto/property.dto';

@UseGuards(JwtAuthGuard)
@Controller('bases/properties')
export class BasePropertyController {
  constructor(
    private readonly propertyService: BasePropertyService,
    private readonly accessService: BaseAccessService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(
    @Body() dto: CreatePropertyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.propertyService.create(page, {
      name: dto.name,
      type: dto.type,
      typeOptions: dto.typeOptions,
      requestId: dto.requestId,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(
    @Body() dto: UpdatePropertyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.propertyService.update(page, {
      propertyId: dto.propertyId,
      name: dto.name,
      type: dto.type,
      typeOptions: dto.typeOptions,
      requestId: dto.requestId,
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  async delete(
    @Body() dto: DeletePropertyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    await this.propertyService.delete(page, dto.propertyId, dto.requestId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('reorder')
  async reorder(
    @Body() dto: ReorderPropertyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { page } = await this.accessService.forEdit(
      dto.pageId,
      user,
      workspace,
    );
    return this.propertyService.reorder(
      page,
      dto.propertyId,
      dto.position,
      dto.requestId,
    );
  }
}
