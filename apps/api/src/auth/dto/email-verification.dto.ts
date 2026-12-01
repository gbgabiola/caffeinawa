import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class RequestEmailVerificationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  ticket!: string;
}
export class ConfirmEmailVerificationDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;
}
export class ChangeEmailDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
