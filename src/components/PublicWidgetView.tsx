import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Phone, PhoneOff, ShieldCheck, X } from 'lucide-react';
import { VoiceOrb } from './VoiceOrb';
import { AudioWaveform } from './AudioWaveform';
import {
  computeRms,
  createSafeAudioContext,
  downsampleTo16k,
  float32ToPcm16Base64,
  formatDuration,
  pcm16Base64ToFloat32,
  unlockAudioContext,
} from '../lib/audio';

interface WidgetSessionInfo {
  token: string;
  widget: {
    id: string;
    brandName: string;
    primaryColor: string;
    buttonLabel: string;
    welcomeText: string;
  };
  agent: {
    id: string;
    name: string;
    businessName: string;
    industry: string;
    voiceName: string;
    language: string;
    greetingMessage?: string;
  };
}

export const PublicWidgetView: React.FC<{ widgetId: string }> = ({ widgetId }) => {
  const [info, setInfo] = useState<WidgetSessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'active' | 'ended'>('idle');
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [orbLevel, setOrbLevel] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [caption, setCaption] = useState('');
  const [audioBlocked, setAudioBlocked] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const mutedRef = useRef(false);
  const levelRef = useRef(0);
  const hadSpeechRef = useRef(false);
  const silenceFramesRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const fetchWidgetSession = async (): Promise<WidgetSessionInfo | null> => {
    const resp = await fetch('/api/widget/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId }),
    });
    const data = (await resp.json()) as WidgetSessionInfo & { error?: string };
    if (!resp.ok) {
      throw new Error(data.error || 'Unable to initialize public voice widget.');
    }
    return data;
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchWidgetSession()
      .then((d) => {
        if (active && d) setInfo(d);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Widget unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widgetId]);

  const cleanup = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    for (const s of sourcesRef.current) {
      try { s.stop(); } catch { /* noop */ }
    }
    sourcesRef.current.clear();
    if (procRef.current) {
      procRef.current.disconnect();
      procRef.current.onaudioprocess = null;
      procRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (outputGainRef.current) { outputGainRef.current.disconnect(); outputGainRef.current = null; }
    if (inputCtxRef.current) { void inputCtxRef.current.close().catch(() => {}); inputCtxRef.current = null; }
    if (outputCtxRef.current) { outputCtxRef.current.onstatechange = null; void outputCtxRef.current.close().catch(() => {}); outputCtxRef.current = null; }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'session:end' }));
        }
        wsRef.current.close();
      } catch { /* noop */ }
      wsRef.current = null;
    }
    hadSpeechRef.current = false;
    silenceFramesRef.current = 0;
    setAudioBlocked(false);
    setSpeaking(false);
    setOrbLevel(0);
    levelRef.current = 0;
  };

  const enableAudio = () => {
    if (outputCtxRef.current) {
      unlockAudioContext(outputCtxRef.current);
      if (outputCtxRef.current.state === 'running') setAudioBlocked(false);
    }
    if (inputCtxRef.current && inputCtxRef.current.state === 'suspended') {
      void inputCtxRef.current.resume().catch(() => {});
    }
  };

  const playChunk = (b64: string, sampleRate = 24000) => {
    const out = outputCtxRef.current;
    if (!out) return;
    if (out.state === 'suspended') {
      setAudioBlocked(true);
      void out.resume().then(() => { if (out.state === 'running') setAudioBlocked(false); }).catch(() => {});
    }
    let f32: Float32Array;
    try {
      f32 = pcm16Base64ToFloat32(b64);
    } catch {
      return;
    }
    if (f32.length === 0) return;
    const rms = computeRms(f32);
    levelRef.current = rms;
    setOrbLevel(rms);
    setSpeaking(true);

    const safeRate = Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 24000;
    const buf = out.createBuffer(1, f32.length, safeRate);
    buf.copyToChannel(f32 as unknown as Float32Array<ArrayBuffer>, 0);
    const src = out.createBufferSource();
    src.buffer = buf;
    if (!outputGainRef.current) {
      const g = out.createGain();
      g.gain.value = 1;
      g.connect(out.destination);
      outputGainRef.current = g;
    }
    src.connect(outputGainRef.current);
    const startAt = Math.max(out.currentTime + 0.02, nextStartRef.current);
    src.start(startAt);
    nextStartRef.current = startAt + buf.duration;
    sourcesRef.current.add(src);
    src.onended = () => {
      sourcesRef.current.delete(src);
      if (sourcesRef.current.size === 0) {
        setSpeaking(false);
        setOrbLevel(0);
        levelRef.current = 0;
      }
    };
  };

  const startCall = async () => {
    if (!consent) {
      setError('Please confirm microphone & transcription consent to begin.');
      return;
    }
    setError(null);
    setCaption('');
    setDurationSec(0);
    setAudioBlocked(false);
    hadSpeechRef.current = false;
    silenceFramesRef.current = 0;
    setPhase('connecting');

    // Create & unlock AudioContexts synchronously on user click before any await
    const inputCtx = createSafeAudioContext(16000);
    const outputCtx = createSafeAudioContext(24000);
    const outputGain = outputCtx.createGain();
    outputGain.gain.value = 1;
    outputGain.connect(outputCtx.destination);
    outputCtx.onstatechange = () => setAudioBlocked(outputCtx.state !== 'running');
    unlockAudioContext(inputCtx);
    unlockAudioContext(outputCtx);
    setAudioBlocked(outputCtx.state === 'suspended');
    inputCtxRef.current = inputCtx;
    outputCtxRef.current = outputCtx;
    outputGainRef.current = outputGain;
    nextStartRef.current = outputCtx.currentTime;

    try {
      const fresh = await fetchWidgetSession();
      if (!fresh) { cleanup(); setPhase('idle'); return; }
      setInfo(fresh);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, sampleRate: 16000, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      if (inputCtx.state === 'suspended') void inputCtx.resume().catch(() => {});
      if (outputCtx.state === 'suspended') {
        void outputCtx.resume().then(() => setAudioBlocked(outputCtx.state !== 'running')).catch(() => {});
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: 'session:start',
          widgetToken: fresh.token,
          consentAccepted: true,
          voiceName: fresh.agent.voiceName,
          language: fresh.agent.language,
        }));
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try { msg = JSON.parse(ev.data as string) as Record<string, unknown>; } catch { return; }
        const t = String(msg.type || '');
        if (t === 'session:ready') {
          setPhase('active');
          let sec = 0;
          timerRef.current = window.setInterval(() => {
            sec += 1;
            setDurationSec(sec);
          }, 1000);
          const src = inputCtx.createMediaStreamSource(stream);
          const hp = inputCtx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 85;
          const proc = inputCtx.createScriptProcessor(4096, 1, 1);
          const silentSink = inputCtx.createGain();
          silentSink.gain.value = 0;
          procRef.current = proc;
          proc.onaudioprocess = (e) => {
            if (ws.readyState !== WebSocket.OPEN || mutedRef.current) return;
            const ch = e.inputBuffer.getChannelData(0);
            const rms = computeRms(ch);
            if (sourcesRef.current.size === 0) {
              levelRef.current = rms;
              setOrbLevel(rms);
              if (rms >= 0.005) {
                hadSpeechRef.current = true;
                silenceFramesRef.current = 0;
              } else if (hadSpeechRef.current) {
                silenceFramesRef.current += 1;
                if (silenceFramesRef.current > 6) {
                  hadSpeechRef.current = false;
                  silenceFramesRef.current = 0;
                  ws.send(JSON.stringify({ type: 'audio:end' }));
                  return;
                }
              } else {
                return;
              }
            }
            const pcm16k = downsampleTo16k(ch, inputCtx.sampleRate);
            ws.send(JSON.stringify({ type: 'audio', data: float32ToPcm16Base64(pcm16k) }));
          };
          src.connect(hp);
          hp.connect(proc);
          proc.connect(silentSink);
          silentSink.connect(inputCtx.destination);
        } else if (t === 'audio' && typeof msg.data === 'string') {
          const sr = Number(msg.sampleRate || 24000);
          playChunk(msg.data, Number.isFinite(sr) && sr >= 8000 ? sr : 24000);
        } else if (t === 'interrupted') {
          for (const s of sourcesRef.current) { try { s.stop(); } catch { /* noop */ } }
          sourcesRef.current.clear();
          if (outputCtxRef.current) nextStartRef.current = outputCtxRef.current.currentTime;
          setSpeaking(false);
        } else if (t === 'transcript:commit' && msg.role === 'agent') {
          setCaption(String(msg.text || ''));
        } else if (t === 'error') {
          setError(String(msg.message || 'Voice call error.'));
          cleanup();
          setPhase('idle');
        } else if (t === 'session:closed') {
          cleanup();
          setPhase('ended');
        }
      };

      ws.onerror = () => {
        setError('Unable to reach voice server.');
        cleanup();
        setPhase('idle');
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start call.');
      cleanup();
      setPhase('idle');
    }
  };

  const endCall = () => {
    cleanup();
    setPhase('ended');
  };

  const handleCloseFrame = () => {
    cleanup();
    window.parent?.postMessage({ type: 'voxdesk:close' }, '*');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-5 font-sans">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-sm font-semibold text-white">{info?.widget.brandName || 'VoxDesk Support'}</h1>
          <p className="text-[11px] text-slate-400">
            {info ? `${info.agent.name} · Voice Assistant` : 'Public Voice Widget'}
          </p>
        </div>
        <button
          onClick={handleCloseFrame}
          className="w-8 h-8 rounded-lg hover:bg-slate-800 inline-flex items-center justify-center text-slate-400 hover:text-white"
          aria-label="Close widget"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center text-center my-4">
        {loading ? (
          <Loader2 className="w-7 h-7 animate-spin text-blue-500" />
        ) : (
          <>
            <VoiceOrb
              state={
                error && phase === 'idle'
                  ? 'error'
                  : phase === 'connecting'
                    ? 'connecting'
                    : phase === 'active'
                      ? muted ? 'muted' : speaking ? 'speaking' : 'listening'
                      : 'idle'
              }
              level={orbLevel}
              agentName={info?.agent.name || 'AI'}
            />
            <div className="mt-4 font-mono tabular text-xs text-slate-400">
              {phase === 'active' ? formatDuration(durationSec) : phase === 'connecting' ? 'Connecting…' : phase === 'ended' ? 'Call Ended' : 'Ready to Talk'}
            </div>
            <p className="mt-2 text-xs text-slate-300 max-w-xs leading-relaxed">
              {caption || info?.widget.welcomeText || 'Speak naturally in English, Hindi, or Telugu.'}
            </p>
            <div className="w-full max-w-xs mt-5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800">
              <AudioWaveform levelRef={levelRef} active={phase === 'active' && (!muted || speaking)} mode={speaking ? 'agent' : 'user'} />
            </div>
          </>
        )}

        {phase === 'active' && audioBlocked && (
          <button
            type="button"
            onClick={enableAudio}
            className="mt-3 h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
          >
            Tap to Enable Speaker Audio
          </button>
        )}

        {error && (
          <p className="mt-4 text-xs text-red-400 bg-red-950/40 border border-red-900/60 rounded-lg px-3 py-2 max-w-xs">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3">
        {phase !== 'active' && !loading && (
          <label className="flex items-start gap-2 text-[11px] text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-600 text-blue-600"
            />
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              I consent to live microphone streaming for this support call.
            </span>
          </label>
        )}

        <div className="flex items-center justify-center gap-3">
          {phase === 'active' ? (
            <>
              <button
                onClick={() => setMuted((m) => !m)}
                className={`h-10 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${muted ? 'bg-amber-500 text-white' : 'bg-slate-800 text-slate-100'}`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                onClick={endCall}
                className="h-10 px-5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <PhoneOff className="w-4 h-4" />
                End Call
              </button>
            </>
          ) : (
            <button
              onClick={() => void startCall()}
              disabled={loading || phase === 'connecting' || !info}
              style={{ backgroundColor: info?.widget.primaryColor || '#2563EB' }}
              className="w-full h-11 rounded-lg text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {phase === 'connecting' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Phone className="w-4 h-4" />}
              {phase === 'connecting' ? 'Connecting…' : phase === 'ended' ? 'Start Another Call' : info?.widget.buttonLabel || 'Start Voice Call'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
