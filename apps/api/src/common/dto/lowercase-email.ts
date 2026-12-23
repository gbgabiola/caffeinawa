import { Transform } from 'class-transformer';

// Emails are stored and looked up in lowercase, so capitals never matter.
export function LowercaseEmail() {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  );
}
