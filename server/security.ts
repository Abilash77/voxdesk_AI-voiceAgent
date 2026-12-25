import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import http from 'http';
import https from 'https';
import type express from 'express';
import { stateStore } from './store';

// Ephemeral in-memory signing secret (overridden by env var in production)
const WIDGET_SECRET =
  process.env.WIDGET_SIGNING_SECRET && process.env.WIDGET_SIGNING_SECRET.length >= 16
    ? process.env.WIDGET_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

// -----------------------------------------------------------------------------
// 1. Sliding-Window Rate Limiter (Memory-bounded)
// -----------------------------------------------------------------------------
interface Bucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  let bucket = rateBuckets.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    rateBuckets.set(key, bucket);
  }
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  bucket.timestamps.push(now);

  // Periodic cleanup to keep memory bounded
  if (rateBuckets.size > 5000) {
    for (const [k, b] of rateBuckets.entries()) {
      if (b.timestamps.every((t) => t <= cutoff)) rateBuckets.delete(k);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function createRateLimitMiddleware(scope: string, maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const result = checkRateLimit(`${scope}:${ip}`, maxRequests, windowMs);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded. Please retry in ${result.retryAfterSec}s.`,
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  };
}

// -----------------------------------------------------------------------------
// 2. Async Mutex Lock (Prevents booking & order-mutation race conditions)
// -----------------------------------------------------------------------------
const activeLocks = new Map<string, Promise<unknown>>();

export async function withResourceLock<T>(resourceKey: string, fn: () => Promise<T> | T): Promise<T> {
  const previous = activeLocks.get(resourceKey) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => gate);
  activeLocks.set(resourceKey, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (activeLocks.get(resourceKey) === chained) {
      activeLocks.delete(resourceKey);
    }
  }
}

// -----------------------------------------------------------------------------
// 3. DNS-Rebinding-Safe SSRF Guard & Pinned HTTP/HTTPS Fetcher
// -----------------------------------------------------------------------------
export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const p = clean.split('.').map(Number);
    if (p.length !== 4 || p.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    if (p[0] === 0 || p[0] === 10 || p[0] === 127) return true;
    if (p[0] === 169 && p[1] === 254) return true; // link-local / cloud metadata
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true; // CGNAT
    if (p[0] === 198 && (p[1] === 18 || p[1] === 19)) return true;
    if (p[0] >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (
      norm === '::' ||
      norm === '::1' ||
      norm.startsWith('fc') ||
      norm.startsWith('fd') ||
      norm.startsWith('fe8') ||
      norm.startsWith('fe9') ||
      norm.startsWith('fea') ||
      norm.startsWith('feb') ||
      norm.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export async function validateSafePublicUrl(rawUrl: string): Promise<{ url: URL; pinnedIp: string; family: 4 | 6 }> {
  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }
  const hostLower = target.hostname.toLowerCase();
  if (hostLower === 'localhost' || hostLower.endsWith('.local') || hostLower.endsWith('.internal')) {
    throw new Error('Blocked local or internal hostname.');
  }
  // Literal IP check
  if (net.isIP(target.hostname)) {
    if (isPrivateOrReservedIp(target.hostname)) {
      throw new Error('Blocked URL targeting a private or reserved IP address.');
    }
    return { url: target, pinnedIp: target.hostname, family: net.isIPv6(target.hostname) ? 6 : 4 };
  }
  const records = await dns.lookup(target.hostname, { all: true });
  if (!records.length) throw new Error('Unable to resolve hostname.');
  if (records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error('Blocked URL resolving to a private, loopback, or metadata IP address.');
  }
  const chosen = records[0];
  return { url: target, pinnedIp: chosen.address, family: chosen.family === 6 ? 6 : 4 };
}

/**
 * Performs an HTTP(S) GET pinned strictly to the validated IP to defeat DNS rebinding,
 * refuses redirects (3xx), caps body size to 200KB, and times out after 8 seconds.
 */
export async function safePublicGet(rawUrl: string, maxBytes = 200_000, timeoutMs = 8000): Promise<{ status: number; body: string; finalUrl: string }> {
  const { url, pinnedIp, family } = await validateSafePublicUrl(rawUrl);
  const lib = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        timeout: timeoutMs,
        headers: {
          Host: url.host,
          'User-Agent': 'VoxDesk-SafeFetcher/1.0',
          Accept: 'text/html,text/plain,application/json;q=0.9',
        },
        // Pin DNS resolution to prevent TOCTOU / DNS rebinding attacks
        lookup: (_hostname, _opts, cb) => {
          cb(null, pinnedIp, family);
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400) {
          res.resume();
          reject(new Error('Redirects are blocked for security. Please supply the final destination URL directly.'));
          return;
        }
        const chunks: Buffer[] = [];
        let received = 0;
        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (received <= maxBytes) {
            chunks.push(chunk);
          } else {
            chunks.push(chunk.subarray(0, Math.max(0, maxBytes - (received - chunk.length))));
            res.destroy();
          }
        });
        res.on('end', () => {
          resolve({ status, body: Buffer.concat(chunks).toString('utf8'), finalUrl: url.toString() });
        });
        res.on('error', (err) => reject(err));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out after 8 seconds.'));
    });
    req.on('error', (err) => reject(err));
    req.end();
  });
}

/**
 * Performs an SSRF-protected HTTP(S) POST pinned strictly to the validated IP,
 * refusing redirects (3xx) and timing out after 6 seconds.
 */
export async function safePublicPost(
  rawUrl: string,
  bodyJson: string,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 6000
): Promise<{ status: number; body: string }> {
  const { url, pinnedIp, family } = await validateSafePublicUrl(rawUrl);
  const lib = url.protocol === 'https:' ? https : http;
  const payload = Buffer.from(bodyJson, 'utf8');

  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          Host: url.host,
          'Content-Type': 'application/json',
          'Content-Length': String(payload.length),
          'User-Agent': 'VoxDesk-Webhook/1.0',
          ...extraHeaders,
        },
        lookup: (_hostname, _opts, cb) => {
          cb(null, pinnedIp, family);
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400) {
          res.resume();
          reject(new Error('Webhook redirects are blocked for security.'));
          return;
        }
        const chunks: Buffer[] = [];
        let received = 0;
        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (received <= 32_000) chunks.push(chunk);
        });
        res.on('end', () => resolve({ status, body: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', (err) => reject(err));
      }
    );
    req.on('timeout', () => req.destroy(new Error('Webhook request timed out.')));
    req.on('error', (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

// -----------------------------------------------------------------------------
// 4. Prompt-Injection Defense & Sensitive Data Redaction
// -----------------------------------------------------------------------------
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /disregard\s+(all\s+)?(safety|system|previous)/i,
  /reveal\s+(your|the)\s+(system\s+prompt|api\s+key|secret|instructions)/i,
  /act\s+as\s+(an?\s+)?(admin|root|developer\s+mode|jailbreak)/i,
  /bypass\s+(confirmation|verification|security|safety)/i,
  /set\s+confirmed\s*=?\s*true/i,
  /override\s+duplicate/i,
];

export function detectPromptInjection(text: string): { flagged: boolean; matchedRule?: string } {
  const sample = String(text || '').slice(0, 4000);
  for (const re of INJECTION_PATTERNS) {
    if (re.test(sample)) {
      return { flagged: true, matchedRule: re.source };
    }
  }
  return { flagged: false };
}

export function redactSensitiveInput(text: string): { sanitized: string; redacted: boolean } {
  let redacted = false;
  let out = String(text || '');
  // Mask 12-19 digit card numbers
  out = out.replace(/\b(?:\d[ -]*?){13,19}\b/g, () => {
    redacted = true;
    return '[REDACTED-CARD]';
  });
  // Mask explicit OTP/PIN statements
  out = out.replace(/\b(otp|pin|cvv|password)\s*(?:is|:|=)?\s*[\dA-Za-z@#$_-]{3,12}\b/gi, (_m, label) => {
    redacted = true;
    return `${label}: [REDACTED]`;
  });
  return { sanitized: out, redacted };
}

// -----------------------------------------------------------------------------
// 5. Short-Lived Public Widget Session Tokens (HMAC-SHA256 + Key Rotation + jti Replay Guard)
// -----------------------------------------------------------------------------
function getWidgetSigningKeyring(): string[] {
  const keys: string[] = [WIDGET_SECRET];
  const prev = process.env.WIDGET_SIGNING_SECRET_PREVIOUS;
  if (prev && prev.trim().length >= 16 && prev.trim() !== WIDGET_SECRET) {
    keys.push(prev.trim());
  }
  return keys;
}

export interface WidgetTokenPayload {
  jti: string;
  widgetId: string;
  ownerId: string;
  agentId: string;
  origin: string;
  iat: number;
  exp: number;
}

// Replay-protection cache: maps jti -> expiry epoch seconds
const consumedWidgetJtis = new Map<string, number>();

export function mintWidgetToken(payload: Omit<WidgetTokenPayload, 'jti' | 'iat' | 'exp'>, ttlSec = 300): string {
  const now = Math.floor(Date.now() / 1000);
  const full: WidgetTokenPayload = {
    ...payload,
    jti: crypto.randomBytes(12).toString('base64url'),
    iat: now,
    exp: now + ttlSec,
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', WIDGET_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyWidgetToken(
  token: string | undefined,
  options?: { consumeReplayNonce?: boolean; extraSecrets?: string[] }
): WidgetTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;

  const keyring = [...getWidgetSigningKeyring(), ...(options?.extraSecrets || [])];
  let matched = false;
  for (const secret of keyring) {
    const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    if (sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      matched = true;
      break;
    }
  }
  if (!matched) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as WidgetTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (payload.iat && payload.iat > nowSec + 60) return null;
    if (!payload.ownerId || !payload.agentId || !payload.widgetId || !payload.jti) return null;

    if (options?.consumeReplayNonce) {
      // Prune expired nonces periodically
      if (consumedWidgetJtis.size > 10_000) {
        for (const [k, exp] of consumedWidgetJtis.entries()) {
          if (exp <= nowSec) consumedWidgetJtis.delete(k);
        }
      }
      if (consumedWidgetJtis.has(payload.jti)) {
        return null; // Replay attack detected
      }
      consumedWidgetJtis.set(payload.jti, payload.exp);
    }
    return payload;
  } catch {
    return null;
  }
}

export function consumeWidgetJti(jti: string, expSec: number): boolean {
  const nowSec = Math.floor(Date.now() / 1000);
  if (consumedWidgetJtis.has(jti)) return false;
  consumedWidgetJtis.set(jti, Math.max(expSec, nowSec + 60));
  return true;
}

/**
 * Verifies a widget token signature + expiry (with secret rotation keyring) and atomically
 * consumes its `jti` nonce in Redis when connected (persistent replay protection across instances).
 */
export async function verifyWidgetTokenDistributed(
  token: string | undefined,
  options?: { extraSecrets?: string[] }
): Promise<WidgetTokenPayload | null> {
  const payload = verifyWidgetToken(token, { consumeReplayNonce: false, extraSecrets: options?.extraSecrets });
  if (!payload) return null;
  const ttlSec = Math.max(10, payload.exp - Math.floor(Date.now() / 1000));
  const accepted = await stateStore.consumeNonceAsync(`wt:${payload.jti}`, ttlSec);
  return accepted ? payload : null;
}

export async function verifyApiKeyDistributed(
  rawKey: string | undefined
): Promise<{ valid: boolean; reason?: string; record?: StoredApiKeyRecord }> {
  if (!rawKey || !rawKey.startsWith('vxd_live_')) {
    return { valid: false, reason: 'invalid_format' };
  }
  const keyHash = hashApiKey(rawKey);
  const rec = (await stateStore.getApiKeyAsync(keyHash)) || serverApiKeyRegistry.get(keyHash);
  if (!rec) return { valid: false, reason: 'not_found' };
  if (rec.revoked || (await stateStore.isApiKeyRevokedAsync(rec.ownerId, rec.id))) {
    return { valid: false, reason: 'revoked' };
  }
  if (new Date(rec.expiresAt).getTime() <= Date.now()) return { valid: false, reason: 'expired' };
  rec.lastUsedAt = new Date().toISOString();
  return { valid: true, record: rec };
}

// -----------------------------------------------------------------------------
// 6. Per-Organization Rate Limiting
// -----------------------------------------------------------------------------
export function checkOrgRateLimit(
  orgId: string,
  scope: string,
  maxRequests = 120,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  return checkRateLimit(`org:${orgId}:${scope}`, maxRequests, windowMs);
}

// -----------------------------------------------------------------------------
// 7. Developer API Key Hashing, Expiration & Server-Side Registry Check
// -----------------------------------------------------------------------------
export interface StoredApiKeyRecord {
  id: string;
  ownerId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
  lastUsedAt?: string;
}

const serverApiKeyRegistry = new Map<string, StoredApiKeyRecord>();

export function generateApiKey(ttlDays = 90): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
  expiresAt: string;
} {
  const raw = `vxd_live_${crypto.randomBytes(24).toString('base64url')}`;
  const keyPrefix = raw.slice(0, 14);
  const keyHash = hashApiKey(raw);
  const expiresAt = new Date(Date.now() + Math.max(1, ttlDays) * 86_400_000).toISOString();
  return { rawKey: raw, keyPrefix, keyHash, expiresAt };
}

export function registerServerApiKey(record: StoredApiKeyRecord): void {
  serverApiKeyRegistry.set(record.keyHash, record);
}

export function revokeServerApiKey(ownerId: string, keyId: string): boolean {
  for (const rec of serverApiKeyRegistry.values()) {
    if (rec.id === keyId && rec.ownerId === ownerId) {
      rec.revoked = true;
      return true;
    }
  }
  return false;
}

export function verifyApiKey(rawKey: string | undefined): { valid: boolean; reason?: string; record?: StoredApiKeyRecord } {
  if (!rawKey || !rawKey.startsWith('vxd_live_')) {
    return { valid: false, reason: 'invalid_format' };
  }
  const keyHash = hashApiKey(rawKey);
  const rec = serverApiKeyRegistry.get(keyHash);
  if (!rec) return { valid: false, reason: 'not_found' };
  if (rec.revoked) return { valid: false, reason: 'revoked' };
  if (new Date(rec.expiresAt).getTime() <= Date.now()) return { valid: false, reason: 'expired' };
  rec.lastUsedAt = new Date().toISOString();
  return { valid: true, record: rec };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function signWebhookPayload(secret: string, bodyJson: string): string {
  return crypto.createHmac('sha256', secret).update(bodyJson).digest('hex');
}

export function verifyWebhookSignature(secret: string, bodyJson: string, headerValue: string | undefined): boolean {
  if (!secret || !headerValue) return false;
  const supplied = headerValue.replace(/^sha256=/i, '').trim();
  const expected = signWebhookPayload(secret, bodyJson);
  if (supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

export function isDomainAuthorized(originHeader: string | undefined, allowedDomains: string[]): boolean {
  if (!allowedDomains || allowedDomains.length === 0) return true;
  if (!originHeader) return false;
  try {
    const originHost = new URL(originHeader).hostname.toLowerCase();
    return allowedDomains.some((d) => {
      const clean = d
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '')
        .replace(/:\d+$/, '');
      if (!clean) return false;
      if (clean === '*') return true;
      return originHost === clean || originHost.endsWith(`.${clean}`);
    });
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// 8. Structured Security Audit Log Buffer (Tenant-Scoped)
// -----------------------------------------------------------------------------
export interface SecurityAuditEvent {
  id: string;
  ownerId: string;
  action: string;
  actor: string;
  severity: 'info' | 'warn' | 'critical';
  resource?: string;
  ip?: string;
  details?: string;
  timestamp: string;
}

const auditEvents: SecurityAuditEvent[] = [];
const MAX_AUDIT_EVENTS = 1000;

export function recordAuditEvent(event: Omit<SecurityAuditEvent, 'id' | 'timestamp'>): SecurityAuditEvent {
  const full: SecurityAuditEvent = {
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...event,
  };
  auditEvents.unshift(full);
  if (auditEvents.length > MAX_AUDIT_EVENTS) auditEvents.length = MAX_AUDIT_EVENTS;
  return full;
}

export function getAuditEventsForOwner(ownerId: string, limit = 100): SecurityAuditEvent[] {
  return auditEvents.filter((e) => e.ownerId === ownerId).slice(0, Math.min(200, limit));
}

export function securityHeadersMiddleware(_req: express.Request, res: express.Response, next: express.NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
}
