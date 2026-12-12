import type { Request, Response } from 'express';
import {
  DuplicateEmailError,
  InvalidCredentialsError,
  loginUser,
  registerUser,
} from './auth.service';
import { loginSchema, registerSchema } from './validators/auth.validators';

export async function register(request: Request, response: Response): Promise<void> {
  const result = registerSchema.safeParse(request.body);

  if (!result.success) {
    response.status(400).json({
      error: 'Validation failed',
      details: result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const user = await registerUser(result.data);
    response.status(201).json({ user });
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      response.status(409).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function login(request: Request, response: Response): Promise<void> {
  const result = loginSchema.safeParse(request.body);

  if (!result.success) {
    response.status(400).json({
      error: 'Validation failed',
      details: result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const loginResult = await loginUser(result.data);
    response.status(200).json(loginResult);
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      response.status(401).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}
