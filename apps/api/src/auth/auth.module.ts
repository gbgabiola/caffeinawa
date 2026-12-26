import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';

import { AdminController } from './admin.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailVerificationController } from './email-verification.controller.js';
import { EmailVerificationService } from './email-verification.service.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetService } from './password-reset.service.js';
import { BrevoEmailService } from './brevo-email.service.js';
import { TurnstileService } from './turnstile.service.js';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard.js';
import { AdminGuard } from './guards/admin.guard.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: {
        expiresIn: '15m',
      },
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 10,
      },
    ]),
  ],
  controllers: [
    AuthController,
    AdminController,
    EmailVerificationController,
    PasswordResetController,
  ],
  providers: [
    EmailVerificationService,
    PasswordResetService,
    BrevoEmailService,
    TurnstileService,
    AuthService,
    AdminGuard,
    AuthThrottlerGuard,
  ],
  exports: [
    AuthService,
    BrevoEmailService,
    JwtModule,
    AdminGuard,
    AuthThrottlerGuard,
    ThrottlerModule,
  ],
})
export class AuthModule {}
