import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { SiteService } from './site.service.js';
import { UpdateSiteDto } from './update-site.dto.js';
@Controller('site/settings')
export class SiteController {
  constructor(private readonly service: SiteService) {}
  @Get() @Header('Cache-Control', 'no-store') get() {
    return this.service.get();
  }
}
@Controller('admin/site/settings')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminSiteController {
  constructor(private readonly service: SiteService) {}
  @Get() @Header('Cache-Control', 'no-store') get() {
    return this.service.get();
  }
  @Patch() update(@Body() dto: UpdateSiteDto) {
    return this.service.update(dto);
  }
}
