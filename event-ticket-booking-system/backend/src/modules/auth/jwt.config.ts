import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';

const PLACEHOLDER_SECRETS = new Set([
  'replace-with-a-long-random-secret',
  'change-me',
  'dev-secret',
  'your-secret-key',
  'generate_a_random_secret_with_openssl_rand_hex_32',
]);

export interface JwtConfig {
  secret: string;
  expiresIn: SignOptions['expiresIn'];
}

export function getJwtConfig(): JwtConfig {
  const secret = process.env.JWT_SECRET?.trim();
  const expiresIn = process.env.JWT_EXPIRES_IN?.trim();

  if (!secret) {
    throw new Error('JWT_SECRET is required');
  }

  if (secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }

  if (PLACEHOLDER_SECRETS.has(secret.toLowerCase())) {
    throw new Error('JWT_SECRET uses a known placeholder value');
  }

  if (!expiresIn) {
    throw new Error('JWT_EXPIRES_IN is required');
  }

  if (!/^([1-9]\d*)(s|m|h|d)$/.test(expiresIn)) {
    throw new Error('JWT_EXPIRES_IN must use a supported duration such as 1h');
  }

  return {
    secret,
    expiresIn: expiresIn as SignOptions['expiresIn'],
  };
}

export function signAuthToken(payload: JwtPayload): string {
  const { secret, expiresIn } = getJwtConfig();

  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn,
  });
}

export function verifyAuthToken(token: string): JwtPayload | string {
  const { secret } = getJwtConfig();

  return jwt.verify(token, secret, {
    algorithms: ['HS256'],
  });
}
