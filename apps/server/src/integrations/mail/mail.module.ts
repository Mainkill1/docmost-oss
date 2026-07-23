import { DynamicModule, Global, Module } from '@nestjs/common';
import {
  mailDriverConfigProvider,
  mailDriverProvider,
} from './providers/mail.provider';
import { MailModuleOptions } from './interfaces';
import { MailService } from './mail.service';
import { EmailProcessor } from './processors/email.processor';
import { DisabledMailService } from './disabled-mail.service';
import { isPlaneManagedAuthEnforced } from '../environment/plane-auth-mode';

@Global()
@Module({})
export class MailModule {
  static forRootAsync(options: MailModuleOptions): DynamicModule {
    if (isPlaneManagedAuthEnforced()) {
      return {
        module: MailModule,
        imports: options.imports || [],
        providers: [
          DisabledMailService,
          { provide: MailService, useExisting: DisabledMailService },
        ],
        exports: [MailService],
      };
    }

    return {
      module: MailModule,
      imports: options.imports || [],
      providers: [
        mailDriverConfigProvider,
        mailDriverProvider,
        MailService,
        EmailProcessor,
      ],
      exports: [MailService],
    };
  }
}
