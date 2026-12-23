import { LowercaseEmail } from '../../common/dto/lowercase-email.js';
import { ChallengeDto } from './challenge.dto.js';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto extends ChallengeDto {
  @LowercaseEmail()
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
