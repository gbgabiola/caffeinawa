import { Body, Controller, Header, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EmailVerificationService } from './email-verification.service.js';
import {
  ChangeEmailDto,
  ConfirmEmailVerificationDto,
  RequestEmailVerificationDto,
} from './dto/email-verification.dto.js';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard.js';
import {
  JwtAuthGuard,
  type AuthenticatedRequest,
} from './guards/jwt-auth.guard.js';

@Controller('auth/email')
@UseGuards(AuthThrottlerGuard)
export class EmailVerificationController {
  constructor(private readonly verification: EmailVerificationService) {}
  @Header('Cache-Control', 'no-store')
  @Post('request')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  request(@Body() dto: RequestEmailVerificationDto) {
    return this.verification.request(dto.ticket);
  }
  @Header('Cache-Control', 'no-store')
  @Post('confirm')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  confirm(@Body() dto: ConfirmEmailVerificationDto) {
    return this.verification.confirm(dto.token);
  }
  @Header('Cache-Control', 'no-store')
  @Post('ticket')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  ticket(@Req() request: AuthenticatedRequest) {
    return this.verification.accountTicket(request.user.sub);
  }
  @Header('Cache-Control', 'no-store')
  @Post('change')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  change(@Req() request: AuthenticatedRequest, @Body() dto: ChangeEmailDto) {
    return this.verification.change(request.user.sub, dto.password, dto.email);
  }
}
