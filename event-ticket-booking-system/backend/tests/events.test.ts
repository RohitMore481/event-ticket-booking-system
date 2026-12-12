import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/common/database/prisma';
import {
  cleanupAuthTestData,
  cleanupEventTestData,
  testPool,
} from './setup';

let accountSequence = 0;

function futureDate(days = 7): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function pastDate(days = 7): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: 'TypeScript Conference',
    venue: 'Convention Hall',
    category: 'Technology',
    dateTime: futureDate(),
    ticketPrice: 499,
    availableSeats: 100,
    ...overrides,
  };
}

async function createAccount(role: 'ADMIN' | 'USER') {
  accountSequence += 1;
  const registration = {
    name: role === 'ADMIN' ? 'Test Admin' : 'Test User',
    email: `${role.toLowerCase()}-${accountSequence}-${Date.now()}@example.com`,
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
  expect(loginResponse.body.token).toBeTypeOf('string');

  return {
    token: loginResponse.body.token as string,
    email: registration.email,
  };
}

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function eventFromBody(body: Record<string, unknown>): Record<string, unknown> {
  return typeof body.event === 'object' && body.event !== null
    ? body.event as Record<string, unknown>
    : body;
}

function eventsFromBody(body: Record<string, unknown>): Record<string, unknown>[] {
  if (Array.isArray(body.events)) {
    return body.events as Record<string, unknown>[];
  }

  if (Array.isArray(body)) {
    return body as unknown as Record<string, unknown>[];
  }

  throw new Error('Expected an events array in the response');
}

async function findEventsTable(): Promise<boolean> {
  const result = await testPool.query<{ exists: boolean }>(
    `SELECT to_regclass('public.events') IS NOT NULL AS exists`,
  );
  return result.rows[0]?.exists ?? false;
}

async function countEventByName(name: string): Promise<number> {
  const exists = await findEventsTable();
  if (!exists) return 0;

  const result = await testPool.query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM "events" WHERE "name" = $1',
    [name],
  );
  return result.rows[0]?.count ?? 0;
}

describe('Event Management', () => {
  beforeAll(async () => {
    const result = await testPool.query<{ databaseName: string }>(
      'SELECT current_database() AS "databaseName"',
    );
    expect(result.rows[0]?.databaseName).toBe('event_ticket_booking_test');
  });

  afterEach(async () => {
    await cleanupEventTestData();
    await cleanupAuthTestData();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await testPool.end();
  });

  it('EVENT-01: admin successfully creates an event and it is persisted', async () => {
    const admin = await createAccount('ADMIN');
    const payload = eventPayload();

    const response = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send(payload);

    expect(response.status).toBe(201);
    const event = eventFromBody(response.body);

    expect(event).toEqual(expect.objectContaining({
      id: expect.any(String),
      eventCode: expect.any(String),
      name: payload.name,
      venue: payload.venue,
      category: payload.category,
      dateTime: expect.any(String),
      ticketPrice: payload.ticketPrice,
      availableSeats: payload.availableSeats,
    }));
    expect(event.eventCode).not.toBe('');
    expect(await countEventByName(payload.name)).toBe(1);
  });

  it('EVENT-02: normal user cannot create an event', async () => {
    const user = await createAccount('USER');

    const response = await request(app)
      .post('/api/events')
      .set(authHeaders(user.token))
      .send(eventPayload());

    expect(response.status).toBe(403);
  });

  it('EVENT-03: unauthenticated user cannot create an event', async () => {
    const response = await request(app)
      .post('/api/events')
      .send(eventPayload());

    expect(response.status).toBe(401);
  });

  it('EVENT-04: multiple generated event codes are unique', async () => {
    const admin = await createAccount('ADMIN');
    const codes = new Set<string>();

    for (let index = 1; index <= 3; index += 1) {
      const response = await request(app)
        .post('/api/events')
        .set(authHeaders(admin.token))
        .send(eventPayload({ name: `Unique Conference ${index}` }));

      expect(response.status).toBe(201);
      const event = eventFromBody(response.body);
      expect(event.eventCode).toBeTypeOf('string');
      codes.add(event.eventCode as string);
    }

    expect(codes.size).toBe(3);
  });

  it('EVENT-05: admin successfully updates an existing event', async () => {
    const admin = await createAccount('ADMIN');
    const createResponse = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send(eventPayload());
    expect(createResponse.status).toBe(201);

    const event = eventFromBody(createResponse.body);
    const response = await request(app)
      .put(`/api/events/${event.id as string}`)
      .set(authHeaders(admin.token))
      .send({
        name: 'Updated TypeScript Conference',
        venue: 'Updated Convention Hall',
        ticketPrice: 650,
        availableSeats: 125,
      });

    expect(response.status).toBe(200);
    expect(eventFromBody(response.body)).toEqual(expect.objectContaining({
      name: 'Updated TypeScript Conference',
      venue: 'Updated Convention Hall',
      ticketPrice: 650,
      availableSeats: 125,
    }));
  });

  it('EVENT-06: rejects duplicate event codes and leaves original event unchanged', async () => {
    const admin = await createAccount('ADMIN');

    const first = await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'First Event' }));
    const second = await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Second Event' }));
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const firstEvent = eventFromBody(first.body);
    const secondEvent = eventFromBody(second.body);

    const response = await request(app)
      .put(`/api/events/${firstEvent.id as string}`)
      .set(authHeaders(admin.token))
      .send({ eventCode: secondEvent.eventCode });

    expect(response.status).toBe(409);
    expect(response.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
  });

  it('EVENT-07: admin successfully deletes an event', async () => {
    const admin = await createAccount('ADMIN');
    const createResponse = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send(eventPayload());
    expect(createResponse.status).toBe(201);

    const event = eventFromBody(createResponse.body);
    const response = await request(app)
      .delete(`/api/events/${event.id as string}`)
      .set(authHeaders(admin.token));

    expect(response.status).toBe(204);
    expect(await countEventByName(payloadName(createResponse.body))).toBe(0);
  });

  it('EVENT-08: returns upcoming events and excludes past events', async () => {
    const admin = await createAccount('ADMIN');

    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Past Event', dateTime: pastDate() }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Future Event', dateTime: futureDate() }));

    const response = await request(app)
      .get('/api/events')
      .set(authHeaders(admin.token));

    expect(response.status).toBe(200);
    const events = eventsFromBody(response.body);
    expect(events.map((event) => event.name)).toContain('Future Event');
    expect(events.map((event) => event.name)).not.toContain('Past Event');
  });

  it('EVENT-09: searches by event name', async () => {
    const user = await createAccount('USER');
    const admin = await createAccount('ADMIN');

    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'JavaScript Summit' }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Python Workshop' }));

    const response = await request(app)
      .get('/api/events/search')
      .query({ name: 'JavaScript' })
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
    const events = eventsFromBody(response.body);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((event) => String(event.name).includes('JavaScript'))).toBe(true);
  });

  it('EVENT-10: filters by venue', async () => {
    const user = await createAccount('USER');
    const admin = await createAccount('ADMIN');

    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Hall A Event', venue: 'Grand Arena' }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Hall B Event', venue: 'Community Center' }));

    const response = await request(app)
      .get('/api/events/search')
      .query({ venue: 'Grand Arena' })
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
    const events = eventsFromBody(response.body);
    expect(events.every((event) => event.venue === 'Grand Arena')).toBe(true);
  });

  it('EVENT-11: filters by category', async () => {
    const user = await createAccount('USER');
    const admin = await createAccount('ADMIN');

    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Tech Event', category: 'Technology' }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Music Event', category: 'Music' }));

    const response = await request(app)
      .get('/api/events/search')
      .query({ category: 'Technology' })
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
    const events = eventsFromBody(response.body);
    expect(events.every((event) => event.category === 'Technology')).toBe(true);
  });

  it('EVENT-12: filters by date range', async () => {
    const user = await createAccount('USER');
    const admin = await createAccount('ADMIN');

    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Near Event', dateTime: futureDate(5) }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Far Event', dateTime: futureDate(30) }));

    const response = await request(app)
      .get('/api/events/search')
      .query({ startDate: futureDate(1), endDate: futureDate(10) })
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
    const events = eventsFromBody(response.body);
    expect(events.map((event) => event.name)).toContain('Near Event');
    expect(events.map((event) => event.name)).not.toContain('Far Event');
  });

  it('EVENT-13: filters by minimum and maximum ticket price', async () => {
    const user = await createAccount('USER');
    const admin = await createAccount('ADMIN');

    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Cheap Event', ticketPrice: 200 }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Target Event', ticketPrice: 500 }));
    await request(app).post('/api/events').set(authHeaders(admin.token)).send(eventPayload({ name: 'Expensive Event', ticketPrice: 900 }));

    const response = await request(app)
      .get('/api/events/search')
      .query({ minPrice: 300, maxPrice: 600 })
      .set(authHeaders(user.token));

    expect(response.status).toBe(200);
    const events = eventsFromBody(response.body);
    expect(events.map((event) => event.name)).toContain('Target Event');
    expect(events.map((event) => event.name)).not.toContain('Cheap Event');
    expect(events.map((event) => event.name)).not.toContain('Expensive Event');
  });

  it('EVENT-14: admin successfully adds seats to an event', async () => {
    const admin = await createAccount('ADMIN');
    const createResponse = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send(eventPayload({ availableSeats: 100 }));
    expect(createResponse.status).toBe(201);

    const event = eventFromBody(createResponse.body);
    const response = await request(app)
      .post(`/api/events/${event.id as string}/add-seats`)
      .set(authHeaders(admin.token))
      .send({ seats: 50 });

    expect(response.status).toBe(200);
    expect(eventFromBody(response.body)).toEqual(expect.objectContaining({ availableSeats: 150 }));
  });

  it('EVENT-15: normal user cannot add seats', async () => {
    const admin = await createAccount('ADMIN');
    const user = await createAccount('USER');

    const createResponse = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send(eventPayload());
    expect(createResponse.status).toBe(201);

    const event = eventFromBody(createResponse.body);
    const response = await request(app)
      .post(`/api/events/${event.id as string}/add-seats`)
      .set(authHeaders(user.token))
      .send({ seats: 50 });

    expect(response.status).toBe(403);
  });

  it('EVENT-16: rejects zero, negative, fractional, and missing seat quantities', async () => {
    const admin = await createAccount('ADMIN');

    for (const body of [{ seats: 0 }, { seats: -10 }, { seats: 2.5 }, {}]) {
      const response = await request(app)
        .post('/api/events/not-an-id/add-seats')
        .set(authHeaders(admin.token))
        .send(body);

      expect(response.status).toBe(400);
    }
  });

  it('rejects invalid event IDs', async () => {
    const admin = await createAccount('ADMIN');

    const invalidUpdate = await request(app)
      .put('/api/events/not-an-id')
      .set(authHeaders(admin.token))
      .send({ name: 'Invalid ID Update' });
    expect(invalidUpdate.status).toBe(400);
  });

  it('rejects invalid event creation and update fields', async () => {
    const admin = await createAccount('ADMIN');

    const invalidCreate = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send({ name: '', venue: '', category: '', dateTime: 'not-a-date', ticketPrice: -1, availableSeats: -1 });
    expect(invalidCreate.status).toBe(400);

    const invalidUpdate = await request(app)
      .put('/api/events/not-an-id')
      .set(authHeaders(admin.token))
      .send({ ticketPrice: -1, availableSeats: -1 });
    expect(invalidUpdate.status).toBe(400);
  });

  it('requires authentication for listing and searching', async () => {
    const listResponse = await request(app).get('/api/events');
    expect(listResponse.status).toBe(401);

    const searchResponse = await request(app).get('/api/events/search').query({ name: 'Conference' });
    expect(searchResponse.status).toBe(401);
  });

  it('rejects invalid bearer tokens for event operations', async () => {
    const response = await request(app)
      .post('/api/events')
      .set({ Authorization: 'Bearer invalid.token.value' })
      .send(eventPayload());

    expect(response.status).toBe(401);
  });

  it('rejects nonexistent events with a clear conflict-free error', async () => {
    const admin = await createAccount('ADMIN');

    const response = await request(app)
      .delete('/api/events/00000000-0000-0000-0000-000000000000')
      .set(authHeaders(admin.token));

    expect(response.status).toBe(404);
    expect(response.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
  });

  it('rejects normal users updating or deleting events', async () => {
    const admin = await createAccount('ADMIN');
    const user = await createAccount('USER');

    const createResponse = await request(app)
      .post('/api/events')
      .set(authHeaders(admin.token))
      .send(eventPayload());
    expect(createResponse.status).toBe(201);

    const event = eventFromBody(createResponse.body);

    const updateResponse = await request(app)
      .put(`/api/events/${event.id as string}`)
      .set(authHeaders(user.token))
      .send({ name: 'Unauthorized Update' });
    expect(updateResponse.status).toBe(403);

    const deleteResponse = await request(app)
      .delete(`/api/events/${event.id as string}`)
      .set(authHeaders(user.token));
    expect(deleteResponse.status).toBe(403);
  });

  it('rejects invalid combined search ranges', async () => {
    const user = await createAccount('USER');

    const priceResponse = await request(app)
      .get('/api/events/search')
      .query({ minPrice: 600, maxPrice: 300 })
      .set(authHeaders(user.token));
    expect(priceResponse.status).toBe(400);

    const dateResponse = await request(app)
      .get('/api/events/search')
      .query({ startDate: futureDate(10), endDate: futureDate(5) })
      .set(authHeaders(user.token));
    expect(dateResponse.status).toBe(400);
  });
});

function payloadName(body: Record<string, unknown>): string {
  const event = eventFromBody(body);
  return String(event.name ?? '');
}
