import crypto from 'node:crypto';
import { getSessionSecret } from './env';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export function generateId(prefix?: string): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id}` : id;
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const n = Number.parseInt(parts[1], 10);
  const r = Number.parseInt(parts[2], 10);
  const p = Number.parseInt(parts[3], 10);
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) return false;

  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, expected.length, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Cria token assinado com HMAC-SHA256 para recuperação de senha: `<nonce>.<expiresUnix>.<sig>`
 */
export function createSignedResetToken(
  userId: string,
  ttlSeconds = 1800
): {
  token: string;
  tokenHash: string;
  expiresAt: string;
} {
  const nonce = crypto.randomBytes(24).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${nonce}.${exp}.${userId}`;
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload, 'utf8').digest('base64url');
  const token = `${nonce}.${exp}.${sig}`;
  return {
    token,
    tokenHash: sha256Hex(token),
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySignedResetTokenFormat(token: string, userId: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  const exp = Number.parseInt(expStr, 10);
  if (!nonce || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const payload = `${nonce}.${exp}.${userId}`;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload, 'utf8').digest('base64url');
  return safeEqualString(sig, expectedSig);
}

export function generateOrderCode(): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `LP-${year}-${rand}`;
}
