import crypto from 'crypto';
import {
  ESTIMATED_COST_PER_MIN_USD,
  FREE_TIER_PRIVACY_WARNING,
  LIVE_AUDIO_IN_PER_MIN_USD,
  LIVE_AUDIO_OUT_PER_MIN_USD,
  estimateLiveCallCostUsd,
} from './gemini';
import { stateStore } from './store';

/**
 * Usage Metering, Subscription Plans, Spending Alerts, Hard Caps &
 * Disabled Payment Gateway Adapters (Razorpay / Stripe).
 *
 * NOTE: Live payment collection is STRICTLY DISABLED until admin approval
 * and verified provider secrets are configured on the server.
 */

export type PlanId = 'free_tier' | 'starter' | 'growth' | 'enterprise';

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  monthlyPriceUsd: number;
  monthlyPriceInr: number;
  includedMinutes: number;
  overagePerMinUsd: number;
  hardCapDefaultUsd: number;
  maxAgents: number;
  maxConcurrentCalls: number;
  features: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free_tier',
    name: 'Free Sandbox',
    monthlyPriceUsd: 0,
    monthlyPriceInr: 0,
    includedMinutes: 60,
    overagePerMinUsd: 0,
    hardCapDefaultUsd: 0,
    maxAgents: 5,
    maxConcurrentCalls: 2,
    features: ['Browser WebRTC/WS demo', 'Synthetic datasets', 'Rate-limited Gemini Free Tier (no customer PII)'],
  },
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceUsd: 49,
    monthlyPriceInr: 4100,
    includedMinutes: 500,
    overagePerMinUsd: 0.08,
    hardCapDefaultUsd: 100,
    maxAgents: 10,
    maxConcurrentCalls: 10,
    features: ['Paid Gemini API tier (DPA eligible)', 'Website voice widget', 'Email & webhook alerts'],
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyPriceUsd: 199,
    monthlyPriceInr: 16500,
    includedMinutes: 2500,
    overagePerMinUsd: 0.065,
    hardCapDefaultUsd: 400,
    maxAgents: 40,
    maxConcurrentCalls: 30,
    features: ['Multi-org RBAC', 'Twilio / Exotel / SIP ready', 'Priority audit log retention'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPriceUsd: 699,
    monthlyPriceInr: 58000,
    includedMinutes: 10000,
    overagePerMinUsd: 0.05,
    hardCapDefaultUsd: 2000,
    maxAgents: 250,
    maxConcurrentCalls: 100,
    features: ['Dedicated Redis + Cloud Run cluster', 'Custom SLA & SSO', 'Dedicated telephony trunking'],
  },
];

export interface UsageMeterRecord {
  ownerId: string;
  month: string; // YYYY-MM
  planId: PlanId;
  callMinutes: number;
  callCount: number;
  estimatedAiLinearUsd: number;
  estimatedAiContextAdjustedUsd: number;
  estimatedTelephonyUsd: number;
  estimatedStorageUsd: number;
  ttsPreviewCount: number;
  summaryCount: number;
  monthlyHardCapUsd: number;
  alertThresholdPct: number; // e.g. 80
  updatedAt: string;
}

const usageMeters = new Map<string, UsageMeterRecord>();

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

export function getOrCreateUsageMeter(ownerId: string): UsageMeterRecord {
  const key = `${ownerId}:${currentMonthKey()}`;
  let rec = usageMeters.get(key);
  if (!rec) {
    rec = {
      ownerId,
      month: currentMonthKey(),
      planId: 'free_tier',
      callMinutes: 0,
      callCount: 0,
      estimatedAiLinearUsd: 0,
      estimatedAiContextAdjustedUsd: 0,
      estimatedTelephonyUsd: 0,
      estimatedStorageUsd: 0,
      ttsPreviewCount: 0,
      summaryCount: 0,
      monthlyHardCapUsd: 10, // Conservative default safety cap when moving to paid tier
      alertThresholdPct: 80,
      updatedAt: new Date().toISOString(),
    };
    usageMeters.set(key, rec);
  }
  return rec;
}

export function updateSpendingLimits(ownerId: string, params: { monthlyHardCapUsd?: number; alertThresholdPct?: number; planId?: PlanId }): UsageMeterRecord {
  const rec = getOrCreateUsageMeter(ownerId);
  if (typeof params.monthlyHardCapUsd === 'number' && params.monthlyHardCapUsd >= 0 && params.monthlyHardCapUsd <= 50_000) {
    rec.monthlyHardCapUsd = Number(params.monthlyHardCapUsd.toFixed(2));
  }
  if (typeof params.alertThresholdPct === 'number' && params.alertThresholdPct >= 10 && params.alertThresholdPct <= 100) {
    rec.alertThresholdPct = Math.round(params.alertThresholdPct);
  }
  if (params.planId && SUBSCRIPTION_PLANS.some((p) => p.id === params.planId)) {
    rec.planId = params.planId;
  }
  rec.updatedAt = new Date().toISOString();
  return rec;
}

export function recordMeteredCall(params: {
  ownerId: string;
  durationSec: number;
  turnCount: number;
  isTelephony?: boolean;
  telephonyPerMinUsd?: number;
}): { meter: UsageMeterRecord; callCostUsd: number; alertTriggered: boolean; hardCapReached: boolean } {
  const rec = getOrCreateUsageMeter(params.ownerId);
  const mins = Math.max(0, params.durationSec) / 60;
  const aiCost = estimateLiveCallCostUsd(params.durationSec, params.turnCount);
  const telCost = params.isTelephony ? mins * (params.telephonyPerMinUsd ?? 0.015) : 0;

  rec.callMinutes = Number((rec.callMinutes + mins).toFixed(3));
  rec.callCount += 1;
  rec.estimatedAiLinearUsd = Number((rec.estimatedAiLinearUsd + aiCost.linearBaselineUsd).toFixed(5));
  rec.estimatedAiContextAdjustedUsd = Number((rec.estimatedAiContextAdjustedUsd + aiCost.contextAdjustedUsd).toFixed(5));
  rec.estimatedTelephonyUsd = Number((rec.estimatedTelephonyUsd + telCost).toFixed(5));
  rec.updatedAt = new Date().toISOString();

  const totalUsd = rec.estimatedAiContextAdjustedUsd + rec.estimatedTelephonyUsd + rec.estimatedStorageUsd;
  const cap = rec.monthlyHardCapUsd;
  const pct = cap > 0 ? (totalUsd / cap) * 100 : 0;

  return {
    meter: rec,
    callCostUsd: Number((aiCost.contextAdjustedUsd + telCost).toFixed(5)),
    alertTriggered: cap > 0 && pct >= rec.alertThresholdPct,
    hardCapReached: cap > 0 && totalUsd >= cap,
  };
}

export function checkSpendingCap(ownerId: string): {
  allowed: boolean;
  totalEstimatedUsd: number;
  hardCapUsd: number;
  utilizationPct: number;
  alertTriggered: boolean;
} {
  const rec = getOrCreateUsageMeter(ownerId);
  const total = Number((rec.estimatedAiContextAdjustedUsd + rec.estimatedTelephonyUsd + rec.estimatedStorageUsd).toFixed(5));
  const cap = rec.monthlyHardCapUsd;
  if (cap <= 0) {
    return { allowed: true, totalEstimatedUsd: total, hardCapUsd: 0, utilizationPct: 0, alertTriggered: false };
  }
  const pct = Number(((total / cap) * 100).toFixed(1));
  return {
    allowed: total < cap,
    totalEstimatedUsd: total,
    hardCapUsd: cap,
    utilizationPct: pct,
    alertTriggered: pct >= rec.alertThresholdPct,
  };
}

// -----------------------------------------------------------------------------
// Distributed Redis-Backed Metering & Spending Cap Enforcement
// -----------------------------------------------------------------------------
export async function getOrCreateUsageMeterAsync(ownerId: string): Promise<UsageMeterRecord> {
  const rec = getOrCreateUsageMeter(ownerId);
  const month = currentMonthKey();
  const [sharedSpend, sharedCap] = await Promise.all([
    stateStore.getSpendUsdAsync(ownerId, month),
    stateStore.getHardCapAsync(ownerId),
  ]);
  if (sharedCap) {
    rec.monthlyHardCapUsd = sharedCap.capUsd;
    rec.alertThresholdPct = sharedCap.alertPct;
    if (SUBSCRIPTION_PLANS.some((p) => p.id === sharedCap.planId)) {
      rec.planId = sharedCap.planId as PlanId;
    }
  }
  const localTotal = rec.estimatedAiContextAdjustedUsd + rec.estimatedTelephonyUsd + rec.estimatedStorageUsd;
  if (sharedSpend > localTotal) {
    rec.estimatedAiContextAdjustedUsd = Number(Math.max(0, sharedSpend - rec.estimatedTelephonyUsd - rec.estimatedStorageUsd).toFixed(5));
  }
  return rec;
}

export async function updateSpendingLimitsAsync(
  ownerId: string,
  params: { monthlyHardCapUsd?: number; alertThresholdPct?: number; planId?: PlanId }
): Promise<UsageMeterRecord> {
  const rec = updateSpendingLimits(ownerId, params);
  await stateStore.setHardCapAsync(ownerId, rec.monthlyHardCapUsd, rec.alertThresholdPct, rec.planId);
  return rec;
}

export async function recordMeteredCallAsync(params: {
  ownerId: string;
  durationSec: number;
  turnCount: number;
  isTelephony?: boolean;
  telephonyPerMinUsd?: number;
}): Promise<{ meter: UsageMeterRecord; callCostUsd: number; alertTriggered: boolean; hardCapReached: boolean; distributedTotalUsd: number }> {
  const res = recordMeteredCall(params);
  const month = currentMonthKey();
  const distributedTotalUsd = await stateStore.addSpendUsdAsync(params.ownerId, month, res.callCostUsd);
  const sharedCap = await stateStore.getHardCapAsync(params.ownerId);
  const cap = sharedCap?.capUsd ?? res.meter.monthlyHardCapUsd;
  const alertPct = sharedCap?.alertPct ?? res.meter.alertThresholdPct;
  const pct = cap > 0 ? (distributedTotalUsd / cap) * 100 : 0;
  return {
    ...res,
    distributedTotalUsd,
    alertTriggered: cap > 0 && pct >= alertPct,
    hardCapReached: cap > 0 && distributedTotalUsd >= cap,
  };
}

export async function checkSpendingCapAsync(ownerId: string): Promise<{
  allowed: boolean;
  totalEstimatedUsd: number;
  hardCapUsd: number;
  utilizationPct: number;
  alertTriggered: boolean;
  backend: 'redis' | 'memory';
}> {
  const month = currentMonthKey();
  const rec = getOrCreateUsageMeter(ownerId);
  const [sharedSpend, sharedCap] = await Promise.all([
    stateStore.getSpendUsdAsync(ownerId, month),
    stateStore.getHardCapAsync(ownerId),
  ]);
  const cap = sharedCap?.capUsd ?? rec.monthlyHardCapUsd;
  const alertPct = sharedCap?.alertPct ?? rec.alertThresholdPct;
  const total = Number(Math.max(sharedSpend, rec.estimatedAiContextAdjustedUsd + rec.estimatedTelephonyUsd + rec.estimatedStorageUsd).toFixed(5));
  const backend = stateStore.multiInstanceReady ? 'redis' : 'memory';

  if (cap <= 0) {
    return { allowed: true, totalEstimatedUsd: total, hardCapUsd: 0, utilizationPct: 0, alertTriggered: false, backend };
  }
  const pct = Number(((total / cap) * 100).toFixed(1));
  return {
    allowed: total < cap,
    totalEstimatedUsd: total,
    hardCapUsd: cap,
    utilizationPct: pct,
    alertTriggered: pct >= alertPct,
    backend,
  };
}

export function getBillingGateStatus() {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const liveBillingApproved = process.env.BILLING_LIVE_APPROVED === 'true';

  return {
    liveBillingEnabled: liveBillingApproved && (stripeConfigured || razorpayConfigured),
    adminLiveApproval: liveBillingApproved,
    providers: {
      stripe: stripeConfigured,
      razorpay: razorpayConfigured,
    },
    verifiedPricing: {
      geminiLiveAudioInPerMinUsd: LIVE_AUDIO_IN_PER_MIN_USD,
      geminiLiveAudioOutPerMinUsd: LIVE_AUDIO_OUT_PER_MIN_USD,
      geminiLiveLinearPerMinUsd: ESTIMATED_COST_PER_MIN_USD,
      note: 'Includes multi-turn context adjustment for long calls; supersedes outdated $0.008/min estimate.',
      privacyWarning: FREE_TIER_PRIVACY_WARNING,
    },
  };
}

// -----------------------------------------------------------------------------
// Razorpay & Stripe Webhook Signature Verification Adapters
// -----------------------------------------------------------------------------
export function verifyRazorpaySignature(secret: string | undefined, rawBody: string, headerSig: string | undefined): boolean {
  if (!secret || !headerSig) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  if (headerSig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(headerSig), Buffer.from(expected));
}

export function verifyStripeSignature(
  webhookSecret: string | undefined,
  rawBody: string,
  stripeSigHeader: string | undefined,
  toleranceSec = 300
): boolean {
  if (!webhookSecret || !stripeSigHeader) return false;
  const parts = Object.fromEntries(
    stripeSigHeader.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    })
  );
  const timestamp = parts['t'];
  const v1 = parts['v1'];
  if (!timestamp || !v1) return false;
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (Number.isNaN(age) || age > toleranceSec) return false;
  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac('sha256', webhookSecret).update(signedPayload, 'utf8').digest('hex');
  if (v1.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}
