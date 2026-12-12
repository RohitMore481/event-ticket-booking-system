import type { NextFunction, Request, Response } from 'express';
import type { JwtPayload } from 'jsonwebtoken';
import { prisma } from '../database/prisma';
import { verifyAuthToken } from '../../modules/auth/jwt.config';

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    role: string;
  };
}

export async function authenticate(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const authorization = request.header('authorization');

  if (!authorization?.startsWith('Bearer ')) {
    response.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = verifyAuthToken(authorization.slice(7));

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      response.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true },
    });

    if (!user) {
      response.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    (request as AuthenticatedRequest).authUser = user;
    next();
  } catch {
    response.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireAdmin(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const authRequest = request as AuthenticatedRequest;

  if (authRequest.authUser?.role !== 'ADMIN') {
    response.status(403).json({ error: 'Admin access required' });
    return;
  }

  next();
}
