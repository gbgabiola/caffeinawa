import {
  normalizePhilippineMobile,
  ORDER_NOTE_MAX_LENGTH,
  PHILIPPINE_MOBILE,
} from '@caffeinawa/types';
import type { PaymentProvider } from '@caffeinawa/types';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CheckoutDto {
  @IsUUID('4', { message: 'Refresh checkout before placing your order.' })
  idempotencyKey: string;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  cartRevision: number;

  @IsOptional()
  @IsIn(['cash', 'paymongo', 'gcash'])
  paymentProvider?: PaymentProvider;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizePhilippineMobile(value) : value,
  )
  @IsString()
  @Matches(PHILIPPINE_MOBILE, {
    message: 'Enter a Philippine mobile number, such as 0917 123 4567.',
  })
  contactPhone?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(ORDER_NOTE_MAX_LENGTH)
  note?: string;
}
