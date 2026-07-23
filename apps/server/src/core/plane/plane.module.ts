import { Module } from '@nestjs/common';
import { PlaneController } from './plane.controller';
import { PlaneService } from './plane.service';
import { AuthModule } from '../auth/auth.module';
import { PageModule } from '../page/page.module';
import { SpaceModule } from '../space/space.module';
import { AttachmentModule } from '../attachment/attachment.module';
import { StorageModule } from '../../integrations/storage/storage.module';
import { AuditModule } from '../../integrations/audit/audit.module';
import { SearchModule } from '../search/search.module';

@Module({
  imports: [AuthModule, SpaceModule, PageModule, AttachmentModule, StorageModule, AuditModule, SearchModule],
  controllers: [PlaneController],
  providers: [PlaneService],
  exports: [PlaneService],
})
export class PlaneModule {}
