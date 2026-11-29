import type { DrinkSelection } from '@caffeinawa/types';
import { IsOptional, IsObject } from 'class-validator';
import { MAX_CART_ITEM_QUANTITY } from '@caffeinawa/types';
import { IsInt, IsUUID, Min, Max } from 'class-validator';

export class AddCartItemDto {
  @IsOptional()
  @IsObject()
  selection?: DrinkSelection;
  @IsUUID()
  coffeeId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_CART_ITEM_QUANTITY)
  quantity!: number;
}
