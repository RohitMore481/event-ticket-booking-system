import { z } from 'zod';

const eventIdSchema = z.string().regex(
  /^(?:c[a-z0-9]{10,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
  'Invalid event ID',
);

const ticketPriceSchema = z.number()
  .finite()
  .nonnegative()
  .max(9_999_999_999.99)
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
    'Ticket price must have at most two decimal places',
  );

export const createEventSchema = z.object({
  name: z.string().trim().min(2).max(200),
  venue: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(100),
  dateTime: z.string().datetime({ offset: true }),
  ticketPrice: ticketPriceSchema,
  availableSeats: z.number().int().nonnegative(),
});

export const updateEventSchema = z.object({
  eventCode: z.string().trim().min(3).max(32).optional(),
  name: z.string().trim().min(2).max(200).optional(),
  venue: z.string().trim().min(2).max(200).optional(),
  category: z.string().trim().min(2).max(100).optional(),
  dateTime: z.string().datetime({ offset: true }).optional(),
  ticketPrice: ticketPriceSchema.optional(),
  availableSeats: z.number().int().nonnegative().optional(),
}).refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const addSeatsSchema = z.object({
  seats: z.number().int().positive(),
});

export const eventIdParamSchema = z.object({
  id: eventIdSchema,
});

export const eventSearchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  venue: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  startDate: z.string().datetime({ offset: true }).optional(),
  endDate: z.string().datetime({ offset: true }).optional(),
  minPrice: z.coerce.number().finite().nonnegative().optional(),
  maxPrice: z.coerce.number().finite().nonnegative().optional(),
}).refine(
  (value) => value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
  'minPrice cannot exceed maxPrice',
).refine(
  (value) => value.startDate === undefined || value.endDate === undefined || new Date(value.startDate) <= new Date(value.endDate),
  'startDate cannot be after endDate',
);

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
export type EventSearchInput = z.infer<typeof eventSearchSchema>;
