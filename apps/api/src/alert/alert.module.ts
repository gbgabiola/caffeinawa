import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { StoreAlertService } from './store-alert.service.js';

@Module({
  imports: [AuthModule],
  providers: [StoreAlertService],
  exports: [StoreAlertService],
})
export class AlertModule {}
