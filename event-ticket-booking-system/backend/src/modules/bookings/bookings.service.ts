import { Prisma } from '@prisma/client';
import { prisma } from '../../common/database/prisma';
import type { CreateBookingInput } from './bookings.validators';
import { decimalToJsonNumber } from '../../common/serialization/decimal';

export class BookingValidationError extends Error {}
export class EventSoldOutError extends Error {
  constructor() { super('Event is sold out'); }
}
export class EventNotFoundError extends Error {
  constructor() { super('Event not found'); }
}
export class EventClosedError extends Error {
  constructor() { super('Booking is closed because the event has started'); }
}
export class BookingNotFoundError extends Error {
  constructor() { super('Booking not found'); }
}
export class BookingForbiddenError extends Error {
  constructor() { super('You cannot access this booking'); }
}
export class BookingAlreadyCancelledError extends Error {
  constructor() { super('Booking is already cancelled'); }
}

interface LockedEvent {
  id: string;
  dateTime: Date;
  ticketPrice: Prisma.Decimal;
  availableSeats: number;
}

interface LockedBooking {
  id: string;
  userId: string;
  eventId: string;
  quantity: number;
  status: 'CONFIRMED' | 'CANCELLED';
}

export async function createBooking(userId: string, input: CreateBookingInput) {
  return prisma.$transaction(async (tx) => {
    const lockedEvents = await tx.$queryRaw<LockedEvent[]>(
      Prisma.sql`SELECT "id", "dateTime", "ticketPrice", "availableSeats"
                 FROM "events" WHERE "id" = ${input.eventId}
                 FOR UPDATE`,
    );

    const event = lockedEvents[0];
    if (!event) throw new EventNotFoundError();

    const databaseTimes = await tx.$queryRaw<{ now: Date }[]>(
      Prisma.sql`SELECT clock_timestamp() AS "now"`,
    );
    const now = databaseTimes[0]?.now;
    if (!now) throw new Error('Unable to obtain database time');

    if (event.dateTime.getTime() <= now.getTime()) throw new EventClosedError();
    if (event.availableSeats === 0) throw new EventSoldOutError();
    if (event.availableSeats < input.quantity) {
      throw new BookingValidationError('Not enough available seats');
    }

    const seatUpdate = await tx.event.updateMany({
      where: {
        id: event.id,
        availableSeats: { gte: input.quantity },
      },
      data: {
        availableSeats: { decrement: input.quantity },
      },
    });

    if (seatUpdate.count !== 1) {
      throw new BookingValidationError('Not enough available seats');
    }

    const ticketPrice = new Prisma.Decimal(event.ticketPrice.toString());
    const totalPrice = ticketPrice.mul(input.quantity);

    const booking = await tx.booking.create({
      data: {
        userId,
        eventId: event.id,
        quantity: input.quantity,
        priceSnapshot: ticketPrice,
        totalPrice,
        status: 'CONFIRMED',
      },
      include: { event: true },
    });

    return serializeBooking(booking);
  });
}

export async function getUserBookings(userId: string) {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    include: { event: true },
    orderBy: { createdAt: 'desc' },
  });
  return bookings.map(serializeBooking);
}

export async function getBookingById(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { event: true },
  });

  if (!booking) throw new BookingNotFoundError();
  if (booking.userId !== userId) throw new BookingForbiddenError();
  return serializeBooking(booking);
}

export async function cancelBooking(userId: string, bookingId: string) {
  return prisma.$transaction(async (tx) => {
    const lockedBookings = await tx.$queryRaw<LockedBooking[]>(
      Prisma.sql`SELECT "id", "userId", "eventId", "quantity", "status"
                 FROM "bookings" WHERE "id" = ${bookingId}
                 FOR UPDATE`,
    );

    const booking = lockedBookings[0];
    if (!booking) throw new BookingNotFoundError();
    if (booking.userId !== userId) throw new BookingForbiddenError();
    if (booking.status === 'CANCELLED') throw new BookingAlreadyCancelledError();

    const lockedEvents = await tx.$queryRaw<LockedEvent[]>(
      Prisma.sql`SELECT "id", "dateTime", "ticketPrice", "availableSeats"
                 FROM "events" WHERE "id" = ${booking.eventId}
                 FOR UPDATE`,
    );

    const event = lockedEvents[0];
    if (!event) throw new EventNotFoundError();

    const databaseTimes = await tx.$queryRaw<{ now: Date }[]>(
      Prisma.sql`SELECT clock_timestamp() AS "now"`,
    );
    const now = databaseTimes[0]?.now;
    if (!now) throw new Error('Unable to obtain database time');

    if (event.dateTime.getTime() <= now.getTime()) throw new EventClosedError();

    const statusUpdate = await tx.booking.updateMany({
      where: {
        id: bookingId,
        userId,
        status: 'CONFIRMED',
      },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
      },
    });

    if (statusUpdate.count !== 1) throw new BookingAlreadyCancelledError();

    await tx.event.update({
      where: { id: booking.eventId },
      data: {
        availableSeats: { increment: booking.quantity },
      },
    });

    const cancelled = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });

    if (!cancelled) throw new BookingNotFoundError();
    return serializeBooking(cancelled);
  });
}

interface SerializableBooking {
  priceSnapshot: Prisma.Decimal;
  totalPrice: Prisma.Decimal;
  event?: { ticketPrice: Prisma.Decimal } & Record<string, unknown>;
}

function serializeBooking<T extends SerializableBooking>(booking: T) {
  return {
    ...booking,
    priceSnapshot: decimalToJsonNumber(booking.priceSnapshot),
    totalPrice: decimalToJsonNumber(booking.totalPrice),
    ...(booking.event
      ? {
          event: {
            ...booking.event,
            ticketPrice: decimalToJsonNumber(booking.event.ticketPrice),
          },
        }
      : {}),
  };
}
