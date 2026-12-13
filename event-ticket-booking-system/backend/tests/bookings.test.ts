import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/common/database/prisma';
import {
  cleanupAuthTestData,
  cleanupBookingTestData,
  cleanupEventTestData,
  testPool,
} from './setup';

let sequence = 0;

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createAccount(role: 'ADMIN' | 'USER' = 'USER') {
  sequence += 1;
  const registration = {
    name: role === 'ADMIN' ? 'Booking Admin' : 'Booking User',
    email: `booking-${role.toLowerCase()}-${sequence}-${Date.now()}@example.com`,
    password: 'SecurePass123!',
  };

  const registrationResponse = await request(app).post('/api/auth/register').send(registration);
  expect(registrationResponse.status).toBe(201);

  if (role === 'ADMIN') {
    await prisma.user.update({
      where: { email: registration.email },
      data: { role: 'ADMIN' },
    });
  }

  const loginResponse = await request(app).post('/api/auth/login').send({
    email: registration.email,
    password: registration.password,
  });
  expect(loginResponse.status).toBe(200);

  return {
    token: loginResponse.body.token as string,
    email: registration.email,
  };
}

async function createEvent(options: {
  availableSeats?: number;
  dateTime?: Date;
  ticketPrice?: number;
  name?: string;
} = {}) {
  sequence += 1;

  return prisma.event.create({
    data: {
      eventCode: `BOOK-${Date.now()}-${sequence}`,
      name: options.name ?? `Booking Event ${sequence}`,
      venue: 'Test Venue',
      category: 'Technology',
      dateTime: options.dateTime ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
      ticketPrice: options.ticketPrice ?? 500,
      availableSeats: options.availableSeats ?? 100,
    },
  });
}

async function bookingsTableExists(): Promise<boolean> {
  const result = await testPool.query<{ exists: boolean }>(
    `SELECT to_regclass('public.bookings') IS NOT NULL AS exists`,
  );
  return result.rows[0]?.exists ?? false;
}

async function getEventSeats(eventId: string): Promise<number> {
  const event = await prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    select: { availableSeats: true },
  });
  return event.availableSeats;
}

describe('Booking Management', () => {
  beforeAll(async () => {
    const result = await testPool.query<{ databaseName: string }>(
      'SELECT current_database() AS "databaseName"',
    );
    expect(result.rows[0]?.databaseName).toBe('event_ticket_booking_test');
  });

  afterEach(async () => {
    await cleanupBookingTestData();
    await cleanupEventTestData();
    await cleanupAuthTestData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await testPool.end();
  });

  it('BOOKING-01: authenticated user successfully books tickets', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 10 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });

    expect(response.status).toBe(201);
  });

  it('BOOKING-02: rejects zero, negative, fractional, and missing quantities', async () => {
    const user = await createAccount();
    const event = await createEvent();

    for (const body of [
      { eventId: event.id, quantity: 0 },
      { eventId: event.id, quantity: -1 },
      { eventId: event.id, quantity: 1.5 },
      { eventId: event.id },
    ]) {
      const response = await request(app)
        .post('/api/bookings')
        .set(authHeaders(user.token))
        .send(body);

      expect(response.status).toBe(400);
    }
  });

  it('BOOKING-03: rejects quantities exceeding available seats', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 3 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 4 });

    expect(response.status).toBe(400);
  });

  it('BOOKING-04: rejects bookings for past events', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() - 60_000) });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });

    expect(response.status).toBe(400);
  });

  it('BOOKING-05: booking persists user, event, quantity, price snapshot, timestamp, and status', async () => {
    const user = await createAccount();
    const event = await createEvent({ ticketPrice: 725, availableSeats: 10 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });

    expect(response.status).toBe(201);
    expect(await bookingsTableExists()).toBe(true);

    const booking = (response.body as { booking?: { id?: string } }).booking;
    expect(booking?.id).toBeTypeOf('string');

    const storedUser = await prisma.user.findUnique({
      where: { email: user.email },
      select: { id: true },
    });

    const persisted = await testPool.query<{
      userId: string;
      eventId: string;
      quantity: number;
      priceSnapshot: number;
      createdAt: Date;
      status: string;
    }>(
      `SELECT "userId", "eventId", "quantity", "priceSnapshot", "createdAt", "status"
       FROM "bookings" WHERE "id" = $1`,
      [booking?.id],
    );

    expect(persisted.rows).toHaveLength(1);
    expect(persisted.rows[0]).toEqual(expect.objectContaining({
      userId: storedUser?.id,
      eventId: event.id,
      quantity: 2,
      priceSnapshot: 725,
      status: 'CONFIRMED',
    }));
    expect(persisted.rows[0]?.createdAt).toBeInstanceOf(Date);
  });

  it('BOOKING-06: successful booking decreases available seats', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 10 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 3 });

    expect(response.status).toBe(201);
    expect(await getEventSeats(event.id)).toBe(7);
  });

  it('BOOKING-07: users can retrieve their own bookings', async () => {
    const user = await createAccount();

    const response = await request(app)
      .get('/api/bookings')
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
  });

  it("BOOKING-08: users cannot retrieve another user's booking", async () => {
    const owner = await createAccount();
    const other = await createAccount();

    const event = await createEvent({ availableSeats: 10 });
    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(owner.token))
      .send({ eventId: event.id, quantity: 1 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const response = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set(authHeaders(other.token));

    expect(response.status).toBe(403);
  });

  it("BOOKING-09: users cannot cancel another user's booking", async () => {
    const owner = await createAccount();
    const other = await createAccount();
    const event = await createEvent({ availableSeats: 10 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(owner.token))
      .send({ eventId: event.id, quantity: 1 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const response = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(authHeaders(other.token));

    expect(response.status).toBe(403);
  });

  it('BOOKING-10: unauthenticated users cannot book or access booking history', async () => {
    const event = await createEvent();

    const createResponse = await request(app)
      .post('/api/bookings')
      .send({ eventId: event.id, quantity: 1 });
    expect(createResponse.status).toBe(401);

    const historyResponse = await request(app).get('/api/bookings');
    expect(historyResponse.status).toBe(401);
  });

  it('BOOKING-11: owner can cancel a booking before event start', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 10 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const response = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
  });

  it('BOOKING-12: cancellation restores the correct number of available seats', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 10 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 3 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token));

    expect(await getEventSeats(event.id)).toBe(10);
  });

  it('BOOKING-13: reject cancellation after event start', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() + 60_000), availableSeats: 10 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });
    expect(booking.status).toBe(201);

    await prisma.event.update({
      where: { id: event.id },
      data: { dateTime: new Date(Date.now() - 60_000) },
    });

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const response = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(authHeaders(user.token));

    expect(response.status).toBe(400);
    expect(await getEventSeats(event.id)).toBe(9);
  });

  it('BOOKING-14: reject cancellation of an already cancelled booking', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 10 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const first = await request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token));
    const second = await request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token));

    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
  });

  it('BOOKING-15: cancellation cannot restore seats more than once', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 5 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token));
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token));

    expect(await getEventSeats(event.id)).toBe(5);
  });

  it('BOOKING-16: concurrent bookings never oversell', async () => {
    const users = await Promise.all([createAccount(), createAccount(), createAccount()]);
    const event = await createEvent({ availableSeats: 1 });

    const responses = await Promise.all(users.map((user) => request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 })));

    expect(responses.filter((response) => response.status === 201)).toHaveLength(1);
    expect(await getEventSeats(event.id)).toBe(0);
  });

  it('BOOKING-17: failed booking leaves seats unchanged', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 2 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 3 });

    expect(response.status).toBe(400);
    expect(await getEventSeats(event.id)).toBe(2);
  });

  it('BOOKING-18: booking creation and seat deduction are atomic', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 5 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });

    expect(response.status).toBe(201);
    expect(await getEventSeats(event.id)).toBe(3);
  });

  it('BOOKING-19: cancellation and seat restoration are atomic', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 5 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const response = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
    expect(await getEventSeats(event.id)).toBe(5);
  });

  it('BOOKING-CLOSE-01: booking is allowed before event start', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() + 60_000) });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });

    expect(response.status).toBe(201);
  });

  it('BOOKING-CLOSE-02: booking is rejected when event start time has arrived', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() - 1) });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1, clientNow: new Date(Date.now() + 10_000).toISOString() });

    expect(response.status).toBe(400);
  });

  it('BOOKING-CLOSE-03: booking is rejected after event start', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() - 60_000) });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });

    expect(response.status).toBe(400);
  });

  it('BOOKING-SOLD-01: rejects booking when available seats are zero', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 0 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });

    expect(response.status).toBe(409);
  });

  it('BOOKING-SOLD-02: allows booking exactly the remaining seats and reaches sold out', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 2 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });

    expect(response.status).toBe(201);
    expect(await getEventSeats(event.id)).toBe(0);
  });

  it('BOOKING-SOLD-03: rejects subsequent bookings after sold out', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 1 });

    const first = await request(app).post('/api/bookings').set(authHeaders(user.token)).send({ eventId: event.id, quantity: 1 });
    const second = await request(app).post('/api/bookings').set(authHeaders(user.token)).send({ eventId: event.id, quantity: 1 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(await getEventSeats(event.id)).toBe(0);
  });

  it('BOOKING-SOLD-04: failed booking leaves sold-out availability unchanged', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 1 });

    await request(app).post('/api/bookings').set(authHeaders(user.token)).send({ eventId: event.id, quantity: 1 });
    const failed = await request(app).post('/api/bookings').set(authHeaders(user.token)).send({ eventId: event.id, quantity: 1 });

    expect(failed.status).toBe(409);
    expect(await getEventSeats(event.id)).toBe(0);
  });

  it('BOOKING-SOLD-05: valid cancellation restores seats and makes event bookable again', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 1 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id ?? '00000000-0000-0000-0000-000000000000');
    const cancellation = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(authHeaders(user.token));
    expect(cancellation.status).toBe(200);

    expect(await getEventSeats(event.id)).toBe(1);

    const secondBooking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 });
    expect(secondBooking.status).toBe(201);
  });

  it('BOOKING-CONCURRENT-01: competing users for one final seat allow at most one success', async () => {
    const users = await Promise.all([createAccount(), createAccount(), createAccount()]);
    const event = await createEvent({ availableSeats: 1 });

    const responses = await Promise.all(users.map((user) => request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 1 })));

    const successCount = responses.filter((response) => response.status === 201).length;
    const seats = await getEventSeats(event.id);

    expect(successCount).toBeLessThanOrEqual(1);
    expect(seats).toBeGreaterThanOrEqual(0);
    expect(seats).toBe(0);
  });

  it('BOOKING-REG-01: simultaneous cancellation restores seats exactly once', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 5 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id);
    const [first, second] = await Promise.all([
      request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token)),
      request(app).post(`/api/bookings/${bookingId}/cancel`).set(authHeaders(user.token)),
    ]);

    expect(first.status).not.toBe(second.status);
    expect([first.status, second.status].sort()).toEqual([200, 400]);
    expect(await getEventSeats(event.id)).toBe(5);
  });

  it('BOOKING-REG-02: failure after seat deduction rolls back booking and inventory', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 5 });

    await testPool.query(`
      CREATE OR REPLACE FUNCTION fail_booking_insert()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'deterministic booking insert failure';
      END;
      $$
    `);
    await testPool.query(`
      CREATE TRIGGER fail_booking_insert_trigger
      BEFORE INSERT ON "bookings"
      FOR EACH ROW EXECUTE FUNCTION fail_booking_insert()
    `);

    try {
      const response = await request(app)
        .post('/api/bookings')
        .set(authHeaders(user.token))
        .send({ eventId: event.id, quantity: 2 });

      expect(response.status).toBe(500);
      expect(await getEventSeats(event.id)).toBe(5);
      const persisted = await testPool.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM "bookings"',
      );
      expect(persisted.rows[0]?.count).toBe('0');
    } finally {
      await testPool.query('DROP TRIGGER IF EXISTS fail_booking_insert_trigger ON "bookings"');
      await testPool.query('DROP FUNCTION IF EXISTS fail_booking_insert()');
    }
  });

  it('BOOKING-REG-03: cancellation failure rolls back status and seat restoration', async () => {
    const user = await createAccount();
    const event = await createEvent({ availableSeats: 5 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id);
    await testPool.query(`
      CREATE OR REPLACE FUNCTION fail_cancel_update()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.status = 'CANCELLED' THEN
          RAISE EXCEPTION 'deterministic cancellation failure';
        END IF;
        RETURN NEW;
      END;
      $$
    `);
    await testPool.query(`
      CREATE TRIGGER fail_cancel_update_trigger
      BEFORE UPDATE ON "bookings"
      FOR EACH ROW EXECUTE FUNCTION fail_cancel_update()
    `);

    try {
      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set(authHeaders(user.token));

      expect(response.status).toBe(500);
      expect(await getEventSeats(event.id)).toBe(3);
      const persisted = await testPool.query<{ status: string }>(
        'SELECT status::text AS status FROM "bookings" WHERE "id" = $1',
        [bookingId],
      );
      expect(persisted.rows[0]?.status).toBe('CONFIRMED');
    } finally {
      await testPool.query('DROP TRIGGER IF EXISTS fail_cancel_update_trigger ON "bookings"');
      await testPool.query('DROP FUNCTION IF EXISTS fail_cancel_update()');
    }
  });

  it('BOOKING-REG-04: lock wait prevents cancellation after event start', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() + 60_000), availableSeats: 5 });

    const booking = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 2 });
    expect(booking.status).toBe(201);

    const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id);
    const client = await testPool.connect();
    await client.query('BEGIN');
    await client.query('SELECT "id" FROM "events" WHERE "id" = $1 FOR UPDATE', [event.id]);
    await client.query('UPDATE "events" SET "dateTime" = clock_timestamp() - interval \'1 second\' WHERE "id" = $1', [event.id]);

    try {
      const cancellationPromise = (async () => request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set(authHeaders(user.token)))();

      let waitedForEventLock = false;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const waiting = await testPool.query<{ waiting: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM pg_stat_activity
             WHERE wait_event_type = 'Lock'
               AND query LIKE '%FROM "events"%'
           ) AS waiting`,
        );
        if (waiting.rows[0]?.waiting) {
          waitedForEventLock = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      expect(waitedForEventLock).toBe(true);
      await client.query('COMMIT');

      const cancellation = await cancellationPromise;
      expect(cancellation.status).toBe(400);
      expect(await getEventSeats(event.id)).toBe(3);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  });

  it('BOOKING-REG-04A: lock wait prevents booking after event start', async () => {
    const user = await createAccount();
    const event = await createEvent({ dateTime: new Date(Date.now() + 60_000), availableSeats: 5 });
    const client = await testPool.connect();

    await client.query('BEGIN');
    await client.query('SELECT "id" FROM "events" WHERE "id" = $1 FOR UPDATE', [event.id]);
    await client.query('UPDATE "events" SET "dateTime" = clock_timestamp() - interval \'1 second\' WHERE "id" = $1', [event.id]);

    try {
      const bookingPromise = (async () => request(app)
        .post('/api/bookings')
        .set(authHeaders(user.token))
        .send({ eventId: event.id, quantity: 1 }))();

      let waitedForEventLock = false;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const waiting = await testPool.query<{ waiting: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM pg_stat_activity
             WHERE wait_event_type = 'Lock'
               AND query LIKE '%FROM "events"%'
           ) AS waiting`,
        );
        if (waiting.rows[0]?.waiting) {
          waitedForEventLock = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      expect(waitedForEventLock).toBe(true);
      await client.query('COMMIT');
      const booking = await bookingPromise;
      expect(booking.status).toBe(400);
      expect(await getEventSeats(event.id)).toBe(5);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  });

  it('BOOKING-REG-04B: booking snapshot follows the price selected after the event lock', async () => {
    const user = await createAccount();
    const event = await createEvent({ ticketPrice: 19.99, availableSeats: 5 });
    const client = await testPool.connect();

    await client.query('BEGIN');
    await client.query('SELECT "id" FROM "events" WHERE "id" = $1 FOR UPDATE', [event.id]);
    await client.query('UPDATE "events" SET "ticketPrice" = 99.99 WHERE "id" = $1', [event.id]);

    try {
      const bookingPromise = (async () => request(app)
        .post('/api/bookings')
        .set(authHeaders(user.token))
        .send({ eventId: event.id, quantity: 2 }))();

      let waitedForEventLock = false;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const waiting = await testPool.query<{ waiting: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM pg_stat_activity
             WHERE wait_event_type = 'Lock'
               AND query LIKE '%FROM "events"%'
           ) AS waiting`,
        );
        if (waiting.rows[0]?.waiting) {
          waitedForEventLock = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      expect(waitedForEventLock).toBe(true);
      await client.query('COMMIT');
      const booking = await bookingPromise;
      expect(booking.status).toBe(201);

      const bookingId = String((booking.body as { booking?: { id?: string } }).booking?.id);
      const persisted = await testPool.query<{ priceSnapshot: number | string; totalPrice: number | string }>(
        'SELECT "priceSnapshot", "totalPrice" FROM "bookings" WHERE "id" = $1',
        [bookingId],
      );
      expect(String(persisted.rows[0]?.priceSnapshot)).toBe('99.99');
      expect(String(persisted.rows[0]?.totalPrice)).toBe('199.98');
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  });

  it('BOOKING-REG-05: booking total and price snapshots are exact decimals', async () => {
    const user = await createAccount();
    const event = await createEvent({ ticketPrice: 19.99, availableSeats: 10 });

    const response = await request(app)
      .post('/api/bookings')
      .set(authHeaders(user.token))
      .send({ eventId: event.id, quantity: 3 });

    expect(response.status).toBe(201);
    const bookingId = String((response.body as { booking?: { id?: string } }).booking?.id);
    const persisted = await testPool.query<{ priceSnapshot: number | string; totalPrice: number | string }>(
      'SELECT "priceSnapshot", "totalPrice" FROM "bookings" WHERE "id" = $1',
      [bookingId],
    );
    expect(String(persisted.rows[0]?.priceSnapshot)).toBe('19.99');
    expect(String(persisted.rows[0]?.totalPrice)).toBe('59.97');
  });

  it('BOOKING-REG-06: event, booking, and cancellation timestamps are timestamptz', async () => {
    const columnTypes = await testPool.query<{ tableName: string; columnName: string; dataType: string }>(
      `SELECT table_name AS "tableName", column_name AS "columnName", data_type AS "dataType"
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ((table_name = 'events' AND column_name = 'dateTime')
           OR (table_name = 'bookings' AND column_name IN ('createdAt', 'cancelledAt')))`,
    );

    expect(columnTypes.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ tableName: 'events', columnName: 'dateTime', dataType: 'timestamp with time zone' }),
      expect.objectContaining({ tableName: 'bookings', columnName: 'createdAt', dataType: 'timestamp with time zone' }),
      expect.objectContaining({ tableName: 'bookings', columnName: 'cancelledAt', dataType: 'timestamp with time zone' }),
    ]));
  });

  it('BOOKING-REG-07: monetary columns use NUMERIC instead of floating-point types', async () => {
    const types = await testPool.query<{ tableName: string; columnName: string; dataType: string }>(
      `SELECT table_name AS "tableName", column_name AS "columnName", data_type AS "dataType"
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ((table_name = 'events' AND column_name = 'ticketPrice')
           OR (table_name = 'bookings' AND column_name IN ('priceSnapshot', 'totalPrice')))`,
    );

    expect(types.rows).toHaveLength(3);
    for (const type of types.rows) {
      expect(type.dataType).toBe('numeric');
    }
  });

  it('BOOKING-REG-06A: equivalent timestamp offsets preserve the same PostgreSQL instant', async () => {
    const offsetInstant = '2026-12-14T10:00:00+05:30';
    const utcInstant = '2026-12-14T04:30:00Z';

    await testPool.query(`
      INSERT INTO "events"
        ("id", "eventCode", "name", "venue", "category", "dateTime", "ticketPrice", "availableSeats", "createdAt", "updatedAt")
      VALUES
        ('tz-offset-test', 'TZ-OFFSET', 'Timezone Offset Event', 'Test Venue', 'Technology', $1::timestamptz, 100, 10, clock_timestamp(), clock_timestamp()),
        ('tz-utc-test', 'TZ-UTC', 'Timezone UTC Event', 'Test Venue', 'Technology', $2::timestamptz, 100, 10, clock_timestamp(), clock_timestamp())
    `, [offsetInstant, utcInstant]);

    const persisted = await testPool.query<{ id: string; epoch: string }>(
      `SELECT "id", EXTRACT(EPOCH FROM "dateTime")::text AS epoch
       FROM "events"
       WHERE "id" IN ('tz-offset-test', 'tz-utc-test')
       ORDER BY "id"`,
    );

    expect(persisted.rows).toHaveLength(2);
    expect(persisted.rows[0]?.epoch).toBe(persisted.rows[1]?.epoch);
    expect(Number(persisted.rows[0]?.epoch)).toBe(new Date(utcInstant).getTime() / 1000);
  });
});
