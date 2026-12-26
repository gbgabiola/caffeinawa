import { Module } from '@nestjs/common';

import { CustomerPaymentController } from './customer-payment.controller.js';
import { PayMongoCheckoutService } from './paymongo-checkout.service.js';

import { StoreModule } from '../store/store.module.js';
import { AlertModule } from '../alert/alert.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AdminPaymentController } from './admin-payment.controller.js';
import { AdminGcashPaymentController } from './admin-gcash-payment.controller.js';
import { CustomerGcashPaymentController } from './customer-gcash-payment.controller.js';
import { ExpireUnpaidGcashInterceptor } from './expire-unpaid-gcash.interceptor.js';
import { GcashPaymentService } from './gcash-payment.service.js';
import { PaymentService } from './payment.service.js';
import { PayMongoService } from './paymongo.service.js';
import { PayMongoWebhookController } from './paymongo-webhook.controller.js';

@Module({
  imports: [AlertModule, AuthModule, StoreModule],
  controllers: [
    AdminPaymentController,
    PayMongoWebhookController,
    CustomerPaymentController,
    CustomerGcashPaymentController,
    AdminGcashPaymentController,
  ],
  providers: [
    PaymentService,
    PayMongoService,
    PayMongoCheckoutService,
    GcashPaymentService,
    ExpireUnpaidGcashInterceptor,
  ],
  exports: [PaymentService, GcashPaymentService, ExpireUnpaidGcashInterceptor],
})
export class PaymentModule {}
