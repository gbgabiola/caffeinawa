import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  CUSTOMER_ORDER_PAGE_SIZE,
  CustomerOrderQueryDto,
} from './dto/customer-order-query.dto.js';
import { ExpireUnpaidGcashInterceptor } from '../payment/expire-unpaid-gcash.interceptor.js';
import { OrderService } from './order.service.js';

import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';

@Controller('orders')
@UseGuards(JwtAuthGuard)
@UseInterceptors(ExpireUnpaidGcashInterceptor)
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Get()
  findAll(
    @Req() request: AuthenticatedRequest,
    @Query() query: CustomerOrderQueryDto,
  ) {
    return this.orderService.findPageByCustomer(
      request.user.sub,
      query.page ?? 1,
      query.pageSize ?? CUSTOMER_ORDER_PAGE_SIZE,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.orderService.findOneByCustomer(id, request.user.sub);
  }
}
