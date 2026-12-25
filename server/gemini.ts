import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY || '';

// Standard Interactions API client (summaries, PDF extraction, KB processing)
export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated Live API client: BidiGenerateContent and /voices require v1beta
export const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated Audio/TTS client: gemini-3.8-flash-lite-tts requires v1beta
export const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const LIVE_MODEL = 'gemini-4-live';
export const TEXT_MODEL = 'gemini-helium';
export const TTS_PREVIEW_MODEL = 'gemini-3.8-flash-lite-tts';

export const VERIFIED_MODEL_REGISTRY = [
  {
    id: LIVE_MODEL,
    role: 'Real-time bidirectional voice & tool calling',
    tier: 'free_tier_with_privacy_caveat',
    endpoint: 'v1beta Live API',
    pricing: {
      audioInputPer1MTokensUsd: 3.0,
      audioOutputPer1MTokensUsd: 12.0,
      textInputPer1MTokensUsd: 0.75,
      textOutputPer1MTokensUsd: 4.5,
      estAudioInputPerMinUsd: 0.005,
      estAudioOutputPerMinUsd: 0.018,
      estLinearPerMinUsd: 0.023,
    },
  },
  {
    id: TEXT_MODEL,
    role: 'Call summaries & PDF text extraction',
    tier: 'free_tier_with_privacy_caveat',
    endpoint: 'Interactions API',
    pricing: {
      textInputPer1MTokensUsd: 1.5,
      textOutputPer1MTokensUsd: 7.5,
    },
  },
  {
    id: TTS_PREVIEW_MODEL,
    role: 'Agent voice preview playback',
    tier: 'free_tier_with_privacy_caveat',
    endpoint: 'v1beta Interactions API',
    pricing: {
      textInputPer1MTokensUsd: 0.5,
      audioOutputPer1MTokensUsd: 6.0,
    },
  },
];

// Official paid-tier linear baseline for Gemini 4 Live (audio in ~$0.005/min + audio out ~$0.018/min).
// NOTE: Previously understated at $0.008/min. Multi-turn WebSocket context rebilling pushes long calls to ~$0.025-$0.055/min.
export const LIVE_AUDIO_IN_PER_MIN_USD = 0.005;
export const LIVE_AUDIO_OUT_PER_MIN_USD = 0.018;
export const ESTIMATED_COST_PER_MIN_USD = Number((LIVE_AUDIO_IN_PER_MIN_USD + LIVE_AUDIO_OUT_PER_MIN_USD).toFixed(4)); // 0.023
export const LONG_CALL_CONTEXT_MULTIPLIER = 1.6;
export const FREE_TIER_PRIVACY_WARNING =
  'Google AI Studio Free Tier has strict rate limits and prompts/audio may be used to improve models. Do NOT process real customer/patient PII without Paid Tier billing and a signed DPA.';

export function estimateLiveCallCostUsd(durationSec: number, turnCount = 0): {
  linearBaselineUsd: number;
  contextAdjustedUsd: number;
  multiplierApplied: number;
} {
  const minutes = Math.max(0, durationSec) / 60;
  const linearBaselineUsd = Number((minutes * ESTIMATED_COST_PER_MIN_USD).toFixed(5));
  // Each turn re-bills accumulated conversation context on bidirectional Live WebSockets
  const multiplierApplied =
    minutes > 3 || turnCount > 10 ? LONG_CALL_CONTEXT_MULTIPLIER : minutes > 1 || turnCount > 4 ? 1.25 : 1.0;
  const contextAdjustedUsd = Number((linearBaselineUsd * multiplierApplied).toFixed(5));
  return { linearBaselineUsd, contextAdjustedUsd, multiplierApplied };
}

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function formatGeminiError(err: unknown): { code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || !hasGeminiKey()) {
    return {
      code: 'API_KEY_INVALID',
      message: 'Gemini API key is missing or invalid. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      code: 'QUOTA_EXCEEDED',
      message: 'Gemini free-tier quota or rate limit was reached. Please wait a moment and try again. No automatic switch to paid APIs was made.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      code: 'MODEL_UNAVAILABLE',
      message: `The requested Gemini model (${LIVE_MODEL}) returned not found. Verify model availability on the v1beta Live API endpoint.`,
    };
  }
  return {
    code: 'UPSTREAM_ERROR',
    message: raw.slice(0, 280),
  };
}
