import { Injectable } from '@nestjs/common';
import { MailMessage } from './interfaces/mail.message';

@Injectable()
export class DisabledMailService {
  async sendEmail(_message: MailMessage): Promise<void> {
    return;
  }

  async sendToQueue(_message: MailMessage): Promise<void> {
    return;
  }
}
