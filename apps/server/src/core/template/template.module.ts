import { Module } from '@nestjs/common';
import { PageModule } from '../page/page.module';
import { TemplateController } from './template.controller';

@Module({
  imports: [PageModule],
  controllers: [TemplateController],
})
export class TemplateModule {}
