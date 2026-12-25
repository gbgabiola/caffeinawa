import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { AuthThrottlerGuard } from '../auth/guards/auth-throttler.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { GcashReferenceDto } from './dto/gcash-reference.dto.js';
import { ExpireUnpaidGcashInterceptor } from './expire-unpaid-gcash.interceptor.js';
import { GcashPaymentService } from './gcash-payment.service.js';

@Controller('orders/:orderId/gcash-payment')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ExpireUnpaidGcashInterceptor)
export class CustomerGcashPaymentController {
  constructor(private readonly gcashPayments: GcashPaymentService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  details(
    @Param('orderId') orderId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.gcashPayments.details(request.user.sub, orderId);
  }

  @Post('reference')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  submitReference(
    @Param('orderId') orderId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: GcashReferenceDto,
  ) {
    return this.gcashPayments.submitReference(
      request.user.sub,
      orderId,
      dto.reference,
    );
  }
}
