import { Body, Controller, Header, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import {
  RequestPasswordResetDto,
  ResetPasswordDto,
} from './dto/password-reset.dto.js';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard.js';
import { PasswordResetService } from './password-reset.service.js';
import { TurnstileService } from './turnstile.service.js';

@Controller('auth/password')
@UseGuards(AuthThrottlerGuard)
export class PasswordResetController {
  constructor(
    private readonly passwordReset: PasswordResetService,
    private readonly turnstile: TurnstileService,
  ) {}

  @Post('forgot')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgot(@Body() dto: RequestPasswordResetDto) {
    await this.turnstile.verify(dto.turnstileToken, 'password_reset');
    return this.passwordReset.request(dto.email);
  }

  @Post('reset')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  reset(@Body() dto: ResetPasswordDto) {
    return this.passwordReset.reset(dto.token, dto.password);
  }
}
