import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  CUSTOMER_ORDER_PAGE_SIZE,
  CustomerOrderQueryDto,
} from './dto/customer-order-query.dto.js';
import { OrderService } from './order.service.js';

import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Get()
  findAll(
    @Req() request: AuthenticatedRequest,
    @Query() query: CustomerOrderQueryDto,
  ) {
    // Without paging parameters, keep returning every order as an array for
    // storefront pages loaded before paging. Remove once none remain.
    if (query.page === undefined && query.pageSize === undefined) {
      return this.orderService.findAllByCustomer(request.user.sub);
    }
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
