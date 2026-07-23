import { Global, Module } from '@nestjs/common';
import { AUDIT_SERVICE, LocalAuditService } from './audit.service';

@Global()
@Module({
  providers: [
    {
      provide: AUDIT_SERVICE,
      useClass: LocalAuditService,
    },
  ],
  exports: [AUDIT_SERVICE],
})
export class AuditModule {}
