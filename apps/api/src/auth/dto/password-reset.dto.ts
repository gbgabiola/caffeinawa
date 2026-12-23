import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { LowercaseEmail } from '../../common/dto/lowercase-email.js';
import { ChallengeDto } from './challenge.dto.js';

export class RequestPasswordResetDto extends ChallengeDto {
  @LowercaseEmail()
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}
