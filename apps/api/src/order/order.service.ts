import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaymentStatus,
  Prisma,
  OrderStatus as PrismaOrderStatus,
} from '@prisma/client';

import { toPaginatedResponse } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import { gcashState } from '../payment/gcash-state.js';
import { OrderEntity } from './entities/order.entity.js';
import { orderIdPrefix } from './order-reference.js';
import { ORDER_TRANSITIONS } from './order-transitions.js';

import type {
  AdminOrder,
  Order,
  OrderStatus,
  PaginatedResponse,
  PaymentProvider,
} from '@caffeinawa/types';
import type { AdminOrderQueryDto } from './dto/admin-order-query.dto.js';
import type { UpdateOrderDto } from './dto/update-order.dto.js';

const ORDER_INCLUDE = {
  items: true,
  payments: {
    select: {
      provider: true,
      status: true,
      gcashReference: true,
      gcashRejectedAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
} satisfies Prisma.OrderInclude;
const ADMIN_ORDER_INCLUDE = {
  ...ORDER_INCLUDE,
  customer: { select: { id: true, name: true, email: true } },
} satisfies Prisma.OrderInclude;
type AdminOrderRecord = Prisma.OrderGetPayload<{
  include: typeof ADMIN_ORDER_INCLUDE;
}>;

@Injectable()
export class OrderService {
  constructor(private readonly prisma: PrismaService) {}
  private toEntity(
    order: Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>,
  ): Order {
    const payment = order.payments[0];
    return new OrderEntity({
      id: order.id,
      customerId: order.customerId,
      items: order.items.map((item) => ({
        id: item.id,
        coffeeId: item.coffeeId,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toNumber(),
        ...(item.drink && {
          drink:
            item.drink as unknown as import('@caffeinawa/types').OrderedDrink,
        }),
      })),
      status: order.status.toLowerCase() as OrderStatus,
      total: order.total.toNumber(),
      createdAt: order.createdAt.toISOString(),
      contactPhone: order.contactPhone ?? undefined,
      note: order.note ?? undefined,
      ...(payment && {
        payment: {
          provider: payment.provider.toLowerCase() as PaymentProvider,
          ...(payment.provider === 'GCASH' && {
            gcashState: gcashState(payment, order.status),
          }),
        },
      }),
    });
  }

  private toAdminEntity(order: AdminOrderRecord): AdminOrder {
    return {
      ...this.toEntity(order),
      customer: {
        id: order.customer.id,
        name: order.customer.name,
        email: order.customer.email,
      },
    };
  }

  async findPageByCustomer(
    customerId: string,
    page: number,
    pageSize: number,
  ): Promise<PaginatedResponse<Order>> {
    const where = { customerId };
    const total = await this.prisma.order.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const normalizedPage = Math.min(page, totalPages);
    const orders = await this.prisma.order.findMany({
      where,
      include: ORDER_INCLUDE,
      // The id tiebreaker keeps page boundaries stable for equal timestamps.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (normalizedPage - 1) * pageSize,
      take: pageSize,
    });

    return toPaginatedResponse(
      orders.map((order) => this.toEntity(order)),
      normalizedPage,
      pageSize,
      total,
    );
  }

  async findOneByCustomer(id: string, customerId: string): Promise<Order> {
    const order = await this.prisma.order.findUnique({
      where: { id, customerId },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      throw new NotFoundException(`Order "${id}" not found`);
    }

    return this.toEntity(order);
  }

  async findAll(query: AdminOrderQueryDto) {
    const { page, pageSize, search, status } = query;
    const idPrefix = search ? orderIdPrefix(search) : null;
    const where: Prisma.OrderWhereInput = {
      ...(status && { status: status.toUpperCase() as PrismaOrderStatus }),
      ...(search && {
        OR: [
          { customer: { name: { contains: search, mode: 'insensitive' } } },
          { customer: { email: { contains: search, mode: 'insensitive' } } },
          ...(idPrefix ? [{ id: { startsWith: idPrefix } }] : []),
        ],
      }),
    };
    const total = await this.prisma.order.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const normalizedPage = Math.min(page, totalPages);
    const orders = await this.prisma.order.findMany({
      where,
      include: ADMIN_ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip: (normalizedPage - 1) * pageSize,
      take: pageSize,
    });

    return toPaginatedResponse(
      orders.map((order) => this.toAdminEntity(order)),
      normalizedPage,
      pageSize,
      total,
    );
  }

  async findOne(id: string): Promise<AdminOrder> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: ADMIN_ORDER_INCLUDE,
    });
    if (!order) {
      throw new NotFoundException(`Order "${id}" not found`);
    }

    return this.toAdminEntity(order);
  }

  async update(id: string, dto: UpdateOrderDto): Promise<AdminOrder> {
    const nextStatus = dto.status.toUpperCase() as PrismaOrderStatus;

    return this.prisma.$transaction(async (tx) => {
      const currentOrder = await tx.order.findUnique({
        where: { id },
        include: ADMIN_ORDER_INCLUDE,
      });

      if (!currentOrder) {
        throw new NotFoundException(`Order "${id}" not found`);
      }

      // Repeating the current status is harmless and requires no write.
      if (currentOrder.status === nextStatus) {
        return this.toAdminEntity(currentOrder);
      }

      if (!ORDER_TRANSITIONS[currentOrder.status].includes(nextStatus)) {
        throw new ConflictException(
          `Order cannot change from "${currentOrder.status}" to "${nextStatus}"`,
        );
      }

      if (nextStatus === PrismaOrderStatus.CONFIRMED) {
        const paidPayment = await tx.payment.findFirst({
          where: {
            orderId: id,
            status: PaymentStatus.PAID,
          },
          select: { id: true },
        });

        if (!paidPayment) {
          throw new ConflictException(
            'Order cannot be confirmed before payment is recorded as paid',
          );
        }
      }

      const updated = await tx.order.updateMany({
        where: {
          id,
          status: currentOrder.status,
        },
        data: {
          status: nextStatus,
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException(
          'Order status changed while updating. Refresh and try again.',
        );
      }

      const updatedOrder = await tx.order.findUnique({
        where: { id },
        include: ADMIN_ORDER_INCLUDE,
      });

      if (!updatedOrder) {
        throw new NotFoundException(`Order "${id}" not found`);
      }

      return this.toAdminEntity(updatedOrder);
    });
  }
}
