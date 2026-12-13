import { prisma } from '../../common/database/prisma';
import type { CreateBookingInput } from './bookings.validators';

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

export async function createBooking(userId: string, input: CreateBookingInput) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({
      where: { id: input.eventId },
    });

    if (!event) throw new EventNotFoundError();
    if (event.dateTime.getTime() <= now.getTime()) throw new EventClosedError();
    if (event.availableSeats === 0) throw new EventSoldOutError();
    if (event.availableSeats < input.quantity) {
      throw new BookingValidationError('Not enough available seats');
    }

    const seatUpdate = await tx.event.updateMany({
      where: {
        id: event.id,
        dateTime: { gt: now },
        availableSeats: { gte: input.quantity },
      },
      data: {
        availableSeats: { decrement: input.quantity },
      },
    });

    if (seatUpdate.count !== 1) {
      const latest = await tx.event.findUnique({
        where: { id: event.id },
        select: { availableSeats: true, dateTime: true },
      });

      if (!latest) throw new EventNotFoundError();
      if (latest.dateTime.getTime() <= now.getTime()) throw new EventClosedError();
      if (latest.availableSeats === 0) throw new EventSoldOutError();
      throw new BookingValidationError('Not enough available seats');
    }

    const booking = await tx.booking.create({
      data: {
        userId,
        eventId: event.id,
        quantity: input.quantity,
        priceSnapshot: event.ticketPrice,
        totalPrice: event.ticketPrice * input.quantity,
        status: 'CONFIRMED',
      },
      include: { event: true },
    });

    return booking;
  });
}

export async function getUserBookings(userId: string) {
  return prisma.booking.findMany({
    where: { userId },
    include: { event: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getBookingById(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { event: true },
  });

  if (!booking) throw new BookingNotFoundError();
  if (booking.userId !== userId) throw new BookingForbiddenError();
  return booking;
}

export async function cancelBooking(userId: string, bookingId: string) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });

    if (!booking) throw new BookingNotFoundError();
    if (booking.userId !== userId) throw new BookingForbiddenError();
    if (booking.status === 'CANCELLED') throw new BookingAlreadyCancelledError();
    if (booking.event.dateTime.getTime() <= now.getTime()) {
      throw new EventClosedError();
    }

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

    return tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });
  });
}
