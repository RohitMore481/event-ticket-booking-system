import { Prisma } from '@prisma/client';

export function decimalToJsonNumber(value: Prisma.Decimal): number {
  return value.toNumber();
}
