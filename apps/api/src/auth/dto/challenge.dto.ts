import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ChallengeDto {
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  turnstileToken?: string;
}
