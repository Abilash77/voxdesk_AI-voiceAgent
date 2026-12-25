import crypto from 'crypto';
import Redis from 'ioredis';
import type { LiveSessionInfo, VoiceAgent, WidgetConfig } from '../src/types/domain';
import { logger } from './logger';

/**
 * Production Distributed State, Session, Replay Guard, Rate Limit, Spending Meter,
 * API Key Registry, Idempotency & Mutex Lock Store (Redis + Safe Single-Instance Fallback).
 *
 * Truthfulness guarantee:
 * - `multiInstanceReady` is TRUE **only** after a real Redis connection responds `PONG`.
 * - Merely setting `REDIS_URL` without a healthy Redis server keeps `multiInstanceReady: false`.
 */

export interface StoredSession extends LiveSessionInfo {
  ownerId: string;
  instanceId: string;
  lastHeartbeatAt: string;
}

export interface BackgroundJob {
  id: string;
  kind: 'outbound_call' | 'webhook_retry' | 'call_summary';
  ownerId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'awaiting_credentials';
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegisteredWidgetEntry {
  config: WidgetConfig;
  ownerId: string;
  agent: VoiceAgent;
  updatedAt: string;
}

export interface LockLease {
  key: string;
  token: string;
  version: number;
  acquiredAt: number;
  expiresAt: number;
  backend: 'redis' | 'memory';
}

export interface StoredDistributedApiKey {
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

export const INSTANCE_ID = process.env.K_REVISION
  ? `${process.env.K_REVISION}-${crypto.randomBytes(3).toString('hex')}`
  : `node-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;

const KEY_PREFIX = process.env.REDIS_KEY_PREFIX || 'voxdesk:';

// Lua script for atomic lock release (delete only if caller owns the token)
const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

// Lua script for atomic fixed-window distributed rate limiting
const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
return {current, ttl}
`;

export class DistributedStateStore {
  readonly maxSessions = Math.max(10, Number(process.env.MAX_CONCURRENT_SESSIONS || 200));

  private redis: Redis | null = null;
  private redisConnected = false;
  private redisLastError: string | null = null;
  private redisInitPromise: Promise<boolean> | null = null;

  // Bounded single-instance fallbacks
  private readonly sessions = new Map<string, StoredSession>();
  private readonly widgets = new Map<string, RegisteredWidgetEntry>();
  private readonly jobs = new Map<string, BackgroundJob>();
  private readonly jobByIdempotency = new Map<string, string>();
  private readonly lockVersions = new Map<string, number>();
  private readonly lockQueues = new Map<string, Promise<unknown>>();
  private readonly activeLeases = new Map<string, LockLease>();
  private readonly nonces = new Map<string, number>();
  private readonly idempotency = new Map<string, { value: string; expiresAt: number }>();
  private readonly rateWindows = new Map<string, { count: number; expiresAt: number }>();
  private readonly apiKeys = new Map<string, StoredDistributedApiKey>();
  private readonly revokedKeys = new Set<string>();
  private readonly spendMeters = new Map<string, number>();
  private readonly hardCaps = new Map<string, { capUsd: number; alertPct: number; planId: string }>();

  get multiInstanceReady(): boolean {
    return this.redisConnected && this.redis !== null;
  }

  get mode(): 'redis_distributed' | 'in_memory_single_instance' {
    return this.multiInstanceReady ? 'redis_distributed' : 'in_memory_single_instance';
  }

  private rk(suffix: string): string {
    return `${KEY_PREFIX}${suffix}`;
  }

  /**
   * Initializes Redis connection when REDIS_URL is provided. Safe to call multiple times.
   */
  async initRedis(): Promise<boolean> {
    if (this.redisConnected && this.redis) return true;
    const url = process.env.REDIS_URL?.trim();
    if (!url) return false;
    if (this.redisInitPromise) return this.redisInitPromise;

    this.redisInitPromise = (async () => {
      try {
        const client = new Redis(url, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          connectTimeout: 4000,
          enableOfflineQueue: false,
          retryStrategy: (times) => Math.min(times * 250, 3000),
        });

        client.on('ready', () => {
          this.redisConnected = true;
          this.redisLastError = null;
          logger.info('redis.connected', { meta: { instanceId: INSTANCE_ID } });
        });
        client.on('error', (err) => {
          this.redisConnected = false;
          this.redisLastError = err.message.slice(0, 200);
        });
        client.on('close', () => {
          this.redisConnected = false;
        });

        await client.connect();
        const pong = await client.ping();
        if (pong === 'PONG') {
          this.redis = client;
          this.redisConnected = true;
          this.redisLastError = null;
          logger.info('redis.ping_ok', { meta: { instanceId: INSTANCE_ID } });
          return true;
        }
        await client.quit();
        return false;
      } catch (err) {
        this.redisConnected = false;
        this.redisLastError = err instanceof Error ? err.message.slice(0, 200) : String(err);
        logger.warn('redis.unavailable_fallback_memory', { meta: { error: this.redisLastError } });
        return false;
      } finally {
        this.redisInitPromise = null;
      }
    })();

    return this.redisInitPromise;
  }

  async close(): Promise<void> {
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        this.redis.disconnect();
      }
      this.redis = null;
      this.redisConnected = false;
    }
  }

  // --- Shared Session Registry (Sync + Async Redis) ---
  registerSession(session: Omit<StoredSession, 'instanceId' | 'lastHeartbeatAt'>): boolean {
    if (this.sessions.size >= this.maxSessions) {
      logger.warn('session.capacity_reached', { meta: { current: this.sessions.size, max: this.maxSessions } });
      return false;
    }
    const stored: StoredSession = {
      ...session,
      instanceId: INSTANCE_ID,
      lastHeartbeatAt: new Date().toISOString(),
    };
    this.sessions.set(session.sessionId, stored);
    if (this.redis && this.redisConnected) {
      void this.redis
        .multi()
        .set(this.rk(`sess:${stored.sessionId}`), JSON.stringify(stored), 'EX', 300)
        .sadd(this.rk(`owner_sess:${stored.ownerId}`), stored.sessionId)
        .expire(this.rk(`owner_sess:${stored.ownerId}`), 600)
        .exec()
        .catch(() => {});
    }
    return true;
  }

  async registerSessionAsync(session: Omit<StoredSession, 'instanceId' | 'lastHeartbeatAt'>): Promise<boolean> {
    const stored: StoredSession = {
      ...session,
      instanceId: INSTANCE_ID,
      lastHeartbeatAt: new Date().toISOString(),
    };
    if (this.redis && this.redisConnected) {
      const count = await this.redis.scard(this.rk('active_sessions'));
      if (count >= this.maxSessions) return false;
      await this.redis
        .multi()
        .set(this.rk(`sess:${stored.sessionId}`), JSON.stringify(stored), 'EX', 300)
        .sadd(this.rk('active_sessions'), stored.sessionId)
        .sadd(this.rk(`owner_sess:${stored.ownerId}`), stored.sessionId)
        .expire(this.rk(`owner_sess:${stored.ownerId}`), 600)
        .exec();
      this.sessions.set(session.sessionId, stored);
      return true;
    }
    return this.registerSession(session);
  }

  getSession(sessionId: string): StoredSession | undefined {
    return this.sessions.get(sessionId);
  }

  async getSessionAsync(sessionId: string): Promise<StoredSession | undefined> {
    if (this.redis && this.redisConnected) {
      const raw = await this.redis.get(this.rk(`sess:${sessionId}`));
      if (raw) {
        try {
          return JSON.parse(raw) as StoredSession;
        } catch {
          return undefined;
        }
      }
      return undefined;
    }
    return this.sessions.get(sessionId);
  }

  heartbeatSession(sessionId: string): void {
    const s = this.sessions.get(sessionId);
    if (s) {
      s.lastHeartbeatAt = new Date().toISOString();
      if (this.redis && this.redisConnected) {
        void this.redis.set(this.rk(`sess:${sessionId}`), JSON.stringify(s), 'EX', 300).catch(() => {});
      }
    }
  }

  updateSession(sessionId: string, patch: Partial<StoredSession>): void {
    const s = this.sessions.get(sessionId);
    if (s) {
      Object.assign(s, patch, { lastHeartbeatAt: new Date().toISOString() });
      if (this.redis && this.redisConnected) {
        void this.redis.set(this.rk(`sess:${sessionId}`), JSON.stringify(s), 'EX', 300).catch(() => {});
      }
    }
  }

  deleteSession(sessionId: string): StoredSession | undefined {
    const s = this.sessions.get(sessionId);
    this.sessions.delete(sessionId);
    if (this.redis && this.redisConnected) {
      const m = this.redis.multi().del(this.rk(`sess:${sessionId}`)).srem(this.rk('active_sessions'), sessionId);
      if (s?.ownerId) m.srem(this.rk(`owner_sess:${s.ownerId}`), sessionId);
      void m.exec().catch(() => {});
    }
    return s;
  }

  async deleteSessionAsync(sessionId: string, ownerId?: string): Promise<void> {
    const local = this.sessions.get(sessionId);
    this.sessions.delete(sessionId);
    if (this.redis && this.redisConnected) {
      const targetOwner = ownerId || local?.ownerId;
      const m = this.redis.multi().del(this.rk(`sess:${sessionId}`)).srem(this.rk('active_sessions'), sessionId);
      if (targetOwner) m.srem(this.rk(`owner_sess:${targetOwner}`), sessionId);
      await m.exec();
    }
  }

  listSessionsForOwner(ownerId: string): LiveSessionInfo[] {
    return Array.from(this.sessions.values())
      .filter((s) => s.ownerId === ownerId)
      .map(({ ownerId: _o, instanceId: _i, lastHeartbeatAt: _h, ...rest }) => rest);
  }

  async listSessionsForOwnerAsync(ownerId: string): Promise<LiveSessionInfo[]> {
    if (this.redis && this.redisConnected) {
      const ids = await this.redis.smembers(this.rk(`owner_sess:${ownerId}`));
      if (!ids.length) return [];
      const raws = await this.redis.mget(ids.map((id) => this.rk(`sess:${id}`)));
      const out: LiveSessionInfo[] = [];
      for (const raw of raws) {
        if (!raw) continue;
        try {
          const { ownerId: _o, instanceId: _i, lastHeartbeatAt: _h, ...rest } = JSON.parse(raw) as StoredSession;
          out.push(rest);
        } catch {
          // ignore corrupted record
        }
      }
      return out;
    }
    return this.listSessionsForOwner(ownerId);
  }

  sweepStaleSessions(maxIdleMs = 120_000): number {
    const cutoff = Date.now() - maxIdleMs;
    let removed = 0;
    for (const [id, s] of this.sessions.entries()) {
      if (new Date(s.lastHeartbeatAt).getTime() < cutoff) {
        this.sessions.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  // --- Widget Registry (Synced to Redis if available) ---
  setWidget(widgetId: string, entry: Omit<RegisteredWidgetEntry, 'updatedAt'>): void {
    const full: RegisteredWidgetEntry = { ...entry, updatedAt: new Date().toISOString() };
    this.widgets.set(widgetId, full);
    if (this.redis && this.redisConnected) {
      void this.redis.set(this.rk(`widget:${widgetId}`), JSON.stringify(full), 'EX', 86400).catch(() => {});
    }
  }

  getWidget(widgetId: string): RegisteredWidgetEntry | undefined {
    return this.widgets.get(widgetId);
  }

  async getWidgetAsync(widgetId: string): Promise<RegisteredWidgetEntry | undefined> {
    if (this.redis && this.redisConnected) {
      const raw = await this.redis.get(this.rk(`widget:${widgetId}`));
      if (raw) {
        try {
          return JSON.parse(raw) as RegisteredWidgetEntry;
        } catch {
          // fallback below
        }
      }
    }
    return this.widgets.get(widgetId);
  }

  // --- Distributed Replay-Protection Nonce (`SET NX EX`) ---
  async consumeNonceAsync(nonceKey: string, ttlSec: number): Promise<boolean> {
    const safeTtl = Math.max(10, Math.round(ttlSec));
    if (this.redis && this.redisConnected) {
      const res = await this.redis.set(this.rk(`nonce:${nonceKey}`), '1', 'EX', safeTtl, 'NX');
      return res === 'OK';
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.nonces.size > 10_000) {
      for (const [k, exp] of this.nonces.entries()) {
        if (exp <= nowSec) this.nonces.delete(k);
      }
    }
    const existingExp = this.nonces.get(nonceKey);
    if (existingExp && existingExp > nowSec) return false;
    this.nonces.set(nonceKey, nowSec + safeTtl);
    return true;
  }

  // --- Distributed Rate Limiter (Atomic Lua on Redis) ---
  async checkRateLimitAsync(
    key: string,
    maxRequests: number,
    windowMs: number
  ): Promise<{ allowed: boolean; retryAfterSec: number; backend: 'redis' | 'memory' }> {
    if (this.redis && this.redisConnected) {
      const res = (await this.redis.eval(RATE_LIMIT_LUA, 1, this.rk(`rl:${key}`), String(windowMs))) as [number, number];
      const count = Number(res[0] || 0);
      const ttlMs = Math.max(1000, Number(res[1] || windowMs));
      return {
        allowed: count <= maxRequests,
        retryAfterSec: count <= maxRequests ? 0 : Math.ceil(ttlMs / 1000),
        backend: 'redis',
      };
    }

    const now = Date.now();
    const existing = this.rateWindows.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.rateWindows.set(key, { count: 1, expiresAt: now + windowMs });
      return { allowed: 1 <= maxRequests, retryAfterSec: 0, backend: 'memory' };
    }
    existing.count += 1;
    return {
      allowed: existing.count <= maxRequests,
      retryAfterSec: existing.count <= maxRequests ? 0 : Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
      backend: 'memory',
    };
  }

  // --- Distributed Idempotency Claim (`SET NX EX`) ---
  async claimIdempotencyAsync(
    scopeKey: string,
    valueObj: unknown,
    ttlSec = 86_400
  ): Promise<{ claimed: boolean; existing?: unknown }> {
    const serialized = JSON.stringify(valueObj);
    if (this.redis && this.redisConnected) {
      const res = await this.redis.set(this.rk(`idem:${scopeKey}`), serialized, 'EX', ttlSec, 'NX');
      if (res === 'OK') return { claimed: true };
      const existingRaw = await this.redis.get(this.rk(`idem:${scopeKey}`));
      return { claimed: false, existing: existingRaw ? JSON.parse(existingRaw) : undefined };
    }
    const now = Date.now();
    const existing = this.idempotency.get(scopeKey);
    if (existing && existing.expiresAt > now) {
      return { claimed: false, existing: JSON.parse(existing.value) };
    }
    this.idempotency.set(scopeKey, { value: serialized, expiresAt: now + ttlSec * 1000 });
    return { claimed: true };
  }

  // --- Distributed Mutex Lock (Redis SET NX PX + Lua compare-delete, fallback in-process queue) ---
  async withDistributedLock<T>(
    resourceKey: string,
    fn: (lease: LockLease) => Promise<T> | T,
    ttlMs = 15_000,
    waitTimeoutMs = 5_000
  ): Promise<T> {
    if (this.redis && this.redisConnected) {
      const token = crypto.randomBytes(12).toString('hex');
      const redisKey = this.rk(`lock:${resourceKey}`);
      const deadline = Date.now() + waitTimeoutMs;
      let acquired = false;

      while (Date.now() < deadline) {
        const res = await this.redis.set(redisKey, token, 'PX', ttlMs, 'NX');
        if (res === 'OK') {
          acquired = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 25)));
      }

      if (!acquired) {
        throw new Error(`Could not acquire distributed lock for "${resourceKey}" within ${waitTimeoutMs}ms.`);
      }

      const ver = await this.redis.incr(this.rk(`lock_ver:${resourceKey}`));
      const lease: LockLease = {
        key: resourceKey,
        token,
        version: Number(ver),
        acquiredAt: Date.now(),
        expiresAt: Date.now() + ttlMs,
        backend: 'redis',
      };
      try {
        return await fn(lease);
      } finally {
        await this.redis.eval(RELEASE_LOCK_LUA, 1, redisKey, token).catch(() => {});
      }
    }

    return this.withOptimisticLock(resourceKey, fn, ttlMs);
  }

  async withOptimisticLock<T>(
    resourceKey: string,
    fn: (lease: LockLease) => Promise<T> | T,
    ttlMs = 15_000
  ): Promise<T> {
    const previous = this.lockQueues.get(resourceKey) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => gate);
    this.lockQueues.set(resourceKey, chained);

    await previous;
    const nextVersion = (this.lockVersions.get(resourceKey) || 0) + 1;
    this.lockVersions.set(resourceKey, nextVersion);
    const lease: LockLease = {
      key: resourceKey,
      token: crypto.randomBytes(8).toString('hex'),
      version: nextVersion,
      acquiredAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
      backend: 'memory',
    };
    this.activeLeases.set(resourceKey, lease);

    try {
      return await fn(lease);
    } finally {
      this.activeLeases.delete(resourceKey);
      release();
      if (this.lockQueues.get(resourceKey) === chained) {
        this.lockQueues.delete(resourceKey);
      }
    }
  }

  // --- Shared API Key Registry & Revocation ---
  async storeApiKeyAsync(rec: StoredDistributedApiKey): Promise<void> {
    this.apiKeys.set(rec.keyHash, rec);
    if (this.redis && this.redisConnected) {
      await this.redis.set(this.rk(`apikey:${rec.keyHash}`), JSON.stringify(rec), 'EX', 365 * 86400);
    }
  }

  async getApiKeyAsync(keyHash: string): Promise<StoredDistributedApiKey | undefined> {
    if (this.redis && this.redisConnected) {
      const raw = await this.redis.get(this.rk(`apikey:${keyHash}`));
      if (raw) {
        try {
          return JSON.parse(raw) as StoredDistributedApiKey;
        } catch {
          return undefined;
        }
      }
    }
    return this.apiKeys.get(keyHash);
  }

  async revokeApiKeyAsync(ownerId: string, keyId: string): Promise<boolean> {
    this.revokedKeys.add(`${ownerId}:${keyId}`);
    for (const rec of this.apiKeys.values()) {
      if (rec.id === keyId && rec.ownerId === ownerId) rec.revoked = true;
    }
    if (this.redis && this.redisConnected) {
      await this.redis.set(this.rk(`apikey_rev:${ownerId}:${keyId}`), '1', 'EX', 365 * 86400);
      return true;
    }
    return true;
  }

  async isApiKeyRevokedAsync(ownerId: string, keyId: string): Promise<boolean> {
    if (this.redis && this.redisConnected) {
      const flag = await this.redis.get(this.rk(`apikey_rev:${ownerId}:${keyId}`));
      if (flag === '1') return true;
    }
    return this.revokedKeys.has(`${ownerId}:${keyId}`);
  }

  // --- Distributed Monthly Spending Limits ---
  async addSpendUsdAsync(ownerId: string, month: string, deltaUsd: number): Promise<number> {
    const key = `${ownerId}:${month}`;
    if (this.redis && this.redisConnected) {
      const val = await this.redis.incrbyfloat(this.rk(`spend:${key}`), deltaUsd);
      await this.redis.expire(this.rk(`spend:${key}`), 62 * 86400);
      return Number(Number(val).toFixed(5));
    }
    const next = Number(((this.spendMeters.get(key) || 0) + deltaUsd).toFixed(5));
    this.spendMeters.set(key, next);
    return next;
  }

  async getSpendUsdAsync(ownerId: string, month: string): Promise<number> {
    const key = `${ownerId}:${month}`;
    if (this.redis && this.redisConnected) {
      const raw = await this.redis.get(this.rk(`spend:${key}`));
      return Number(Number(raw || 0).toFixed(5));
    }
    return this.spendMeters.get(key) || 0;
  }

  async setHardCapAsync(ownerId: string, capUsd: number, alertPct: number, planId: string): Promise<void> {
    const obj = { capUsd, alertPct, planId };
    this.hardCaps.set(ownerId, obj);
    if (this.redis && this.redisConnected) {
      await this.redis.set(this.rk(`cap:${ownerId}`), JSON.stringify(obj));
    }
  }

  async getHardCapAsync(ownerId: string): Promise<{ capUsd: number; alertPct: number; planId: string } | undefined> {
    if (this.redis && this.redisConnected) {
      const raw = await this.redis.get(this.rk(`cap:${ownerId}`));
      if (raw) {
        try {
          return JSON.parse(raw) as { capUsd: number; alertPct: number; planId: string };
        } catch {
          return undefined;
        }
      }
    }
    return this.hardCaps.get(ownerId);
  }

  // --- Idempotent Background Job Queue ---
  enqueueJob(params: {
    kind: BackgroundJob['kind'];
    ownerId: string;
    idempotencyKey: string;
    payload: Record<string, unknown>;
    status?: BackgroundJob['status'];
    maxAttempts?: number;
  }): { job: BackgroundJob; deduplicated: boolean } {
    const existingId = this.jobByIdempotency.get(`${params.ownerId}:${params.idempotencyKey}`);
    if (existingId && this.jobs.has(existingId)) {
      return { job: this.jobs.get(existingId)!, deduplicated: true };
    }

    const now = new Date().toISOString();
    const job: BackgroundJob = {
      id: `job_${crypto.randomBytes(6).toString('hex')}`,
      kind: params.kind,
      ownerId: params.ownerId,
      idempotencyKey: params.idempotencyKey,
      payload: params.payload,
      status: params.status || 'queued',
      attempts: 0,
      maxAttempts: params.maxAttempts ?? 3,
      nextRunAt: now,
      createdAt: now,
      updatedAt: now,
    };

    if (this.jobs.size > 5000) {
      const oldestKey = this.jobs.keys().next().value;
      if (oldestKey) {
        const oldJob = this.jobs.get(oldestKey);
        if (oldJob) this.jobByIdempotency.delete(`${oldJob.ownerId}:${oldJob.idempotencyKey}`);
        this.jobs.delete(oldestKey);
      }
    }

    this.jobs.set(job.id, job);
    this.jobByIdempotency.set(`${params.ownerId}:${params.idempotencyKey}`, job.id);
    if (this.redis && this.redisConnected) {
      void this.redis.set(this.rk(`job:${job.ownerId}:${job.idempotencyKey}`), JSON.stringify(job), 'EX', 7 * 86400).catch(() => {});
    }
    return { job, deduplicated: false };
  }

  listJobsForOwner(ownerId: string): BackgroundJob[] {
    return Array.from(this.jobs.values())
      .filter((j) => j.ownerId === ownerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getDiagnostics() {
    return {
      instanceId: INSTANCE_ID,
      storeMode: this.mode,
      redisConfigured: Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim().length > 0),
      redisConnected: this.redisConnected,
      multiInstanceReady: this.multiInstanceReady,
      redisLastError: this.redisLastError,
      multiInstanceWarning: this.multiInstanceReady
        ? null
        : 'Running with single-instance in-memory store. Start Redis and configure REDIS_URL before scaling past 1 instance.',
      activeSessions: this.sessions.size,
      maxSessions: this.maxSessions,
      activeLocks: this.activeLeases.size,
      registeredWidgets: this.widgets.size,
      queuedJobs: this.jobs.size,
    };
  }
}

export const stateStore = new DistributedStateStore();
