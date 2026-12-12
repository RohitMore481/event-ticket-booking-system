import jwt, { type JwtPayload } from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { cleanupAuthTestData, findEmailTables, testPool } from './setup';

const validRegistration = {
  name: 'Ada Lovelace',
  email: 'ada.lovelace@example.com',
  password: 'SecurePass123!',
};

describe('Authentication', () => {
  beforeAll(async () => {
    const result = await testPool.query<{ databaseName: string }>(
      'SELECT current_database() AS "databaseName"',
    );

    expect(result.rows[0]?.databaseName).toBe('event_ticket_booking_test');
  });

  afterEach(async () => {
    await cleanupAuthTestData();
  });

  afterAll(async () => {
    await testPool.end();
  });

  it('AUTH-01: registers a valid user and persists it in PostgreSQL', async () => {
    const response = await request(app).post('/api/auth/register').send(validRegistration);

    expect(response.status).toBe(201);
    expect(response.body).toEqual(expect.objectContaining({
      user: expect.objectContaining({
        id: expect.any(String),
        name: validRegistration.name,
        email: validRegistration.email,
      }),
    }));
    expect(response.body.user).not.toHaveProperty('password');
    expect(response.body.user).not.toHaveProperty('passwordHash');

    const emailTables = await findEmailTables();
    expect(emailTables.length).toBeGreaterThan(0);

    let persistedUserCount = 0;
    for (const tableName of emailTables) {
      const quotedTable = `"${tableName.replaceAll('"', '""')}"`;
      const result = await testPool.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM ${quotedTable} WHERE "email" = $1`,
        [validRegistration.email],
      );
      persistedUserCount += result.rows[0]?.count ?? 0;
    }

    expect(persistedUserCount).toBe(1);
  });

  it('AUTH-02: rejects duplicate email registration', async () => {
    await request(app).post('/api/auth/register').send(validRegistration);

    const response = await request(app).post('/api/auth/register').send(validRegistration);

    expect(response.status).toBe(409);
    expect(response.body).toEqual(expect.objectContaining({
      error: expect.any(String),
    }));
  });

  it('AUTH-03: rejects missing fields, malformed email, and weak passwords', async () => {
    const missingFields = await request(app).post('/api/auth/register').send({
      email: 'missing@example.com',
    });

    expect(missingFields.status).toBe(400);
    expect(missingFields.body).toEqual(expect.objectContaining({
      error: 'Validation failed',
      details: expect.any(Array),
    }));

    const malformedEmail = await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'not-an-email',
      password: 'SecurePass123!',
    });

    expect(malformedEmail.status).toBe(400);
    expect(malformedEmail.body).toEqual(expect.objectContaining({
      error: 'Validation failed',
      details: expect.any(Array),
    }));

    const weakPassword = await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ada.weak@example.com',
      password: 'weak',
    });

    expect(weakPassword.status).toBe(400);
    expect(weakPassword.body).toEqual(expect.objectContaining({
      error: 'Validation failed',
      details: expect.any(Array),
    }));
  });

  it('AUTH-04: logs in valid credentials and returns a valid signed JWT', async () => {
    await request(app).post('/api/auth/register').send(validRegistration);

    const response = await request(app).post('/api/auth/login').send({
      email: validRegistration.email,
      password: validRegistration.password,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(expect.objectContaining({
      token: expect.any(String),
    }));

    const secret = process.env.JWT_SECRET;
    expect(secret).toBeTruthy();

    const payload = jwt.verify(response.body.token as string, secret as string) as JwtPayload;

    expect(payload.sub).toBeDefined();
    expect(payload.email).toBe(validRegistration.email);
    expect(payload.iat).toBeTypeOf('number');
    expect(payload.exp).toBeTypeOf('number');
  });

  it('AUTH-05: rejects login with an incorrect password', async () => {
    await request(app).post('/api/auth/register').send(validRegistration);

    const response = await request(app).post('/api/auth/login').send({
      email: validRegistration.email,
      password: 'IncorrectPass123!',
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual(expect.objectContaining({
      error: expect.any(String),
    }));
  });
});
