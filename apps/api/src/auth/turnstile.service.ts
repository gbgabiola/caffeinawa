import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

@Injectable()
export class TurnstileService {
  configuration() {
    const enabled = process.env.TURNSTILE_ENABLED === 'true';
    return {
      enabled,
      siteKey: enabled ? process.env.TURNSTILE_SITE_KEY : null,
    };
  }

  async verify(
    token: string | undefined,
    action: 'login' | 'register' | 'password_reset',
  ) {
    if (process.env.TURNSTILE_ENABLED !== 'true') return;
    if (!token?.trim() || token.length > 2048) this.reject();
    const secret = process.env.TURNSTILE_SECRET_KEY;
    if (!secret?.trim()) this.unavailable();
    let result: unknown;
    try {
      const response = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          body: new URLSearchParams({ secret, response: token }),
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) this.unavailable();
      result = await response.json();
    } catch {
      this.unavailable();
    }
    if (!result || typeof result !== 'object') this.unavailable();
    const value = result as Record<string, unknown>;
    let hostname: string;
    try {
      hostname = new URL(process.env.WEB_URL ?? '').hostname;
    } catch {
      this.unavailable();
    }
    if (
      value.success !== true ||
      value.hostname !== hostname ||
      value.action !== action
    )
      this.reject();
  }

  private reject(): never {
    throw new BadRequestException({
      code: 'CAPTCHA_FAILED',
      message: 'Please complete the security check and try again.',
    });
  }
  private unavailable(): never {
    throw new ServiceUnavailableException({
      code: 'CAPTCHA_UNAVAILABLE',
      message: 'The security check is unavailable. Please try again.',
    });
  }
}
