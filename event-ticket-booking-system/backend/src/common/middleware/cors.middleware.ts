import type { NextFunction, Request, Response } from 'express';

const METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const HEADERS = 'Authorization, Content-Type';

function getAllowedOrigins(): Set<string> {
  const configured = process.env.FRONTEND_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean) ?? [];
  const defaults = ['http://localhost:5173', 'http://127.0.0.1:5173'];
  return new Set([...defaults, ...configured]);
}

export function corsMiddleware(request: Request, response: Response, next: NextFunction): void {
  const origin = request.header('origin');

  if (!origin) {
    next();
    return;
  }

  if (!getAllowedOrigins().has(origin)) {
    response.status(403).json({ error: 'Origin not allowed' });
    return;
  }

  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Vary', 'Origin');

  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', METHODS);
    response.setHeader('Access-Control-Allow-Headers', HEADERS);
    response.setHeader('Access-Control-Max-Age', '600');
    response.status(204).end();
    return;
  }

  next();
}
