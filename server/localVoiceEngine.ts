import { LIVE_MODEL, ESTIMATED_COST_PER_MIN_USD, hasGeminiKey } from './gemini';

export type VoiceEngineId = 'gemini_live' | 'local_engine';

export interface LocalVoiceEngineHealth {
  configured: boolean;
  reachable: boolean;
  url: string | null;
  status: 'online' | 'offline' | 'unconfigured';
  latencyMs?: number;
  pipeline?: string;
  models?: {
    vad?: string;
    stt?: string;
    llm?: string;
    tts?: string;
  };
  error?: string;
}

export interface VoiceEngineComparisonEntry {
  id: VoiceEngineId;
  name: string;
  default: boolean;
  available: boolean;
  status: 'online' | 'offline' | 'unconfigured';
  pipeline: string;
  estimatedAiCostPerMinUsd: string;
  hardwareRequirement: string;
  privacyNote: string;
  languages: string;
  notes: string;
}

function getLocalWorkerBaseUrl(): string | null {
  const raw = process.env.LOCAL_VOICE_ENGINE_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, '');
}

export function getLocalVoiceWorkerWsUrl(): string | null {
  const base = getLocalWorkerBaseUrl();
  if (!base) return null;
  if (base.startsWith('https://')) return `wss://${base.slice('https://'.length)}/ws/voice`;
  if (base.startsWith('http://')) return `ws://${base.slice('http://'.length)}/ws/voice`;
  if (base.startsWith('wss://') || base.startsWith('ws://')) return base;
  return null;
}

/**
 * Probes an optional self-hosted open-source voice worker (Silero VAD + Faster Whisper +
 * Ollama + Piper/Kokoro TTS). Never fakes online status when unreachable.
 */
export async function probeLocalVoiceEngine(timeoutMs = 2000): Promise<LocalVoiceEngineHealth> {
  const base = getLocalWorkerBaseUrl();
  if (!base) {
    return {
      configured: false,
      reachable: false,
      url: null,
      status: 'unconfigured',
      error: 'LOCAL_VOICE_ENGINE_URL is not configured. Start the worker from /local-voice-engine/ to enable.',
    };
  }

  const httpUrl = base.replace(/^ws(s?):\/\//, 'http$1://');
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${httpUrl}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        configured: true,
        reachable: false,
        url: base,
        status: 'offline',
        latencyMs,
        error: `Worker responded with HTTP ${res.status}.`,
      };
    }
    const body = (await res.json().catch(() => ({}))) as {
      pipeline?: string;
      models?: LocalVoiceEngineHealth['models'];
    };
    return {
      configured: true,
      reachable: true,
      url: base,
      status: 'online',
      latencyMs,
      pipeline: body.pipeline || 'Silero VAD + Faster Whisper + Ollama + Piper/Kokoro TTS',
      models: body.models,
    };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      url: base,
      status: 'offline',
      error: err instanceof Error ? err.message.slice(0, 160) : 'Worker unreachable.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getVoiceEnginesStatusPayload() {
  const defaultEngine: VoiceEngineId =
    process.env.VOICE_ENGINE_DEFAULT === 'local_engine' ? 'local_engine' : 'gemini_live';
  const localHealth = await probeLocalVoiceEngine();
  const geminiOnline = hasGeminiKey();

  const engines: VoiceEngineComparisonEntry[] = [
    {
      id: 'gemini_live',
      name: 'Gemini Live (Cloud Default)',
      default: defaultEngine === 'gemini_live',
      available: geminiOnline,
      status: geminiOnline ? 'online' : 'unconfigured',
      pipeline: `${LIVE_MODEL} (native speech-to-speech WebSocket)`,
      estimatedAiCostPerMinUsd: `$${ESTIMATED_COST_PER_MIN_USD.toFixed(3)} linear ($0.025–$0.055/min context-adjusted)`,
      hardwareRequirement: 'Zero GPU required (runs on 1 vCPU / 512 MB–1 GB RAM container)',
      privacyNote: 'Free tier may review prompts; use paid tier with DPA for customer PII.',
      languages: 'English, Hindi, Telugu, mixed code-switching',
      notes: 'Recommended default for lowest latency (~519 ms P50 chunk-end probe) and zero self-hosted GPU ops.',
    },
    {
      id: 'local_engine',
      name: 'Self-Hosted Open-Source Voice Worker (Optional)',
      default: defaultEngine === 'local_engine',
      available: localHealth.reachable,
      status: localHealth.status,
      pipeline: localHealth.pipeline || 'Silero VAD + Faster Whisper + Ollama + Piper/Kokoro TTS',
      estimatedAiCostPerMinUsd: '$0 API token cost (infra only: ~$0.008–$0.04/min GPU amort.)',
      hardwareRequirement: '8–16 GB RAM CPU minimum (slow); NVIDIA T4/L4 GPU recommended for real-time turns',
      privacyNote: 'Audio & transcripts stay strictly on your private VPC / on-prem host.',
      languages: 'English, Hindi (Whisper/Piper limited Telugu prosody vs Gemini Live)',
      notes: localHealth.reachable
        ? `Worker online (${localHealth.latencyMs} ms health check).`
        : localHealth.error || 'Worker offline.',
    },
  ];

  return {
    defaultEngine,
    engines,
    localWorker: localHealth,
  };
}
