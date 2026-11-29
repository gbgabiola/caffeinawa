import type { DrinkOptions } from './drink.js';

export type CoffeeCategory = 'coffee' | 'matcha' | 'non_coffee';

export interface Coffee {
  id: string;
  name: string;
  description: string;
  category: CoffeeCategory;
  price: number;
  available: boolean;
  imageUrl?: string;
  options?: DrinkOptions | null;
}

export const COFFEE_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
export const COFFEE_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
