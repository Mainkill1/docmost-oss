import { Module } from '@nestjs/common';
import { PdfExportController } from './pdf-export.controller';
import { PdfExportService } from './pdf-export.service';
import { StorageModule } from '../../integrations/storage/storage.module';
import { TokenModule } from '../auth/token.module';

/**
 * Server-side PDF export.
 *
 * Reuses the shared file-task lifecycle (statuses, `/file-tasks/info` polling,
 * `{workspaceId}/exports` storage keys) and the FILE_TASK_QUEUE — the same
 * queue the FileTaskProcessor drains — rather than standing up a parallel
 * system. Renders each page to a real PDF via Gotenberg's Chromium module.
 *
 * The FILE_TASK_QUEUE is injected from the global QueueModule (which registers
 * and exports it), so it is not re-registered here. PageRepo, UserRepo,
 * PageAccessService, EnvironmentService, DomainService and AUDIT_SERVICE all
 * come from their global modules; only StorageModule and TokenModule need an
 * explicit import.
 */
@Module({
  imports: [StorageModule, TokenModule],
  controllers: [PdfExportController],
  providers: [PdfExportService],
  exports: [PdfExportService],
})
export class PdfExportModule {}
