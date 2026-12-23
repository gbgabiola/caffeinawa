import { LowercaseEmail } from '../../common/dto/lowercase-email.js';
import { ChallengeDto } from './challenge.dto.js';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto extends ChallengeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @LowercaseEmail()
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}
