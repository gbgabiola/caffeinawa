import { Validate } from 'class-validator';
import { DrinkOptionsConstraint } from './drink-options.dto.js';
import type { DrinkOptions } from '@caffeinawa/types';
import type { CoffeeCategory } from '@caffeinawa/types';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const coffeeCategories: CoffeeCategory[] = ['coffee', 'matcha', 'non_coffee'];

export class CreateCoffeeDto {
  @IsOptional()
  @Validate(DrinkOptionsConstraint)
  options?: DrinkOptions | null;
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  description!: string;

  @IsIn(coffeeCategories)
  category!: CoffeeCategory;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price!: number;

  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @IsOptional()
  @IsUrl()
  imageUrl?: string;
}
