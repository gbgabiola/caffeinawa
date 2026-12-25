import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Patch,
  Put,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Request } from 'express';

import { AdminGuard } from '../auth/guards/admin.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CoffeeImageBodyInterceptor } from '../coffee/coffee-image-body.interceptor.js';
import { UpdateGcashSettingsDto } from './dto/update-gcash-settings.dto.js';
import { GcashSettingsService } from './gcash-settings.service.js';

@Controller('admin/store/gcash')
@UseGuards(JwtAuthGuard, AdminGuard)
export class GcashSettingsController {
  constructor(private readonly settings: GcashSettingsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get() {
    return this.settings.get();
  }

  @Patch()
  update(@Body() dto: UpdateGcashSettingsDto) {
    return this.settings.update(dto);
  }

  @Put('qr')
  @UseInterceptors(CoffeeImageBodyInterceptor)
  setQrImage(@Req() request: Request) {
    return this.settings.setQrImage(request.body as unknown);
  }

  @Delete('qr')
  removeQrImage() {
    return this.settings.removeQrImage();
  }
}
