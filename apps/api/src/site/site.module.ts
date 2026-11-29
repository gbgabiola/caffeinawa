import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { SiteController, AdminSiteController } from './site.controller.js';
import { SiteService } from './site.service.js';
@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [SiteController, AdminSiteController],
  providers: [SiteService],
})
export class SiteModule {}
