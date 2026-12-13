import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';

const originalOrigins = process.env.FRONTEND_ORIGINS;

beforeAll(() => {
  process.env.FRONTEND_ORIGINS = 'http://localhost:5173,https://tickets.example.com';
});

afterAll(() => {
  if (originalOrigins === undefined) delete process.env.FRONTEND_ORIGINS;
  else process.env.FRONTEND_ORIGINS = originalOrigins;
});

describe('CORS configuration', () => {
  it('allows an approved origin and preflight OPTIONS before authentication', async () => {
    const response = await request(app)
      .options('/api/events')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Authorization, Content-Type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-allow-methods']).toContain('GET');
    expect(response.headers['access-control-allow-methods']).toContain('POST');
    expect(response.headers['access-control-allow-headers']).toContain('Authorization');
    expect(response.headers['access-control-allow-headers']).toContain('Content-Type');
  });

  it('rejects an unapproved origin', async () => {
    const response = await request(app)
      .get('/api/events')
      .set('Origin', 'https://evil.example.com');

    expect(response.status).toBe(403);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows an authorized protected request after successful preflight', async () => {
    const response = await request(app)
      .get('/api/events')
      .set('Origin', 'https://tickets.example.com')
      .set('Authorization', 'Bearer invalid-token');

    expect(response.status).toBe(401);
    expect(response.headers['access-control-allow-origin']).toBe('https://tickets.example.com');
  });
});
