import { z } from 'zod';

const idSchema = z.string().regex(
  /^(?:c[a-z0-9]{10,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
  'Invalid ID',
);

export const createBookingSchema = z.object({
  eventId: idSchema,
  quantity: z.number().int().positive(),
  clientNow: z.never().optional(),
});

export const bookingIdSchema = z.object({
  id: idSchema,
});

export const eventBookingParamsSchema = z.object({
  id: idSchema,
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
