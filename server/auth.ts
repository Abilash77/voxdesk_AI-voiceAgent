import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface CachedJwks {
  keys: Array<{ kid: string; n: string; e: string; kty: string; alg?: string; use?: string }>;
  expiresAt: number;
}

let jwksCache: CachedJwks | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    cachedProjectId = String(raw.projectId || '');
    return cachedProjectId;
  } catch {
    return process.env.FIREBASE_PROJECT_ID || '';
  }
}

async function fetchJwks(): Promise<CachedJwks['keys']> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) {
    return jwksCache.keys;
  }
  const resp = await fetch(JWKS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }
  const data = (await resp.json()) as { keys: CachedJwks['keys'] };
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) : 1800;

  jwksCache = {
    keys: data.keys || [],
    expiresAt: Date.now() + maxAgeSec * 1000,
  };
  return jwksCache.keys;
}

export interface VerifiedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

/**
 * Verifies a Firebase ID token (RS256) against Google's public securetoken JWKS.
 * Requires no IAM or service-account credentials.
 */
export async function verifyFirebaseIdToken(token: string | undefined): Promise<VerifiedUser | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { alg?: string; kid?: string };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      iat?: number;
      sub?: string;
      user_id?: string;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;

    const projectId = getFirebaseProjectId();
    const nowSec = Math.floor(Date.now() / 1000);
    if (!projectId) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (payload.iat && payload.iat > nowSec + 300) return null;

    const uid = payload.sub || payload.user_id;
    if (!uid || uid.length > 128) return null;

    const keys = await fetchJwks();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      // Force refresh once in case keys rotated
      jwksCache = null;
      const freshKeys = await fetchJwks();
      const freshJwk = freshKeys.find((k) => k.kid === header.kid);
      if (!freshJwk) return null;
      const publicKey = crypto.createPublicKey({ key: freshJwk as crypto.JsonWebKey, format: 'jwk' });
      const valid = crypto.verify(
        'RSA-SHA256',
        Buffer.from(`${headerB64}.${payloadB64}`),
        publicKey,
        Buffer.from(signatureB64, 'base64url')
      );
      if (!valid) return null;
    } else {
      const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
      const valid = crypto.verify(
        'RSA-SHA256',
        Buffer.from(`${headerB64}.${payloadB64}`),
        publicKey,
        Buffer.from(signatureB64, 'base64url')
      );
      if (!valid) return null;
    }

    return {
      uid,
      email: payload.email,
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}
