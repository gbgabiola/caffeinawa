import { isDrinkOptions } from '@caffeinawa/types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, CoffeeCategory as PrismaCoffeeCategory } from '@prisma/client';

import { toPaginatedResponse } from '../common/pagination.js';
import { PrismaService } from '../database/prisma.service.js';
import { CoffeeEntity } from './entities/coffee.entity.js';

import type { Coffee, PaginatedResponse } from '@caffeinawa/types';
import type { AdminCoffeeQueryDto } from './dto/admin-coffee-query.dto.js';
import type { CreateCoffeeDto } from './dto/create-coffee.dto.js';
import type { UpdateCoffeeDto } from './dto/update-coffee.dto.js';

@Injectable()
export class CoffeeService {
  constructor(private readonly prisma: PrismaService) {}
  private toEntity(coffee: {
    options?: Prisma.JsonValue;
    id: string;
    name: string;
    description: string;
    category: PrismaCoffeeCategory;
    price: { toNumber(): number };
    available: boolean;
    imageUrl: string | null;
  }): Coffee {
    return new CoffeeEntity({
      id: coffee.id,
      name: coffee.name,
      description: coffee.description,
      category: coffee.category as Coffee['category'],
      price: coffee.price.toNumber(),
      available: coffee.available,
      options: isDrinkOptions(coffee.options) ? coffee.options : null,
      imageUrl: coffee.imageUrl ?? undefined,
    });
  }

  async findAll(): Promise<Coffee[]>;
  async findAll(query: AdminCoffeeQueryDto): Promise<PaginatedResponse<Coffee>>;
  async findAll(query?: AdminCoffeeQueryDto) {
    if (!query) {
      const coffees = await this.prisma.coffee.findMany({
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });

      return coffees.map((coffee) => this.toEntity(coffee));
    }
    const { page, pageSize, search, category, available } = query;
    const where: Prisma.CoffeeWhereInput = {
      ...(category && { category: category as PrismaCoffeeCategory }),
      ...(available !== undefined && { available }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };
    const total = await this.prisma.coffee.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const normalizedPage = Math.min(page, totalPages);
    const coffees = await this.prisma.coffee.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: (normalizedPage - 1) * pageSize,
      take: pageSize,
    });

    return toPaginatedResponse(
      coffees.map((coffee) => this.toEntity(coffee)),
      normalizedPage,
      pageSize,
      total,
    );
  }

  async findOne(id: string): Promise<Coffee> {
    const coffee = await this.prisma.coffee.findUnique({ where: { id } });
    if (!coffee) {
      throw new NotFoundException(`Coffee "${id}" not found`);
    }

    return this.toEntity(coffee);
  }

  async create(dto: CreateCoffeeDto): Promise<Coffee> {
    if (dto.options != null && !isDrinkOptions(dto.options))
      throw new BadRequestException('Invalid drink options');
    if (dto.category === 'non_coffee' && dto.options?.addOns.length)
      throw new BadRequestException(
        'Add-ons are not available for Non-coffee drinks',
      );
    const coffee = await this.prisma.coffee.create({
      data: {
        name: dto.name,
        description: dto.description,
        category: dto.category as PrismaCoffeeCategory,
        price: dto.options?.price12oz ?? dto.price,
        ...(dto.options && {
          options: dto.options as unknown as Prisma.InputJsonValue,
        }),
        available: dto.available ?? true,
        imageUrl: dto.imageUrl,
      },
    });

    return this.toEntity(coffee);
  }

  async update(id: string, dto: UpdateCoffeeDto): Promise<Coffee> {
    if (dto.options != null && !isDrinkOptions(dto.options))
      throw new BadRequestException('Invalid drink options');
    const existing = await this.findOne(id);
    const options = dto.options === undefined ? existing.options : dto.options;
    if (
      (dto.category ?? existing.category) === 'non_coffee' &&
      options?.addOns.length
    )
      throw new BadRequestException(
        'Remove add-ons before saving a Non-coffee drink',
      );
    const coffee = await this.prisma.coffee.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.category !== undefined && {
          category: dto.category as PrismaCoffeeCategory,
        }),
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.options !== undefined && {
          options:
            dto.options === null
              ? Prisma.DbNull
              : (dto.options as unknown as Prisma.InputJsonValue),
          ...(dto.options && { price: dto.options.price12oz }),
        }),
        ...(dto.available !== undefined && { available: dto.available }),
        ...(dto.imageUrl !== undefined &&
          dto.imageUrl !== existing.imageUrl && {
            imageUrl: dto.imageUrl,
            imagePublicId: null,
          }),
      },
    });

    return this.toEntity(coffee);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      await this.prisma.coffee.delete({ where: { id } });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Coffee cannot be deleted because it is referenced by an existing order',
        );
      }
      throw error;
    }
  }
}
