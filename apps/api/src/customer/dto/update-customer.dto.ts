import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { LowercaseEmail } from '../../common/dto/lowercase-email.js';

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @LowercaseEmail()
  @IsEmail()
  @MaxLength(255)
  email?: string;
}
