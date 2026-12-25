import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';

import { GcashPaymentService } from './gcash-payment.service.js';

/** Applies the GCash time limit before orders or payments are read. */
@Injectable()
export class ExpireUnpaidGcashInterceptor implements NestInterceptor {
  constructor(private readonly gcashPayments: GcashPaymentService) {}

  async intercept(_context: ExecutionContext, next: CallHandler) {
    await this.gcashPayments.expireUnpaid();
    return next.handle();
  }
}
