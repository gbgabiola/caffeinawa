import {
  normalizePhilippineMobile,
  PHILIPPINE_MOBILE,
} from '@caffeinawa/types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpdateGcashSettingsDto {
  @IsBoolean()
  enabled!: boolean;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  accountName!: string;

  // Blank when customers pay only through the QR code.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizePhilippineMobile(value) : value,
  )
  @ValidateIf((_object, value) => value !== '')
  @IsString()
  @Matches(PHILIPPINE_MOBILE, {
    message: 'Enter a Philippine mobile number, such as 0917 123 4567.',
  })
  accountNumber!: string;
}
