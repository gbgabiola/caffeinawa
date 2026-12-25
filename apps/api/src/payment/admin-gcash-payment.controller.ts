import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';

import { AdminGuard } from '../auth/guards/admin.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { GcashReferenceDto } from './dto/gcash-reference.dto.js';
import { GcashPaymentService } from './gcash-payment.service.js';

@Controller('admin/payments/:id/gcash')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminGcashPaymentController {
  constructor(private readonly gcashPayments: GcashPaymentService) {}

  @Patch('confirm')
  confirm(@Param('id') id: string, @Body() dto: GcashReferenceDto) {
    return this.gcashPayments.confirm(id, dto.reference);
  }

  @Patch('reject')
  reject(@Param('id') id: string, @Body() dto: GcashReferenceDto) {
    return this.gcashPayments.reject(id, dto.reference);
  }
}
