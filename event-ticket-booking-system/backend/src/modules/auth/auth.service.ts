import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { prisma } from '../../common/database/prisma';
import type { LoginInput, RegisterInput } from './validators/auth.validators';

export class DuplicateEmailError extends Error {
  constructor() {
    super('Email already registered');
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password');
  }
}

function getJwtConfig(): { secret: string; expiresIn: SignOptions['expiresIn'] } {
  const secret = process.env.JWT_SECRET;
  const expiresIn = process.env.JWT_EXPIRES_IN;

  if (!secret) {
    throw new Error('JWT_SECRET is required');
  }
  if (!expiresIn) {
    throw new Error('JWT_EXPIRES_IN is required');
  }

  return { secret, expiresIn: expiresIn as SignOptions['expiresIn'] };
}

export async function registerUser(input: RegisterInput) {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existingUser) {
    throw new DuplicateEmailError();
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  try {
    return await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      throw new DuplicateEmailError();
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw new InvalidCredentialsError();
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);

  if (!passwordMatches) {
    throw new InvalidCredentialsError();
  }

  const { secret, expiresIn } = getJwtConfig();
  const token = jwt.sign(
    { sub: user.id, email: user.email },
    secret,
    { expiresIn },
  );

  return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}
