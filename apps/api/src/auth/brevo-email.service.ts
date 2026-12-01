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
    if (!this.available()) this.unavailable();
    const link = new URL('/verify-email/', process.env.WEB_URL);
    link.hash = `token=${token}`;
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
          subject: 'Verify your Caffeinawa email',
          textContent: `Confirm this email address for your Caffeinawa account:\n\n${link.href}\n\nThis link expires in 30 minutes and works once. Use the newest link if you requested another. If you did not request this, ignore this message.`,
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
        event: 'verification_email_delivery_failed',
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
