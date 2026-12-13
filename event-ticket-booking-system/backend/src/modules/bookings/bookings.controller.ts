import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../../common/middleware/auth.middleware';
import { formatZodError } from '../../common/validation/zod-error';
import {
  BookingAlreadyCancelledError,
  BookingForbiddenError,
  BookingNotFoundError,
  BookingValidationError,
  cancelBooking,
  createBooking,
  EventClosedError,
  EventNotFoundError,
  EventSoldOutError,
  getBookingById,
  getUserBookings,
} from './bookings.service';
import {
  bookingIdSchema,
  createBookingSchema,
  eventBookingParamsSchema,
} from './bookings.validators';

function authenticatedUserId(request: Request): string {
  return (request as AuthenticatedRequest).authUser?.id ?? '';
}

export async function create(request: Request, response: Response): Promise<void> {
  const body = createBookingSchema.safeParse(request.body);
  if (!body.success) {
    response.status(400).json(formatZodError(body.error));
    return;
  }

  try {
    const booking = await createBooking(authenticatedUserId(request), body.data);
    response.status(201).json({ booking });
  } catch (error) {
    if (error instanceof EventSoldOutError) {
      response.status(409).json({ error: error.message });
      return;
    }
    if (error instanceof EventNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }
    if (error instanceof EventClosedError) {
      response.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof BookingValidationError) {
      response.status(400).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function createForEvent(request: Request, response: Response): Promise<void> {
  const params = eventBookingParamsSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json(formatZodError(params.error));
    return;
  }

  const body = createBookingSchema.omit({ eventId: true }).safeParse(request.body);
  if (!body.success) {
    response.status(400).json(formatZodError(body.error));
    return;
  }

  try {
    const booking = await createBooking(authenticatedUserId(request), {
      eventId: params.data.id,
      quantity: body.data.quantity,
    });
    response.status(201).json({ booking });
  } catch (error) {
    if (error instanceof EventSoldOutError) {
      response.status(409).json({ error: error.message });
      return;
    }
    if (error instanceof EventNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }
    if (error instanceof EventClosedError || error instanceof BookingValidationError) {
      response.status(400).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function history(request: Request, response: Response): Promise<void> {
  const bookings = await getUserBookings(authenticatedUserId(request));
  response.status(200).json({ bookings });
}

export async function getOne(request: Request, response: Response): Promise<void> {
  const params = bookingIdSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json(formatZodError(params.error));
    return;
  }

  try {
    const booking = await getBookingById(authenticatedUserId(request), params.data.id);
    response.status(200).json({ booking });
  } catch (error) {
    if (error instanceof BookingForbiddenError) {
      response.status(403).json({ error: error.message });
      return;
    }
    if (error instanceof BookingNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function cancel(request: Request, response: Response): Promise<void> {
  const params = bookingIdSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json(formatZodError(params.error));
    return;
  }

  try {
    const booking = await cancelBooking(authenticatedUserId(request), params.data.id);
    response.status(200).json({ booking });
  } catch (error) {
    if (error instanceof BookingForbiddenError) {
      response.status(403).json({ error: error.message });
      return;
    }
    if (error instanceof BookingNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }
    if (
      error instanceof BookingAlreadyCancelledError
      || error instanceof EventClosedError
    ) {
      response.status(400).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}
