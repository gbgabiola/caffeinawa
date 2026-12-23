import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { LowercaseEmail } from '../../common/dto/lowercase-email.js';

export class CreateCustomerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @LowercaseEmail()
  @IsEmail()
  @MaxLength(255)
  email!: string;
}
