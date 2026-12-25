import crypto from 'crypto';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: 'voxdesk-server';
  event: string;
  requestId?: string;
  ownerId?: string;
  sessionId?: string;
  durationMs?: number;
  statusCode?: number;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEY_RE = /(api[-_]?key|secret|token|authorization|password|cookie|signature|card|cvv|otp|pin|phone|email)/i;

function scrubMeta(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[REDACTED-CARD]')
      .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
      .replace(/vxd_live_[A-Za-z0-9\-_]+/g, 'vxd_live_[REDACTED]')
      .slice(0, 500);
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => scrubMeta(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = scrubMeta(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

// Keep a bounded ring buffer of recent errors/metrics for operational health inspection
const recentErrors: StructuredLogEntry[] = [];
const MAX_RECENT_ERRORS = 100;
const metricsCounters: Record<string, number> = {
  httpRequests: 0,
  httpErrors5xx: 0,
  httpErrors4xx: 0,
  wsSessionsStarted: 0,
  wsSessionsCompleted: 0,
  wsSessionErrors: 0,
  securityEvents: 0,
  webhookVerificationsFailed: 0,
  rateLimitRejections: 0,
};

export function incrementMetric(name: keyof typeof metricsCounters, delta = 1): void {
  metricsCounters[name] = (metricsCounters[name] || 0) + delta;
}

export function getOperationalMetrics() {
  return {
    counters: { ...metricsCounters },
    recentErrorsCount: recentErrors.length,
    recentErrors: recentErrors.slice(0, 20),
    uptimeSec: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      heapUsed: Math.round(process.memoryUsage().heapUsed / (1024 * 1024)),
      heapTotal: Math.round(process.memoryUsage().heapTotal / (1024 * 1024)),
    },
  };
}

export function createCorrelationId(prefix = 'req'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function log(
  level: LogLevel,
  event: string,
  fields: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'event'> = {}
): void {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'voxdesk-server',
    event,
    ...(fields.requestId ? { requestId: fields.requestId } : {}),
    ...(fields.ownerId ? { ownerId: fields.ownerId } : {}),
    ...(fields.sessionId ? { sessionId: fields.sessionId } : {}),
    ...(typeof fields.durationMs === 'number' ? { durationMs: fields.durationMs } : {}),
    ...(typeof fields.statusCode === 'number' ? { statusCode: fields.statusCode } : {}),
    ...(fields.meta ? { meta: scrubMeta(fields.meta) as Record<string, unknown> } : {}),
  };

  if (level === 'error') {
    recentErrors.unshift(entry);
    if (recentErrors.length > MAX_RECENT_ERRORS) recentErrors.length = MAX_RECENT_ERRORS;
  }

  // Always emit single-line JSON for Cloud Run / Docker / Datadog ingestion
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (process.env.LOG_LEVEL === 'debug' || level !== 'debug') {
    console.log(line);
  }
}

export const logger = {
  debug: (event: string, fields?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'event'>) =>
    log('debug', event, fields),
  info: (event: string, fields?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'event'>) =>
    log('info', event, fields),
  warn: (event: string, fields?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'event'>) =>
    log('warn', event, fields),
  error: (event: string, fields?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'event'>) =>
    log('error', event, fields),
};
