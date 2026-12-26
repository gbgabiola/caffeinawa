import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

@Injectable()
export class BrevoEmailService {
  private readonly logger = new Logger(BrevoEmailService.name);
  available() {
    return Boolean(
      process.env.BREVO_API_KEY?.trim() &&
      process.env.EMAIL_FROM_ADDRESS?.trim() &&
      process.env.EMAIL_FROM_NAME?.trim(),
    );
  }

  async sendVerification(email: string, token: string) {
    return this.send('verification_email', email, {
      subject: 'Verify your Caffeinawa email',
      text: `Confirm this email address for your Caffeinawa account:\n\n${this.link('/verify-email/', token)}\n\nThis link expires in 30 minutes and works once. Use the newest link if you requested another. If you did not request this, ignore this message.`,
    });
  }

  async sendPasswordReset(email: string, token: string) {
    return this.send('password_reset_email', email, {
      subject: 'Reset your Caffeinawa password',
      text: `Choose a new password for your Caffeinawa account:\n\n${this.link('/reset-password/', token)}\n\nThis link expires in 30 minutes and works once. Use the newest link if you requested another. If you did not request this, ignore this message and your password stays the same.`,
    });
  }

  async sendPasswordChanged(email: string) {
    return this.send('password_changed_email', email, {
      subject: 'Your Caffeinawa password was changed',
      text: `The password for your Caffeinawa account was just changed.\n\nIf this was not you, reset your password now:\n\n${new URL('/forgot-password/', process.env.WEB_URL).href}`,
    });
  }

  async sendStoreAlert(
    email: string,
    message: { subject: string; text: string },
  ) {
    return this.send('store_alert_email', email, message);
  }

  // The fragment keeps the token out of server logs and referrers.
  private link(path: string, token: string) {
    const link = new URL(path, process.env.WEB_URL);
    link.hash = `token=${token}`;
    return link.href;
  }

  private async send(
    name: string,
    email: string,
    message: { subject: string; text: string },
  ) {
    if (!this.available()) this.unavailable();
    let status: number | undefined;
    let stage = 'request';
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY!,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            name: process.env.EMAIL_FROM_NAME,
            email: process.env.EMAIL_FROM_ADDRESS,
          },
          to: [{ email }],
          subject: message.subject,
          textContent: message.text,
          replyTo: {
            email: process.env.EMAIL_FROM_ADDRESS,
            name: process.env.EMAIL_FROM_NAME,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });
      status = response.status;
      stage = 'response_status';
      if (response.status !== 201) this.unavailable();
      stage = 'response_body';
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== 'object' ||
        !('messageId' in result) ||
        typeof result.messageId !== 'string' ||
        !result.messageId.trim()
      )
        this.unavailable();
    } catch {
      this.logger.warn({
        event: `${name}_delivery_failed`,
        stage,
        status,
      });
      this.unavailable();
    }
  }

  private unavailable(): never {
    throw new ServiceUnavailableException({
      code: 'EMAIL_DELIVERY_UNAVAILABLE',
      message:
        'Unable to confirm email delivery. Check your inbox before requesting another link.',
    });
  }
}
