import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { AuthService } from './auth.service.js';
import { BrevoEmailService } from './brevo-email.service.js';
import { requiresVerifiedEmail } from './email-verification.service.js';
import { TurnstileService } from './turnstile.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

import type { AuthenticatedRequest } from './guards/jwt-auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly turnstile: TurnstileService,
    private readonly emailDelivery: BrevoEmailService,
  ) {}

  @Get('security')
  @Header('Cache-Control', 'no-store')
  security() {
    return {
      ...this.turnstile.configuration(),
      emailVerificationRequired: requiresVerifiedEmail(),
      passwordResetAvailable: this.emailDelivery.available(),
    };
  }

  @Post('register')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto) {
    await this.turnstile.verify(dto.turnstileToken, 'register');
    return this.authService.register(dto);
  }

  @Post('login')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto) {
    await this.turnstile.verify(dto.turnstileToken, 'login');
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return this.authService.me(request.user.sub);
  }
}
