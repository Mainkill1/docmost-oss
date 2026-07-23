import { Module } from '@nestjs/common';
import { PageModule } from '../page/page.module';
import { SpaceModule } from '../space/space.module';
import { SearchModule } from '../search/search.module';
import { AttachmentModule } from '../attachment/attachment.module';
import { StorageModule } from '../../integrations/storage/storage.module';
import { WikiApiController } from './wiki-api.controller';
import { ApiScopeGuard } from './api-scope.guard';
import { WikiApiService } from './wiki-api.service';
import { PlaneModule } from '../plane/plane.module';

@Module({
  imports: [
    PageModule,
    SpaceModule,
    SearchModule,
    AttachmentModule,
    StorageModule,
    PlaneModule,
  ],
  controllers: [WikiApiController],
  providers: [ApiScopeGuard, WikiApiService],
})
export class ApiV1Module {}
