import { isFacebookPostUrl } from '@caffeinawa/types';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateBy,
} from 'class-validator';
export class UpdateSiteDto {
  @IsInt() @Min(0) @Max(2147483646) revision!: number;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  homeTitle!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/\S/)
  @MaxLength(600)
  homeDescription!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(1000)
  @ValidateIf((_o, value) => value !== '/images/menu-hero.png')
  @IsUrl({ protocols: ['https'], require_protocol: true, disallow_auth: true })
  heroImageUrl!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/\S/)
  @MaxLength(250)
  footerTagline!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  location!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail()
  @MaxLength(254)
  contactEmail!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  contactPhone!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(300)
  openingHours!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  @Matches(/^(?:https:\/\/(www\.)?facebook\.com\/[^\s]+)?$/)
  facebookUrl!: string;

  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(1000)
  @FacebookPost()
  facebookPostUrl1?: string;

  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(1000)
  @FacebookPost()
  facebookPostUrl2?: string;

  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(1000)
  @FacebookPost()
  facebookPostUrl3?: string;

  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  @Matches(/^(?:https:\/\/(www\.)?instagram\.com\/[^\s]+)?$/)
  instagramUrl?: string;

  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  @Matches(/^(?:https:\/\/(www\.)?tiktok\.com\/[^\s]+)?$/)
  tiktokUrl?: string;

  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  @Matches(/^(?:https:\/\/(www\.)?(?:x\.com|twitter\.com)\/[^\s]+)?$/)
  xUrl?: string;
}

function FacebookPost() {
  return ValidateBy({
    name: 'facebookPost',
    validator: {
      validate: (value) => value === '' || isFacebookPostUrl(value),
      defaultMessage: () =>
        'Use a public Facebook post permalink, or leave blank to hide it.',
    },
  });
}
