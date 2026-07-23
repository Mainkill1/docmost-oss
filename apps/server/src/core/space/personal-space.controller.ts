import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SpaceService } from './services/space.service';
import { SpaceRepo } from '@docmost/db/repos/space/space.repo';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User, Workspace, Space } from '@docmost/db/types/entity.types';
import { CreatePersonalSpaceDto } from './dto/create-personal-space.dto';
import { CreateSpaceDto } from './dto/create-space.dto';
import { generateSlugId } from '../../common/helpers';

@UseGuards(JwtAuthGuard)
@Controller('personal-space')
export class PersonalSpaceController {
  constructor(
    private readonly spaceService: SpaceService,
    private readonly spaceRepo: SpaceRepo,
  ) {}

  /**
   * Returns the caller's personal space (isPersonal=true, owned by them),
   * or null when they do not own one. The owner is resolved from the
   * authenticated request, so the body is intentionally empty.
   */
  @HttpCode(HttpStatus.OK)
  @Post('info')
  async getOwnPersonalSpace(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<Space | null> {
    const space = await this.spaceRepo.findPersonalSpace(user.id, workspace.id);
    return space ?? null;
  }

  /**
   * Provisions the caller's personal space via the standard space-create
   * path with isPersonal=true, which also makes the caller its admin.
   * Enforces one (non-deleted) personal space per user per workspace.
   */
  @HttpCode(HttpStatus.OK)
  @Post('create')
  async createPersonalSpace(
    @Body() dto: CreatePersonalSpaceDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ): Promise<Space> {
    const existing = await this.spaceRepo.findPersonalSpace(
      user.id,
      workspace.id,
    );
    if (existing) {
      throw new BadRequestException('You already have a personal space');
    }

    const name =
      dto.name?.trim() ||
      (user.name ? `${user.name}'s Space` : 'Personal Space');

    const createSpaceDto: CreateSpaceDto = {
      name,
      description: '',
      slug: `personal-${generateSlugId()}`,
    };

    return this.spaceService.createSpace(
      user,
      workspace.id,
      createSpaceDto,
      undefined,
      { isPersonal: true },
    );
  }
}
