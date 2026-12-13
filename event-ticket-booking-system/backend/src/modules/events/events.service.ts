import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../common/database/prisma';
import { decimalToJsonNumber } from '../../common/serialization/decimal';
import type {
  AddSeatsInput,
  CreateEventInput,
  EventSearchInput,
  UpdateEventInput,
} from './validators/event.validators';

export class EventNotFoundError extends Error {
  constructor() {
    super('Event not found');
  }
}

export class DuplicateEventCodeError extends Error {
  constructor() {
    super('Event code already exists');
  }
}

function generateEventCode(): string {
  return crypto.randomBytes(6).toString('hex').toUpperCase();
}

function isEventCodeUniqueConstraintError(error: unknown): boolean {
  const prismaError = error as {
    code?: string;
    meta?: { target?: string | string[] };
  };

  if (prismaError.code !== 'P2002') return false;

  const target = prismaError.meta?.target;
  if (target === undefined) return true;

  return Array.isArray(target)
    ? target.includes('eventCode')
    : target === 'eventCode';
}

export async function createEvent(input: CreateEventInput) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      const event = await prisma.event.create({
        data: {
          eventCode: generateEventCode(),
          name: input.name,
          venue: input.venue,
          category: input.category,
          dateTime: new Date(input.dateTime),
          ticketPrice: new Prisma.Decimal(input.ticketPrice),
          availableSeats: input.availableSeats,
        },
      });
      return serializeEvent(event);
    } catch (error) {
      if (isEventCodeUniqueConstraintError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new Error('Unable to generate a unique event code');
}

export async function updateEvent(id: string, input: UpdateEventInput) {
  return prisma.$transaction(async (tx) => {
    const existingRows = await tx.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT "id" FROM "events" WHERE "id" = ${id} FOR UPDATE`,
    );

    if (existingRows.length === 0) {
      throw new EventNotFoundError();
    }

    const data: Prisma.EventUpdateInput = {};

    if (input.eventCode !== undefined) data.eventCode = input.eventCode;
    if (input.name !== undefined) data.name = input.name;
    if (input.venue !== undefined) data.venue = input.venue;
    if (input.category !== undefined) data.category = input.category;
    if (input.dateTime !== undefined) data.dateTime = new Date(input.dateTime);
    if (input.ticketPrice !== undefined) data.ticketPrice = new Prisma.Decimal(input.ticketPrice);
    if (input.availableSeats !== undefined) data.availableSeats = input.availableSeats;

    try {
      const event = await tx.event.update({
        where: { id },
        data,
      });
      return serializeEvent(event);
    } catch (error) {
      if (isEventCodeUniqueConstraintError(error)) {
        throw new DuplicateEventCodeError();
      }

      if ((error as { code?: string }).code === 'P2025') {
        throw new EventNotFoundError();
      }

      throw error;
    }
  });
}

export async function deleteEvent(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existingRows = await tx.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT "id" FROM "events" WHERE "id" = ${id} FOR UPDATE`,
    );

    if (existingRows.length === 0) {
      throw new EventNotFoundError();
    }

    try {
      await tx.event.delete({ where: { id } });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2025') {
        throw new EventNotFoundError();
      }
      throw error;
    }
  });
}

export async function listUpcomingEvents() {
  const events = await prisma.event.findMany({
    where: { dateTime: { gte: new Date() } },
    orderBy: { dateTime: 'asc' },
  });
  return events.map(serializeEvent);
}

export async function searchEvents(input: EventSearchInput) {
  const where: Prisma.EventWhereInput = {};

  if (input.name) {
    where.name = { contains: input.name, mode: 'insensitive' };
  }
  if (input.venue) {
    where.venue = { contains: input.venue, mode: 'insensitive' };
  }
  if (input.category) {
    where.category = { equals: input.category, mode: 'insensitive' };
  }

  if (input.startDate || input.endDate) {
    where.dateTime = {};
    if (input.startDate) where.dateTime.gte = new Date(input.startDate);
    if (input.endDate) where.dateTime.lte = new Date(input.endDate);
  }

  if (input.minPrice !== undefined || input.maxPrice !== undefined) {
    where.ticketPrice = {};
    if (input.minPrice !== undefined) where.ticketPrice.gte = input.minPrice;
    if (input.maxPrice !== undefined) where.ticketPrice.lte = input.maxPrice;
  }

  const events = await prisma.event.findMany({
    where,
    orderBy: { dateTime: 'asc' },
  });
  return events.map(serializeEvent);
}

export async function addSeats(id: string, input: AddSeatsInput) {
  return prisma.$transaction(async (tx) => {
    const existingRows = await tx.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT "id" FROM "events" WHERE "id" = ${id} FOR UPDATE`,
    );

    if (existingRows.length === 0) {
      throw new EventNotFoundError();
    }

    try {
      const event = await tx.event.update({
        where: { id },
        data: { availableSeats: { increment: input.seats } },
      });
      return serializeEvent(event);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2025') {
        throw new EventNotFoundError();
      }
      throw error;
    }
  });
}

function serializeEvent<T extends { ticketPrice: Prisma.Decimal }>(event: T) {
  return {
    ...event,
    ticketPrice: decimalToJsonNumber(event.ticketPrice),
  };
}
