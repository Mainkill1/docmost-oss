import { Module } from '@nestjs/common';
import { PageModule } from '../page/page.module';
import { BaseController } from './base.controller';
import { BasePropertyController } from './base-property.controller';
import { BaseRowController } from './base-row.controller';
import { BaseViewController } from './base-view.controller';
import { BaseService } from './services/base.service';
import { BasePropertyService } from './services/base-property.service';
import { BaseRowService } from './services/base-row.service';
import { BaseViewService } from './services/base-view.service';
import { BaseAccessService } from './services/base-access.service';
import { BaseHooksService } from './services/base-hooks.service';
import { BasePropertyRepo } from './repos/base-property.repo';
import { BaseRowRepo } from './repos/base-row.repo';
import { BaseViewRepo } from './repos/base-view.repo';
import { ReferencesResolver } from './references/references.resolver';
import { BaseRecomputeService } from './recompute/base-recompute.service';
import { BaseRecomputeProcessor } from './recompute/base-recompute.processor';
import { BaseConversionService } from './conversion/base-conversion.service';

/**
 * Bases server module (Work Unit A). Owns the `/bases/*` HTTP surface, the
 * JSONB filter/sort engine with keyset pagination, fractional-index ordering,
 * CASL/page-restriction permissions, and the references resolver.
 *
 * Dependencies come from global modules (DatabaseModule repos, CaslModule
 * ability factories, PageAccessModule) except PageService, imported here.
 */
@Module({
  imports: [PageModule],
  controllers: [
    BaseController,
    BasePropertyController,
    BaseRowController,
    BaseViewController,
  ],
  providers: [
    BaseService,
    BasePropertyService,
    BaseRowService,
    BaseViewService,
    BaseAccessService,
    BaseHooksService,
    BasePropertyRepo,
    BaseRowRepo,
    BaseViewRepo,
    ReferencesResolver,
    BaseRecomputeService,
    BaseRecomputeProcessor,
    BaseConversionService,
  ],
  exports: [BaseService, BaseAccessService],
})
export class BaseModule {}
