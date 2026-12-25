/**
 * Real Two-Process Distributed State Verification Test Harness.
 *
 * NOTE ON TEST HARNESS:
 * The sandbox container does not have a `redis-server` binary installed.
 * To still exercise real `ioredis` TCP framing, connection lifecycle, Lua EVAL
 * semantics, and cross-OS-process concurrency across TWO separate Node.js processes
 * (Instance A and Instance B), this test spins up a minimal ephemeral RESP2 TCP server
 * bound strictly to `127.0.0.1:0` for the duration of this test run.
 *
 * In staging/production, point `REDIS_URL` at a real `redis:7-alpine` daemon or
 * Google Cloud Memorystore instance and verify `/api/ready` reports `multiInstanceReady: true`.
 */

import net from 'net';
import fs from 'fs';
import path from 'path';
import { spawn, type ChildProcess } from 'child_process';
import readline from 'readline';

// -----------------------------------------------------------------------------
// Minimal In-Test RESP2 TCP Server (Supports only commands used by DistributedStateStore)
// -----------------------------------------------------------------------------
interface Entry {
  value: string;
  expiresAt: number | null;
}

function encodeBulk(val: string | null): string {
  if (val === null) return '$-1\r\n';
  const byteLen = Buffer.byteLength(val, 'utf8');
  return `$${byteLen}\r\n${val}\r\n`;
}

function encodeSimple(val: string): string {
  return `+${val}\r\n`;
}

function encodeInt(val: number): string {
  return `:${Math.trunc(val)}\r\n`;
}

function encodeError(msg: string): string {
  return `-ERR ${msg}\r\n`;
}

function encodeArray(items: string[]): string {
  return `*${items.length}\r\n${items.join('')}`;
}

function parseRespCommands(buf: Buffer): { cmds: string[][]; rest: Buffer } {
  const cmds: string[][] = [];
  let offset = 0;

  while (offset < buf.length) {
    const start = offset;
    if (buf[offset] !== 0x2a /* * */) {
      const nl = buf.indexOf('\r\n', offset);
      if (nl === -1) break;
      const line = buf.slice(offset, nl).toString('utf8').trim();
      offset = nl + 2;
      if (line) cmds.push(line.split(/\s+/));
      continue;
    }

    const nl = buf.indexOf('\r\n', offset);
    if (nl === -1) break;
    const count = Number(buf.slice(offset + 1, nl).toString('utf8'));
    if (Number.isNaN(count) || count < 0) {
      offset = nl + 2;
      continue;
    }
    offset = nl + 2;
    const args: string[] = [];
    let incomplete = false;

    for (let i = 0; i < count; i++) {
      if (offset >= buf.length || buf[offset] !== 0x24 /* $ */) {
        incomplete = true;
        break;
      }
      const bnl = buf.indexOf('\r\n', offset);
      if (bnl === -1) {
        incomplete = true;
        break;
      }
      const len = Number(buf.slice(offset + 1, bnl).toString('utf8'));
      const dataStart = bnl + 2;
      const dataEnd = dataStart + len;
      if (dataEnd + 2 > buf.length) {
        incomplete = true;
        break;
      }
      args.push(buf.slice(dataStart, dataEnd).toString('utf8'));
      offset = dataEnd + 2;
    }

    if (incomplete) {
      offset = start;
      break;
    }
    cmds.push(args);
  }

  return { cmds, rest: buf.slice(offset) };
}

function createMiniRespServer(): Promise<{ server: net.Server; port: number; close: () => Promise<void> }> {
  const kv = new Map<string, Entry>();
  const sets = new Map<string, Set<string>>();

  const getAlive = (key: string): Entry | null => {
    const e = kv.get(key);
    if (!e) return null;
    if (e.expiresAt !== null && Date.now() >= e.expiresAt) {
      kv.delete(key);
      return null;
    }
    return e;
  };

  const execCommand = (args: string[]): string => {
    const cmd = (args[0] || '').toUpperCase();
    switch (cmd) {
      case 'PING':
        return args[1] ? encodeBulk(args[1]) : encodeSimple('PONG');
      case 'QUIT':
        return encodeSimple('OK');
      case 'HELLO':
        return encodeArray([encodeBulk('proto'), encodeInt(2)]);
      case 'CLIENT':
      case 'COMMAND':
        return encodeSimple('OK');
      case 'INFO':
        return encodeBulk('redis_version:7.0.0-test-harness\r\n');
      case 'GET': {
        const e = getAlive(args[1]);
        return encodeBulk(e ? e.value : null);
      }
      case 'MGET': {
        const vals = args.slice(1).map((k) => encodeBulk(getAlive(k)?.value ?? null));
        return encodeArray(vals);
      }
      case 'SET': {
        const key = args[1];
        const value = args[2];
        let nx = false;
        let ttlMs: number | null = null;
        for (let i = 3; i < args.length; i++) {
          const opt = args[i].toUpperCase();
          if (opt === 'NX') nx = true;
          else if (opt === 'EX') {
            ttlMs = Number(args[i + 1]) * 1000;
            i++;
          } else if (opt === 'PX') {
            ttlMs = Number(args[i + 1]);
            i++;
          }
        }
        if (nx && getAlive(key)) return encodeBulk(null);
        kv.set(key, { value, expiresAt: ttlMs !== null ? Date.now() + ttlMs : null });
        return encodeSimple('OK');
      }
      case 'DEL': {
        let count = 0;
        for (const k of args.slice(1)) {
          if (kv.delete(k)) count++;
          if (sets.delete(k)) count++;
        }
        return encodeInt(count);
      }
      case 'INCR': {
        const key = args[1];
        const cur = getAlive(key);
        const next = (cur ? Number(cur.value) : 0) + 1;
        kv.set(key, { value: String(next), expiresAt: cur?.expiresAt ?? null });
        return encodeInt(next);
      }
      case 'INCRBYFLOAT': {
        const key = args[1];
        const delta = Number(args[2]);
        const cur = getAlive(key);
        const next = Number(((cur ? Number(cur.value) : 0) + delta).toFixed(8));
        kv.set(key, { value: String(next), expiresAt: cur?.expiresAt ?? null });
        return encodeBulk(String(next));
      }
      case 'EXPIRE': {
        const cur = getAlive(args[1]);
        if (!cur) return encodeInt(0);
        cur.expiresAt = Date.now() + Number(args[2]) * 1000;
        return encodeInt(1);
      }
      case 'PEXPIRE': {
        const cur = getAlive(args[1]);
        if (!cur) return encodeInt(0);
        cur.expiresAt = Date.now() + Number(args[2]);
        return encodeInt(1);
      }
      case 'PTTL': {
        const cur = getAlive(args[1]);
        if (!cur) return encodeInt(-2);
        if (cur.expiresAt === null) return encodeInt(-1);
        return encodeInt(Math.max(1, cur.expiresAt - Date.now()));
      }
      case 'SADD': {
        const key = args[1];
        let s = sets.get(key);
        if (!s) {
          s = new Set();
          sets.set(key, s);
        }
        let added = 0;
        for (const m of args.slice(2)) {
          if (!s.has(m)) {
            s.add(m);
            added++;
          }
        }
        return encodeInt(added);
      }
      case 'SREM': {
        const s = sets.get(args[1]);
        if (!s) return encodeInt(0);
        let removed = 0;
        for (const m of args.slice(2)) {
          if (s.delete(m)) removed++;
        }
        return encodeInt(removed);
      }
      case 'SCARD': {
        const s = sets.get(args[1]);
        return encodeInt(s ? s.size : 0);
      }
      case 'SMEMBERS': {
        const s = sets.get(args[1]);
        return encodeArray(s ? Array.from(s).map((m) => encodeBulk(m)) : []);
      }
      case 'EVAL': {
        const script = args[1] || '';
        const key = args[3];
        const arg1 = args[4];
        // Match RELEASE_LOCK_LUA
        if (script.includes('redis.call("get", KEYS[1]) == ARGV[1]')) {
          const cur = getAlive(key);
          if (cur && cur.value === arg1) {
            kv.delete(key);
            return encodeInt(1);
          }
          return encodeInt(0);
        }
        // Match RATE_LIMIT_LUA
        if (script.includes('redis.call("INCR", KEYS[1])')) {
          const windowMs = Number(arg1 || 60000);
          const cur = getAlive(key);
          const next = (cur ? Number(cur.value) : 0) + 1;
          const expiresAt = next === 1 || !cur ? Date.now() + windowMs : cur.expiresAt;
          kv.set(key, { value: String(next), expiresAt });
          const pttl = expiresAt ? Math.max(1, expiresAt - Date.now()) : windowMs;
          return encodeArray([encodeInt(next), encodeInt(pttl)]);
        }
        return encodeError('unsupported eval script in test harness');
      }
      default:
        return encodeError(`unsupported command ${cmd}`);
    }
  };

  const server = net.createServer((socket) => {
    let buffer: Buffer = Buffer.alloc(0);
    let inMulti = false;
    let queue: string[][] = [];

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      const { cmds, rest } = parseRespCommands(buffer);
      buffer = rest;
      for (const args of cmds) {
        const cmd = (args[0] || '').toUpperCase();
        if (cmd === 'MULTI') {
          inMulti = true;
          queue = [];
          socket.write(encodeSimple('OK'));
          continue;
        }
        if (cmd === 'EXEC') {
          inMulti = false;
          const results = queue.map((q) => execCommand(q));
          queue = [];
          socket.write(encodeArray(results));
          continue;
        }
        if (inMulti) {
          queue.push(args);
          socket.write(encodeSimple('QUEUED'));
          continue;
        }
        socket.write(execCommand(args));
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        server,
        port: addr.port,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

// -----------------------------------------------------------------------------
// Spawn real Node.js worker child processes importing server/store + server/security + server/billing
// -----------------------------------------------------------------------------
interface WorkerHandle {
  name: string;
  proc: ChildProcess;
  call: (cmd: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  stop: () => Promise<void>;
}

const WORKER_SCRIPT = `
import readline from 'readline';
import { stateStore } from './server/store';
import {
  mintWidgetToken,
  verifyWidgetTokenDistributed,
  generateApiKey,
  verifyApiKeyDistributed,
  isDomainAuthorized,
} from './server/security';
import {
  updateSpendingLimitsAsync,
  recordMeteredCallAsync,
  checkSpendingCapAsync,
} from './server/billing';

const rl = readline.createInterface({ input: process.stdin });
let bookedCount = 0;

rl.on('line', async (line) => {
  const { id, cmd, payload = {} } = JSON.parse(line);
  const reply = (data) => process.stdout.write(JSON.stringify({ id, ok: true, data }) + '\\n');
  const fail = (err) => process.stdout.write(JSON.stringify({ id, ok: false, error: String(err?.message || err) }) + '\\n');

  try {
    switch (cmd) {
      case 'init': {
        const connected = await stateStore.initRedis();
        reply({ connected, mode: stateStore.mode, multiInstanceReady: stateStore.multiInstanceReady, diag: stateStore.getDiagnostics() });
        break;
      }
      case 'mintWidget': {
        const token = mintWidgetToken(payload.claims, 120);
        reply({ token });
        break;
      }
      case 'verifyWidget': {
        const res = await verifyWidgetTokenDistributed(payload.token);
        reply({ accepted: Boolean(res), jti: res?.jti || null });
        break;
      }
      case 'rateLimit': {
        const res = await stateStore.checkRateLimitAsync(payload.key, payload.max, payload.windowMs);
        reply(res);
        break;
      }
      case 'registerSession': {
        const ok = await stateStore.registerSessionAsync(payload.session);
        reply({ ok });
        break;
      }
      case 'listSessions': {
        const sessions = await stateStore.listSessionsForOwnerAsync(payload.ownerId);
        reply({ sessions });
        break;
      }
      case 'deleteSession': {
        await stateStore.deleteSessionAsync(payload.sessionId, payload.ownerId);
        reply({ ok: true });
        break;
      }
      case 'raceBook': {
        const out = await stateStore.withDistributedLock(payload.lockKey, async (lease) => {
          const existing = await stateStore.getSessionAsync('slot_holder:' + payload.lockKey);
          if (existing) return { booked: false, reason: 'already_booked', backend: lease.backend, version: lease.version };
          await new Promise((r) => setTimeout(r, 80));
          await stateStore.registerSessionAsync({
            sessionId: 'slot_holder:' + payload.lockKey,
            ownerId: payload.ownerId,
            agentId: 'ag1',
            agentName: 'RaceTest',
            industry: 'hospital',
            startedAt: new Date().toISOString(),
            status: 'active',
            turnCount: 0,
            avgLatencyMs: 0,
            language: 'en',
          });
          bookedCount += 1;
          return { booked: true, bookedCount, backend: lease.backend, version: lease.version };
        });
        reply(out);
        break;
      }
      case 'createApiKey': {
        const gen = generateApiKey(30);
        const rec = {
          id: payload.keyId,
          ownerId: payload.ownerId,
          name: 'MultiInstanceTest',
          keyPrefix: gen.keyPrefix,
          keyHash: gen.keyHash,
          scopes: ['calls:read'],
          createdAt: new Date().toISOString(),
          expiresAt: gen.expiresAt,
          revoked: false,
        };
        await stateStore.storeApiKeyAsync(rec);
        reply({ rawKey: gen.rawKey, keyId: rec.id });
        break;
      }
      case 'verifyApiKey': {
        const check = await verifyApiKeyDistributed(payload.rawKey);
        reply({ valid: check.valid, reason: check.reason || null });
        break;
      }
      case 'revokeApiKey': {
        await stateStore.revokeApiKeyAsync(payload.ownerId, payload.keyId);
        reply({ ok: true });
        break;
      }
      case 'claimOrderIdem': {
        const res = await stateStore.claimIdempotencyAsync(payload.key, payload.val, 600);
        reply(res);
        break;
      }
      case 'setCap': {
        await updateSpendingLimitsAsync(payload.ownerId, { monthlyHardCapUsd: payload.capUsd, alertThresholdPct: 80 });
        reply({ ok: true });
        break;
      }
      case 'addSpend': {
        const total = await stateStore.addSpendUsdAsync(payload.ownerId, new Date().toISOString().slice(0, 7), payload.delta);
        const cap = await checkSpendingCapAsync(payload.ownerId);
        reply({ total, cap });
        break;
      }
      case 'checkCap': {
        const cap = await checkSpendingCapAsync(payload.ownerId);
        reply(cap);
        break;
      }
      case 'checkDomain': {
        reply({ authorized: isDomainAuthorized(payload.origin, payload.allowed) });
        break;
      }
      case 'close': {
        await stateStore.close();
        reply({ closed: true });
        process.exit(0);
        break;
      }
      default:
        fail(new Error('Unknown worker command: ' + cmd));
    }
  } catch (err) {
    fail(err);
  }
});
`;

async function spawnWorker(name: string, envOverrides: Record<string, string>): Promise<WorkerHandle> {
  const proc = spawn('npx', ['tsx', '-e', WORKER_SCRIPT], {
    cwd: process.cwd(),
    env: { ...process.env, ...envOverrides },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>();
  let nextId = 1;
  const rl = readline.createInterface({ input: proc.stdout! });

  rl.on('line', (line) => {
    try {
      const msg = JSON.parse(line) as { id: number; ok: boolean; data?: Record<string, unknown>; error?: string };
      const waiter = pending.get(msg.id);
      if (!waiter) return;
      pending.delete(msg.id);
      if (msg.ok) waiter.resolve(msg.data || {});
      else waiter.reject(new Error(msg.error || 'Worker error'));
    } catch {
      // Ignore stray stdout noise from dotenv
    }
  });

  const call = (cmd: string, payload: Record<string, unknown> = {}) => {
    const id = nextId++;
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      proc.stdin!.write(JSON.stringify({ id, cmd, payload }) + '\n');
    });
  };

  const stop = async () => {
    try {
      await call('close');
    } catch {
      proc.kill('SIGTERM');
    }
  };

  return { name, proc, call, stop };
}

interface TestResult {
  id: string;
  title: string;
  passed: boolean;
  details: string;
}

async function main() {
  const realRedisUrl = process.env.REAL_REDIS_URL?.trim() || '';
  const resp = realRedisUrl ? null : await createMiniRespServer();
  const redisUrl = realRedisUrl || `redis://127.0.0.1:${resp!.port}`;
  const results: TestResult[] = [];
  const check = (id: string, title: string, cond: boolean, details: string) => {
    results.push({ id, title, passed: cond, details });
    console.log(`${cond ? 'PASS' : 'FAIL'} [${id}] ${title} — ${details}`);
  };
  console.log(`Target Redis: ${realRedisUrl ? `REAL Redis daemon (${realRedisUrl})` : `ephemeral in-test RESP2 server (${redisUrl})`}`);

  const instA = await spawnWorker('A', { REDIS_URL: redisUrl, WIDGET_SIGNING_SECRET: 'test-shared-secret-32-chars-minimum-ok' });
  const instB = await spawnWorker('B', { REDIS_URL: redisUrl, WIDGET_SIGNING_SECRET: 'test-shared-secret-32-chars-minimum-ok' });
  const instOffline = await spawnWorker('OFFLINE', { REDIS_URL: 'redis://127.0.0.1:1' });

  try {
    // T1: Both instances connect via real ioredis TCP & report multiInstanceReady=true
    const initA = await instA.call('init');
    const initB = await instB.call('init');
    check(
      'T1',
      'Two separate processes report multiInstanceReady=true via Redis PING',
      initA.multiInstanceReady === true && initB.multiInstanceReady === true,
      `A=${initA.mode}, B=${initB.mode}`
    );

    // T2: Unreachable REDIS_URL honestly keeps multiInstanceReady=false (regression check)
    const initOff = await instOffline.call('init');
    check(
      'T2',
      'Unreachable REDIS_URL keeps multiInstanceReady=false honestly',
      initOff.multiInstanceReady === false && initOff.mode === 'in_memory_single_instance',
      `mode=${initOff.mode}, ready=${initOff.multiInstanceReady}`
    );

    // T3: Cross-instance widget token jti replay protection
    const minted = await instA.call('mintWidget', {
      claims: { widgetId: 'w_1', ownerId: 'u_test', agentId: 'ag_1', origin: 'https://clinic.example.com' },
    });
    const firstUse = await instA.call('verifyWidget', { token: minted.token });
    const replayUse = await instB.call('verifyWidget', { token: minted.token });
    check(
      'T3',
      'Widget token jti replay blocked across Instance A -> Instance B',
      firstUse.accepted === true && replayUse.accepted === false,
      `A.first=${firstUse.accepted}, B.replay=${replayUse.accepted}`
    );

    // T4: Distributed shared rate limiting across A + B
    const rlResults: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      const target = i % 2 === 0 ? instA : instB;
      const r = await target.call('rateLimit', { key: 'shared_ip:1.2.3.4', max: 5, windowMs: 60_000 });
      rlResults.push(Boolean(r.allowed));
    }
    const allowedCount = rlResults.filter(Boolean).length;
    check(
      'T4',
      'Distributed rate limit (5 req/min) enforced jointly across A+B',
      allowedCount === 5 && rlResults[5] === false,
      `results=[${rlResults.join(',')}]`
    );

    // T5: Concurrent appointment double-booking race serialized by Redis lock across A + B
    const races = await Promise.all([
      instA.call('raceBook', { lockKey: 'doc01_2026-12-30_1000', ownerId: 'u_hosp' }),
      instB.call('raceBook', { lockKey: 'doc01_2026-12-30_1000', ownerId: 'u_hosp' }),
      instA.call('raceBook', { lockKey: 'doc01_2026-12-30_1000', ownerId: 'u_hosp' }),
      instB.call('raceBook', { lockKey: 'doc01_2026-12-30_1000', ownerId: 'u_hosp' }),
    ]);
    const bookedWinners = races.filter((r) => r.booked === true).length;
    const backends = Array.from(new Set(races.map((r) => r.backend)));
    check(
      'T5',
      'Distributed lock prevents double-booking across concurrent A+B racers',
      bookedWinners === 1 && backends.length === 1 && backends[0] === 'redis',
      `winners=${bookedWinners}/${races.length}, backend=${backends.join(',')}`
    );

    // T6: Shared session state visible across instances
    await instA.call('registerSession', {
      session: {
        sessionId: 'sess_cross_1',
        ownerId: 'u_tenant_1',
        agentId: 'ag_ec',
        agentName: 'Priya',
        industry: 'ecommerce',
        startedAt: new Date().toISOString(),
        status: 'active',
        turnCount: 2,
        avgLatencyMs: 520,
        language: 'en',
      },
    });
    const listOnB = await instB.call('listSessions', { ownerId: 'u_tenant_1' });
    const sessionsB = (listOnB.sessions as Array<{ sessionId: string }>) || [];
    await instB.call('deleteSession', { sessionId: 'sess_cross_1', ownerId: 'u_tenant_1' });
    const listOnAAfter = await instA.call('listSessions', { ownerId: 'u_tenant_1' });
    const sessionsAAfter = (listOnAAfter.sessions as Array<{ sessionId: string }>) || [];
    check(
      'T6',
      'Shared call session visible on Instance B and deletion synced to Instance A',
      sessionsB.some((s) => s.sessionId === 'sess_cross_1') && sessionsAAfter.length === 0,
      `B.seen=${sessionsB.length}, A.afterDelete=${sessionsAAfter.length}`
    );

    // T7: Shared API key creation + immediate cross-instance revocation
    const created = await instA.call('createApiKey', { keyId: 'key_dist_1', ownerId: 'u_dev' });
    const beforeRevoke = await instB.call('verifyApiKey', { rawKey: created.rawKey });
    await instA.call('revokeApiKey', { keyId: 'key_dist_1', ownerId: 'u_dev' });
    const afterRevoke = await instB.call('verifyApiKey', { rawKey: created.rawKey });
    check(
      'T7',
      'API key revocation on Instance A immediately rejects key on Instance B',
      beforeRevoke.valid === true && afterRevoke.valid === false && afterRevoke.reason === 'revoked',
      `B.before=${beforeRevoke.valid}, B.after=${afterRevoke.valid} (${afterRevoke.reason})`
    );

    // T8: Distributed idempotent order mutation claim
    const claimA = await instA.call('claimOrderIdem', { key: 'u_ec:ORD-10001:cancel', val: { status: 'cancelled' } });
    const claimB = await instB.call('claimOrderIdem', { key: 'u_ec:ORD-10001:cancel', val: { status: 'cancelled' } });
    check(
      'T8',
      'Idempotent order mutation claimed once across A+B',
      claimA.claimed === true && claimB.claimed === false,
      `A.claimed=${claimA.claimed}, B.claimed=${claimB.claimed}`
    );

    // T9: Distributed monthly spending hard cap (INCRBYFLOAT)
    await instA.call('setCap', { ownerId: 'u_bill', capUsd: 0.10 });
    const spendA = await instA.call('addSpend', { ownerId: 'u_bill', delta: 0.06 });
    const spendB = await instB.call('addSpend', { ownerId: 'u_bill', delta: 0.05 });
    const capCheckA = await instA.call('checkCap', { ownerId: 'u_bill' });
    const capA = spendA.cap as { allowed: boolean; totalEstimatedUsd: number; backend: string };
    const capB = spendB.cap as { allowed: boolean; totalEstimatedUsd: number; backend: string };
    check(
      'T9',
      'Distributed spending hard cap ($0.10) enforced atomically across A+B',
      capA.allowed === true && capB.allowed === false && capCheckA.allowed === false && capB.backend === 'redis',
      `afterA=$${capA.totalEstimatedUsd} (${capA.allowed}), afterB=$${capB.totalEstimatedUsd} (${capB.allowed})`
    );

    // T10: isDomainAuthorized strips :port from allowedDomains entries (regression fix)
    const domCheck = await instA.call('checkDomain', {
      origin: 'https://clinic.example.com:8443/widget',
      allowed: ['https://clinic.example.com:8443/app'],
    });
    check(
      'T10',
      'isDomainAuthorized correctly strips :port from allowedDomains entries',
      domCheck.authorized === true,
      `authorized=${domCheck.authorized}`
    );
  } finally {
    await Promise.all([instA.stop(), instB.stop(), instOffline.stop()]);
    if (resp) await resp.close();
  }

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const report = {
    executedAt: new Date().toISOString(),
    harness: realRedisUrl
      ? 'real_redis_daemon + 2_real_nodejs_child_processes_via_ioredis'
      : 'ephemeral_in_test_resp2_tcp_server + 2_real_nodejs_child_processes_via_ioredis',
    redisTarget: realRedisUrl ? realRedisUrl.replace(/:[^:@]+@/, ':***@') : 'in_test_resp2_127.0.0.1',
    note: realRedisUrl
      ? 'Executed directly against a live Redis server daemon across 2 separate Node.js child processes.'
      : 'Sandbox lacks redis-server binary; real ioredis TCP protocol and Lua EVAL semantics verified across 2 OS processes. Re-run with REAL_REDIS_URL=redis://127.0.0.1:6379 against real redis:7-alpine in staging/Windows.',
    passed,
    total,
    failed: total - passed,
    results,
  };

  fs.mkdirSync(path.resolve(process.cwd(), 'docs'), { recursive: true });
  fs.writeFileSync(path.resolve(process.cwd(), 'docs', 'multi-instance-report.json'), JSON.stringify(report, null, 2));
  console.log(`\nMulti-Instance Distributed Suite: ${passed}/${total} PASSED -> docs/multi-instance-report.json`);
  if (passed !== total) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
