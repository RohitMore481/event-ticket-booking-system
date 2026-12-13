import bcrypt from 'bcrypt';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { cleanupAuthTestData, findEmailTables, testPool } from './setup';
import { getJwtConfig } from '../src/modules/auth/auth.service';

const validRegistration = {
  name: 'Ada Lovelace',
  email: 'ada.lovelace@example.com',
  password: 'SecurePass123!',
};

function expirationSeconds(value: string): number {
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(value);
  if (!match) {
    throw new Error('Unsupported JWT expiration format');
  }

  const amount = match[1];
  const unit = match[2];
  if (!amount || !unit) {
    throw new Error('Unsupported JWT expiration format');
  }

  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return Number(amount) * (multipliers[unit] ?? 0);
}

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

  it('AUTH-01: registers a valid user and persists a bcrypt hash in PostgreSQL', async () => {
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
    let storedHash: string | undefined;

    for (const tableName of emailTables) {
      const quotedTable = `"${tableName.replaceAll('"', '""')}"`;
      const result = await testPool.query<{ count: number; passwordHash: string }>(
        `SELECT COUNT(*)::int AS count, MIN("passwordHash") AS "passwordHash"
         FROM ${quotedTable} WHERE "email" = $1`,
        [validRegistration.email],
      );
      persistedUserCount += result.rows[0]?.count ?? 0;
      storedHash = result.rows[0]?.passwordHash;
    }

    expect(persistedUserCount).toBe(1);
    expect(storedHash).toBeTypeOf('string');
    expect(storedHash).not.toBe(validRegistration.password);
    expect(storedHash).toMatch(/^\$2[aby]\$/);

    const passwordMatches = await bcrypt.compare(validRegistration.password, storedHash as string);
    expect(passwordMatches).toBe(true);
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

  it('AUTH-04: logs in valid credentials and returns a valid HS256 JWT', async () => {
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

    const decodedHeader = jwt.decode(response.body.token as string, { complete: true })?.header;
    expect(decodedHeader?.alg).toBe('HS256');

    const payload = jwt.verify(response.body.token as string, secret as string, {
      algorithms: ['HS256'],
    }) as JwtPayload;

    expect(payload.sub).toBeDefined();
    expect(payload.email).toBe(validRegistration.email);
    expect(payload.iat).toBeTypeOf('number');
    expect(payload.exp).toBeTypeOf('number');

    const expiresIn = process.env.JWT_EXPIRES_IN ?? '1h';
    expect((payload.exp as number) - (payload.iat as number)).toBe(expirationSeconds(expiresIn));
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

  it('rejects an expired JWT for a protected endpoint', async () => {
    const secret = process.env.JWT_SECRET;
    expect(secret).toBeTruthy();

    const expiredToken = jwt.sign(
      { sub: '00000000-0000-0000-0000-000000000000', email: 'expired@example.com' },
      secret as string,
      { algorithm: 'HS256', expiresIn: -1 },
    );

    const response = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Invalid or expired token');
  });

  it('rejects missing, placeholder, weak, and invalid JWT configuration', () => {
    const originalSecret = process.env.JWT_SECRET;
    const originalExpiresIn = process.env.JWT_EXPIRES_IN;

    try {
      delete process.env.JWT_SECRET;
      expect(() => getJwtConfig()).toThrow('JWT_SECRET is required');

      process.env.JWT_SECRET = 'replace-with-a-long-random-secret';
      process.env.JWT_EXPIRES_IN = '1h';
      expect(() => getJwtConfig()).toThrow('known placeholder');

      process.env.JWT_SECRET = 'too-short';
      expect(() => getJwtConfig()).toThrow('at least 32 characters');

      process.env.JWT_SECRET = 'a'.repeat(32);
      process.env.JWT_EXPIRES_IN = 'invalid';
      expect(() => getJwtConfig()).toThrow('supported duration');
    } finally {
      if (originalSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = originalSecret;

      if (originalExpiresIn === undefined) delete process.env.JWT_EXPIRES_IN;
      else process.env.JWT_EXPIRES_IN = originalExpiresIn;
    }
  });
});
