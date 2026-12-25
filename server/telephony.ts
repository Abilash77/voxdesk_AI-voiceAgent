import crypto from 'crypto';

/**
 * VoxDesk Production Telephony Layer (Twilio / Exotel / SIP)
 *
 * Includes:
 * - G.711 μ-law (PCMU 8kHz) <-> Linear PCM16 (8kHz / 16kHz / 24kHz) transcoding & resampling
 * - X-Twilio-Signature HMAC-SHA1 verification
 * - Exotel webhook HMAC-SHA256 verification
 * - Phone number inventory, call routing & recording-consent helpers
 * - Customer Opt-Out (DND) registry enforced server-side
 * - Idempotency deduplication & exponential retry backoff
 * - Strict credential + consent + admin-approval gate keeping live dialing disabled by default
 */

// -----------------------------------------------------------------------------
// 1. G.711 μ-law (PCMU 8kHz) <-> Linear PCM16 Codec & Resampler
// -----------------------------------------------------------------------------
const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

export function linear16ToMulawSample(sample: number): number {
  let s = Math.max(-32768, Math.min(32767, Math.round(sample)));
  let sign = 0;
  if (s < 0) {
    sign = 0x80;
    s = -s;
  }
  if (s > MULAW_CLIP) s = MULAW_CLIP;
  s += MULAW_BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (s & expMask) === 0 && exponent > 0; expMask >>= 1) {
    exponent -= 1;
  }
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  const mulawByte = ~(sign | (exponent << 4) | mantissa) & 0xff;
  return mulawByte;
}

export function mulawToLinear16Sample(mulawByte: number): number {
  const b = ~mulawByte & 0xff;
  const sign = b & 0x80;
  const exponent = (b >> 4) & 0x07;
  const mantissa = b & 0x0f;
  let sample = ((mantissa << 3) + MULAW_BIAS) << exponent;
  sample -= MULAW_BIAS;
  return sign ? -sample : sample;
}

/**
 * Decodes 8kHz G.711 μ-law bytes and linearly upsamples to 16kHz PCM16 little-endian for Gemini Live API.
 */
export function mulaw8kToPcm16k(mulawBuffer: Buffer): Buffer {
  const inCount = mulawBuffer.length;
  const outSamples = new Int16Array(inCount * 2);
  for (let i = 0; i < inCount; i++) {
    const cur = mulawToLinear16Sample(mulawBuffer[i]);
    const next = i + 1 < inCount ? mulawToLinear16Sample(mulawBuffer[i + 1]) : cur;
    outSamples[i * 2] = cur;
    outSamples[i * 2 + 1] = Math.round((cur + next) / 2);
  }
  return Buffer.from(outSamples.buffer);
}

/**
 * Downsamples 24kHz PCM16 little-endian (Gemini Live output) to 8kHz G.711 μ-law bytes for Twilio/Exotel/SIP.
 */
export function pcm24kToMulaw8k(pcmBuffer: Buffer): Buffer {
  const inSamples = Math.floor(pcmBuffer.length / 2);
  const outCount = Math.floor(inSamples / 3);
  const out = Buffer.allocUnsafe(outCount);
  for (let i = 0; i < outCount; i++) {
    const idx = i * 3;
    // Simple 3-tap box average anti-aliasing filter before 3:1 decimation
    const s0 = pcmBuffer.readInt16LE(idx * 2);
    const s1 = pcmBuffer.readInt16LE((idx + 1) * 2);
    const s2 = pcmBuffer.readInt16LE((idx + 2) * 2);
    const avg = Math.round((s0 + s1 + s2) / 3);
    out[i] = linear16ToMulawSample(avg);
  }
  return out;
}

/**
 * Downsamples 16kHz PCM16 to 8kHz G.711 μ-law (useful for codec roundtrip verification & SIP 8kHz egress).
 */
export function pcm16kToMulaw8k(pcmBuffer: Buffer): Buffer {
  const inSamples = Math.floor(pcmBuffer.length / 2);
  const outCount = Math.floor(inSamples / 2);
  const out = Buffer.allocUnsafe(outCount);
  for (let i = 0; i < outCount; i++) {
    const s0 = pcmBuffer.readInt16LE(i * 4);
    const s1 = pcmBuffer.readInt16LE(i * 4 + 2);
    out[i] = linear16ToMulawSample(Math.round((s0 + s1) / 2));
  }
  return out;
}

// -----------------------------------------------------------------------------
// 2. Signed Webhook Verification (Twilio HMAC-SHA1, Exotel HMAC-SHA256)
// -----------------------------------------------------------------------------
export function computeTwilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + String(params[key] ?? '');
  }
  return crypto.createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
}

export function verifyTwilioSignature(
  authToken: string | undefined,
  signatureHeader: string | undefined,
  url: string,
  params: Record<string, string>
): boolean {
  if (!authToken || !signatureHeader) return false;
  const expected = computeTwilioSignature(authToken, url, params);
  if (signatureHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
}

export function verifyExotelSignature(
  apiToken: string | undefined,
  signatureHeader: string | undefined,
  rawBody: string
): boolean {
  if (!apiToken || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', apiToken).update(rawBody, 'utf8').digest('hex');
  const supplied = signatureHeader.replace(/^sha256=/i, '').trim();
  if (supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

// -----------------------------------------------------------------------------
// 3. Opt-Out (DND) Registry & Phone Normalization
// -----------------------------------------------------------------------------
export function normalizePhoneE164(input: string): string {
  const cleaned = String(input || '').replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.length === 10) return `+91${cleaned}`;
  return `+${cleaned}`;
}

export interface OptOutRecord {
  ownerId: string;
  phoneNumber: string;
  reason: string;
  addedAt: string;
}

const optOutRegistry = new Map<string, OptOutRecord>();

export function addOptOut(ownerId: string, phoneNumber: string, reason = 'Customer requested DND'): OptOutRecord {
  const norm = normalizePhoneE164(phoneNumber);
  const rec: OptOutRecord = { ownerId, phoneNumber: norm, reason: reason.slice(0, 200), addedAt: new Date().toISOString() };
  optOutRegistry.set(`${ownerId}:${norm}`, rec);
  return rec;
}

export function removeOptOut(ownerId: string, phoneNumber: string): boolean {
  const norm = normalizePhoneE164(phoneNumber);
  return optOutRegistry.delete(`${ownerId}:${norm}`);
}

export function isOptedOut(ownerId: string, phoneNumber: string): boolean {
  const norm = normalizePhoneE164(phoneNumber);
  return optOutRegistry.has(`${ownerId}:${norm}`);
}

export function listOptOuts(ownerId: string): OptOutRecord[] {
  return Array.from(optOutRegistry.values()).filter((r) => r.ownerId === ownerId);
}

// -----------------------------------------------------------------------------
// 4. Phone Number Inventory & Routing Gate
// -----------------------------------------------------------------------------
export interface ManagedPhoneNumber {
  id: string;
  ownerId: string;
  phoneNumber: string;
  provider: 'twilio' | 'exotel' | 'sip';
  agentId: string;
  recordingConsentRequired: boolean;
  transferNumber?: string;
  enabled: boolean;
  createdAt: string;
}

const phoneNumbers = new Map<string, ManagedPhoneNumber>();

export function registerPhoneNumber(entry: Omit<ManagedPhoneNumber, 'id' | 'createdAt' | 'phoneNumber'> & { phoneNumber: string }): ManagedPhoneNumber {
  const rec: ManagedPhoneNumber = {
    ...entry,
    id: `num_${crypto.randomBytes(5).toString('hex')}`,
    phoneNumber: normalizePhoneE164(entry.phoneNumber),
    createdAt: new Date().toISOString(),
  };
  phoneNumbers.set(rec.id, rec);
  return rec;
}

export function listPhoneNumbers(ownerId: string): ManagedPhoneNumber[] {
  return Array.from(phoneNumbers.values()).filter((n) => n.ownerId === ownerId);
}

export function getTelephonyProviderStatus() {
  const twilioCreds = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  const exotelCreds = Boolean(process.env.EXOTEL_API_KEY && process.env.EXOTEL_API_TOKEN && process.env.EXOTEL_SID);
  const sipCreds = Boolean(process.env.SIP_TRUNK_HOST && process.env.SIP_TRUNK_USERNAME);
  const adminApproved = process.env.TELEPHONY_LIVE_APPROVED === 'true';

  return {
    twilio: twilioCreds,
    exotel: exotelCreds,
    sip: sipCreds,
    adminLiveApproval: adminApproved,
    liveCallingEnabled: adminApproved && (twilioCreds || exotelCreds || sipCreds),
    codecsSupported: ['G.711 PCMU (μ-law 8kHz)', 'Linear PCM16 16kHz', 'Linear PCM16 24kHz'],
    webhookVerification: {
      twilio: 'X-Twilio-Signature (HMAC-SHA1)',
      exotel: 'X-Exotel-Signature (HMAC-SHA256)',
    },
  };
}

// -----------------------------------------------------------------------------
// 5. Idempotency Deduplication & Exponential Retry Backoff
// -----------------------------------------------------------------------------
const idempotencyCache = new Map<string, { status: string; createdAt: number; payload: unknown }>();

export function checkIdempotencyKey(scopeKey: string, ttlMs = 24 * 60 * 60_000): { hit: boolean; cached?: unknown } {
  const existing = idempotencyCache.get(scopeKey);
  if (existing && Date.now() - existing.createdAt < ttlMs) {
    return { hit: true, cached: existing.payload };
  }
  return { hit: false };
}

export function storeIdempotencyResult(scopeKey: string, payload: unknown): void {
  if (idempotencyCache.size > 10_000) {
    const oldest = idempotencyCache.keys().next().value;
    if (oldest) idempotencyCache.delete(oldest);
  }
  idempotencyCache.set(scopeKey, { status: 'stored', createdAt: Date.now(), payload });
}

export async function withExponentialRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 200
): Promise<{ result: T; attempts: number }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn();
      return { result, attempts: attempt };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

export function evaluateOutboundCallGate(params: {
  ownerId: string;
  phoneNumber: string;
  consentVerified: boolean;
}): { allowed: boolean; status: 'ready' | 'blocked_dnd' | 'blocked_no_consent' | 'awaiting_credentials'; reason: string } {
  if (!params.consentVerified) {
    return { allowed: false, status: 'blocked_no_consent', reason: 'Explicit outbound call consent is required.' };
  }
  if (isOptedOut(params.ownerId, params.phoneNumber)) {
    return { allowed: false, status: 'blocked_dnd', reason: 'Recipient phone number is on the Opt-Out / DND registry.' };
  }
  const st = getTelephonyProviderStatus();
  if (!st.liveCallingEnabled) {
    return {
      allowed: false,
      status: 'awaiting_credentials',
      reason: 'Live PSTN calling is disabled until valid provider credentials and TELEPHONY_LIVE_APPROVED=true are set on the server.',
    };
  }
  return { allowed: true, status: 'ready', reason: 'Call cleared for live provider dispatch.' };
}
