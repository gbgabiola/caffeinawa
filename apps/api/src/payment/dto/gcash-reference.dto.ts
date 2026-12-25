import { GCASH_REFERENCE, normalizeGcashReference } from '@caffeinawa/types';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

export class GcashReferenceDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeGcashReference(value) : value,
  )
  @IsString()
  @Matches(GCASH_REFERENCE, {
    message: 'Enter the reference number shown on the GCash receipt.',
  })
  reference!: string;
}
