import { Module } from '@nestjs/common';
import { PagePermissionController } from './page-permission.controller';
import { PagePermissionService } from './page-permission.service';

/**
 * HTTP layer for the page-permission feature. The Kysely data-access layer
 * (PagePermissionRepo, PageRepo) is provided by the global DatabaseModule and
 * the SpaceAbilityFactory by the global CaslModule, so no imports are needed.
 */
@Module({
  controllers: [PagePermissionController],
  providers: [PagePermissionService],
  exports: [PagePermissionService],
})
export class PagePermissionModule {}
