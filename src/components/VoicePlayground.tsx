import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  ShieldCheck,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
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
import { LANGUAGE_LABELS } from '../data/voices';
import type {
  AgentLanguage,
  CallRecord,
  ToolCallLog,
  TranscriptTurn,
} from '../types/domain';

type CallPhase = 'idle' | 'connecting' | 'reconnecting' | 'active' | 'summarizing' | 'ended';

export const VoicePlayground: React.FC = () => {
  const {
    user,
    workspace,
    voices,
    selectedAgentId,
    setSelectedAgentId,
    getIdToken,
    addCallRecord,
    handleRealtimeMutation,
  } = useWorkspace();

  const agents = workspace?.agents || [];
  const selectedAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  const [chosenVoice, setChosenVoice] = useState<string>(selectedAgent?.voiceName || 'Zephyr');
  const [chosenLanguage, setChosenLanguage] = useState<AgentLanguage>(
    selectedAgent?.language || 'auto'
  );
  const [consentChecked, setConsentChecked] = useState<boolean>(false);

  const [phase, setPhase] = useState<CallPhase>('idle');
  const [muted, setMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [orbLevel, setOrbLevel] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [lastPlaybackLatencyMs, setLastPlaybackLatencyMs] = useState<number | null>(null);
  const [avgLatencyMs, setAvgLatencyMs] = useState<number | null>(null);
  const [p95LatencyMs, setP95LatencyMs] = useState<number | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [interimUser, setInterimUser] = useState('');
  const [interimAgent, setInterimAgent] = useState('');
  const [toolLogs, setToolLogs] = useState<ToolCallLog[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState<boolean>(false);
  const [noiseFilterEnabled, setNoiseFilterEnabled] = useState<boolean>(true);
  const [textDraft, setTextDraft] = useState('');
  const [callSummary, setCallSummary] = useState<{
    summary: string;
    sentiment: string;
    resolutionStatus: string;
    detectedLanguage?: string;
  } | null>(null);

  // Refs for audio graph & callbacks (avoid stale closures!)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const mutedRef = useRef<boolean>(false);
  const levelRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const callStartIsoRef = useRef<string>('');
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const toolLogsRef = useRef<ToolCallLog[]>([]);
  const avgLatencyRef = useRef<number>(0);
  const p95LatencyRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const userEndedRef = useRef<boolean>(false);
  const reconnectAttemptsRef = useRef<number>(0);
  const lastUserVoiceMsRef = useRef<number>(0);
  const awaitingPlaybackStartRef = useRef<boolean>(false);
  const hadSpeechRef = useRef<boolean>(false);
  const silenceFramesRef = useRef<number>(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Sync voice/language when switching agents while idle
  useEffect(() => {
    if (phase === 'idle' && selectedAgent) {
      setChosenVoice(selectedAgent.voiceName);
      setChosenLanguage(selectedAgent.language);
    }
  }, [selectedAgent, phase]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    transcriptRef.current = transcript;
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, interimUser, interimAgent]);

  useEffect(() => {
    toolLogsRef.current = toolLogs;
  }, [toolLogs]);

  // Cleanup resources on unmount
  useEffect(() => {
    return () => {
      stopMediaAndSocket();
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopQueuedPlayback = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    setIsSpeaking(false);
  };

  const stopMediaAndSocket = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopQueuedPlayback();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputGainRef.current) {
      outputGainRef.current.disconnect();
      outputGainRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.onstatechange = null;
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'session:end' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    hadSpeechRef.current = false;
    silenceFramesRef.current = 0;
    setAudioBlocked(false);
    levelRef.current = 0;
    setOrbLevel(0);
  };

  const handleEnableAudio = () => {
    if (outputCtxRef.current) {
      unlockAudioContext(outputCtxRef.current);
      if (outputCtxRef.current.state === 'running') {
        setAudioBlocked(false);
      }
    }
    if (inputCtxRef.current && inputCtxRef.current.state === 'suspended') {
      void inputCtxRef.current.resume().catch(() => {});
    }
  };

  const schedulePcmPlayback = (base64: string, sampleRate = 24000) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    if (outCtx.state === 'suspended') {
      setAudioBlocked(true);
      void outCtx
        .resume()
        .then(() => {
          if (outCtx.state === 'running') setAudioBlocked(false);
        })
        .catch(() => {
          setAudioBlocked(true);
        });
    }

    let float32: Float32Array;
    try {
      float32 = pcm16Base64ToFloat32(base64);
    } catch {
      return;
    }
    if (float32.length === 0) return;

    const rms = computeRms(float32);
    levelRef.current = rms;
    setOrbLevel(rms);
    setIsSpeaking(true);

    const safeRate = Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 24000;
    const buffer = outCtx.createBuffer(1, float32.length, safeRate);
    buffer.copyToChannel(float32 as unknown as Float32Array<ArrayBuffer>, 0);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    if (!outputGainRef.current) {
      const gain = outCtx.createGain();
      gain.gain.value = 1;
      gain.connect(outCtx.destination);
      outputGainRef.current = gain;
    }
    source.connect(outputGainRef.current);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    if (awaitingPlaybackStartRef.current && lastUserVoiceMsRef.current > 0) {
      const scheduleLeadMs = Math.max(0, (startAt - now) * 1000);
      const audibleE2eMs = Math.round(Date.now() - lastUserVoiceMsRef.current + scheduleLeadMs);
      if (audibleE2eMs > 20 && audibleE2eMs < 30000) {
        setLastPlaybackLatencyMs(audibleE2eMs);
      }
      awaitingPlaybackStartRef.current = false;
    }
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsSpeaking(false);
        levelRef.current = 0;
        setOrbLevel(0);
      }
    };
  };

  const finalizeAndSummarizeCall = async (overrideReason?: string) => {
    userEndedRef.current = true;
    const finalDuration = durationRef.current;
    const finalTranscript = [...transcriptRef.current];
    const finalTools = [...toolLogsRef.current];
    const endedAt = new Date().toISOString();
    stopMediaAndSocket();

    if (!selectedAgent || !user) {
      setPhase('ended');
      return;
    }

    setPhase('summarizing');
    let summaryObj = {
      summary: overrideReason || 'Call ended cleanly.',
      sentiment: 'neutral' as 'positive' | 'neutral' | 'negative',
      resolutionStatus: 'follow_up' as 'resolved' | 'follow_up' | 'escalated' | 'unresolved',
      detectedLanguage: chosenLanguage,
    };

    try {
      if (finalTranscript.some((t) => t.role !== 'system')) {
        const token = await getIdToken();
        const resp = await fetch('/api/call-summary', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            agentName: selectedAgent.name,
            industry: selectedAgent.industry,
            durationSec: finalDuration,
            transcript: finalTranscript.map((t) => ({ role: t.role, text: t.text })),
            toolCalls: finalTools.map((tc) => ({ name: tc.name, status: tc.status })),
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as typeof summaryObj;
          summaryObj = { ...summaryObj, ...data };
        }
      }
    } catch {
      // Keep concise fallback summary if summary request fails
    }

    setCallSummary(summaryObj);

    const estimatedCostUsd = Number(((finalDuration / 60) * 0.023).toFixed(5));
    const record: CallRecord = {
      id: `call_${Date.now()}`,
      ownerId: user.uid,
      agentId: selectedAgent.id,
      agentName: selectedAgent.name,
      industry: selectedAgent.industry,
      voiceName: chosenVoice,
      language: summaryObj.detectedLanguage || chosenLanguage,
      startedAt: callStartIsoRef.current || endedAt,
      endedAt,
      durationSec: finalDuration,
      avgLatencyMs: avgLatencyRef.current,
      p95LatencyMs: p95LatencyRef.current,
      channel: 'browser',
      estimatedCostUsd,
      turnCount: finalTranscript.filter((t) => t.role !== 'system').length,
      toolCallCount: finalTools.length,
      status: overrideReason ? 'dropped' : summaryObj.resolutionStatus === 'escalated' ? 'escalated' : 'completed',
      resolutionStatus: summaryObj.resolutionStatus,
      consentAccepted: true,
      summary: summaryObj.summary,
      sentiment: summaryObj.sentiment,
      transcript: finalTranscript,
      toolCalls: finalTools,
    };

    try {
      await addCallRecord(record);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save call history to Firestore.');
    }
    setPhase('ended');
  };

  const attachSocketAndAudio = async (
    stream: MediaStream,
    inputCtx: AudioContext,
    isResume: boolean
  ) => {
    if (!selectedAgent || !workspace) return;
    const idToken = await getIdToken();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
    wsRef.current = ws;

    const priorTranscriptSummary = isResume
      ? transcriptRef.current
          .slice(-8)
          .map((t) => `${t.role === 'user' ? 'Caller' : selectedAgent.name}: ${t.text}`)
          .join('\n')
      : '';

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'session:start',
          idToken,
          consentAccepted: true,
          isResume,
          priorTranscriptSummary,
          emergencyNumber: workspace.settings.emergencyNumber,
          voiceEngine: workspace.settings.voiceEngine || 'gemini_live',
          agent: selectedAgent,
          voiceName: chosenVoice,
          language: chosenLanguage,
          snapshot: {
            products: workspace.products,
            customers: workspace.customers,
            orders: workspace.orders,
            departments: workspace.departments,
            doctors: workspace.doctors,
            diagnosticTests: workspace.diagnosticTests,
            insuranceProviders: workspace.insuranceProviders,
            appointments: workspace.appointments,
            tickets: workspace.tickets,
            knowledgeDocs: workspace.knowledgeDocs,
          },
        })
      );
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data as string) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'session:ready') {
        reconnectAttemptsRef.current = 0;
        setPhase('active');
        if (!timerRef.current) {
          timerRef.current = window.setInterval(() => {
            durationRef.current += 1;
            setDurationSec(durationRef.current);
          }, 1000);
        }

        // Clean up any previous processor before re-attaching
        if (processorRef.current) {
          processorRef.current.disconnect();
          processorRef.current.onaudioprocess = null;
        }

        // Background-noise reduction chain: 85Hz High-Pass Filter -> Dynamics Compressor -> PCM Capture
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        if (noiseFilterEnabled) {
          const hp = inputCtx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 85;
          hp.Q.value = 0.7;

          const comp = inputCtx.createDynamicsCompressor();
          comp.threshold.value = -24;
          comp.knee.value = 18;
          comp.ratio.value = 3;
          comp.attack.value = 0.003;
          comp.release.value = 0.25;

          source.connect(hp);
          hp.connect(comp);
          comp.connect(processor);
        } else {
          source.connect(processor);
        }

        if (inputCtx.state === 'suspended') {
          void inputCtx.resume().catch(() => {});
        }
        const silentSink = inputCtx.createGain();
        silentSink.gain.value = 0;

        processor.onaudioprocess = (e) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const channelData = e.inputBuffer.getChannelData(0);
          if (mutedRef.current) return;
          const rms = computeRms(channelData);
          if (activeSourcesRef.current.size === 0) {
            levelRef.current = rms;
            setOrbLevel(rms);
            if (rms >= 0.012) {
              lastUserVoiceMsRef.current = Date.now();
              awaitingPlaybackStartRef.current = true;
            }
          }
          // Adaptive noise gate with trailing silence hangover so Gemini Live VAD detects end-of-speech
          if (noiseFilterEnabled && activeSourcesRef.current.size === 0) {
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
          const pcm16k = downsampleTo16k(channelData, inputCtx.sampleRate);
          const base64 = float32ToPcm16Base64(pcm16k);
          ws.send(JSON.stringify({ type: 'audio', data: base64 }));
        };

        processor.connect(silentSink);
        silentSink.connect(inputCtx.destination);
      } else if (type === 'audio' && typeof msg.data === 'string') {
        const sr = Number(msg.sampleRate || 24000);
        schedulePcmPlayback(msg.data, Number.isFinite(sr) && sr >= 8000 ? sr : 24000);
      } else if (type === 'interrupted') {
        stopQueuedPlayback();
        setInterimAgent('');
      } else if (type === 'latency') {
        const last = Number(msg.lastMs || 0);
        const avg = Number(msg.avgMs || 0);
        const p95 = Number(msg.p95Ms || 0);
        if (last > 0) setLastLatencyMs(last);
        if (avg > 0) {
          setAvgLatencyMs(avg);
          avgLatencyRef.current = avg;
        }
        if (p95 > 0) {
          setP95LatencyMs(p95);
          p95LatencyRef.current = p95;
        }
      } else if (type === 'security:flag') {
        setSecurityNotice(String(msg.reason || 'Sensitive or unsafe prompt pattern blocked.'));
      } else if (type === 'transcript:interim') {
        if (msg.role === 'user') {
          setInterimUser((prev) => prev + String(msg.text || ''));
        } else {
          setInterimAgent((prev) => prev + String(msg.text || ''));
        }
      } else if (type === 'transcript:commit') {
        const role = msg.role === 'user' ? 'user' : 'agent';
        const text = String(msg.text || '').trim();
        if (text) {
          if (role === 'user') setInterimUser('');
          else setInterimAgent('');
          setTranscript((prev) => [
            ...prev,
            {
              id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              role,
              text,
              timestamp: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            },
          ]);
        }
      } else if (type === 'tool:log' && msg.log) {
        setToolLogs((prev) => [msg.log as ToolCallLog, ...prev]);
      } else if (type === 'db:mutation' && msg.mutation) {
        void handleRealtimeMutation(
          msg.mutation as { type: string; order?: never; appointment?: never; ticket?: never }
        );
      } else if (type === 'error') {
        setErrorMsg(String(msg.message || 'Voice connection error occurred.'));
        if (
          msg.code === 'API_KEY_INVALID' ||
          msg.code === 'AUTH_REQUIRED' ||
          msg.code === 'CONSENT_REQUIRED' ||
          msg.code === 'MODEL_UNAVAILABLE' ||
          msg.code === 'RATE_LIMITED'
        ) {
          userEndedRef.current = true;
          stopMediaAndSocket();
          setPhase('idle');
        }
      } else if (type === 'session:closed') {
        if (!userEndedRef.current && reconnectAttemptsRef.current < 2 && mediaStreamRef.current && inputCtxRef.current) {
          reconnectAttemptsRef.current += 1;
          setPhase('reconnecting');
          const delayMs = 900 * reconnectAttemptsRef.current;
          window.setTimeout(() => {
            if (!userEndedRef.current && mediaStreamRef.current && inputCtxRef.current) {
              void attachSocketAndAudio(mediaStreamRef.current, inputCtxRef.current, true);
            }
          }, delayMs);
        } else {
          void finalizeAndSummarizeCall(String(msg.reason || 'Voice session closed by remote server.'));
        }
      }
    };

    ws.onerror = () => {
      if (!userEndedRef.current && reconnectAttemptsRef.current < 2 && mediaStreamRef.current && inputCtxRef.current) {
        reconnectAttemptsRef.current += 1;
        setPhase('reconnecting');
      } else {
        setErrorMsg('WebSocket connection to the voice server failed. Check your network and try again.');
        stopMediaAndSocket();
        setPhase('idle');
      }
    };
  };

  const startCall = async () => {
    if (!selectedAgent || !workspace || !user) return;
    setErrorMsg(null);
    setSecurityNotice(null);
    userEndedRef.current = false;
    reconnectAttemptsRef.current = 0;

    if (workspace.settings.recordingConsentRequired && !consentChecked) {
      setErrorMsg('Please confirm call recording and live transcription consent before starting.');
      return;
    }

    setPhase('connecting');
    setTranscript([]);
    setInterimUser('');
    setInterimAgent('');
    setToolLogs([]);
    setCallSummary(null);
    setDurationSec(0);
    durationRef.current = 0;
    setLastLatencyMs(null);
    setAvgLatencyMs(null);
    setP95LatencyMs(null);
    avgLatencyRef.current = 0;
    p95LatencyRef.current = 0;
    setMuted(false);
    setAudioBlocked(false);
    hadSpeechRef.current = false;
    silenceFramesRef.current = 0;
    callStartIsoRef.current = new Date().toISOString();

    // Create & unlock AudioContexts synchronously inside the click gesture (before any await)
    // so Chrome/Edge/Safari/iframes do not keep speaker output suspended.
    const inputCtx = createSafeAudioContext(16000);
    const outputCtx = createSafeAudioContext(24000);
    const outputGain = outputCtx.createGain();
    outputGain.gain.value = 1;
    outputGain.connect(outputCtx.destination);
    outputCtx.onstatechange = () => {
      setAudioBlocked(outputCtx.state !== 'running');
    };
    unlockAudioContext(inputCtx);
    unlockAudioContext(outputCtx);
    setAudioBlocked(outputCtx.state === 'suspended');
    inputCtxRef.current = inputCtx;
    outputCtxRef.current = outputCtx;
    outputGainRef.current = outputGain;
    nextStartTimeRef.current = outputCtx.currentTime;

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (micErr) {
        stopMediaAndSocket();
        setPhase('idle');
        setErrorMsg(
          micErr instanceof Error && micErr.name === 'NotAllowedError'
            ? 'Microphone access was denied. Please allow microphone permissions in your browser and try again.'
            : 'No microphone was detected or audio input is unavailable.'
        );
        return;
      }

      mediaStreamRef.current = stream;
      if (inputCtx.state === 'suspended') void inputCtx.resume().catch(() => {});
      if (outputCtx.state === 'suspended') {
        void outputCtx.resume().then(() => setAudioBlocked(outputCtx.state !== 'running')).catch(() => {});
      }

      await attachSocketAndAudio(stream, inputCtx, false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start voice call.');
      stopMediaAndSocket();
      setPhase('idle');
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textDraft.trim();
    if (!cleaned || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    lastUserVoiceMsRef.current = Date.now();
    awaitingPlaybackStartRef.current = true;
    wsRef.current.send(JSON.stringify({ type: 'user:text', text: cleaned }));
    setTextDraft('');
  };

  const orbState = errorMsg && phase === 'idle'
    ? 'error'
    : phase === 'connecting'
      ? 'connecting'
      : phase === 'active'
        ? muted
          ? 'muted'
          : isSpeaking
            ? 'speaking'
            : 'listening'
        : 'idle';

  const waveMode = phase !== 'active' ? 'idle' : isSpeaking ? 'agent' : 'user';

  const quickPrompts =
    selectedAgent?.industry === 'ecommerce'
      ? [
          'Track order ORD-10002',
          'Recommend wireless headphones under ₹8,000',
          'Cancel order ORD-10001',
          'What is your refund timeline for UPI?',
        ]
      : selectedAgent?.industry === 'hospital'
        ? [
            'Check cardiology doctor availability tomorrow',
            'Book Dr. Raghavendra Rao at 10:30 AM',
            'Do you accept Star Health cashless insurance?',
            'What are your lab fasting instructions?',
          ]
        : ['What are your working hours?', 'How can you help me today?'];

  return (
    <div className="space-y-6">
      {/* Configuration Bar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Voice Agent
            </label>
            <select
              value={selectedAgent?.id || ''}
              disabled={phase === 'active' || phase === 'connecting'}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
            >
              {agents.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.name} — {ag.businessName} ({ag.industry})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Voice Persona (Male / Female)
            </label>
            <select
              value={chosenVoice}
              disabled={phase === 'active' || phase === 'connecting'}
              onChange={(e) => setChosenVoice(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.gender === 'female' ? 'Female' : 'Male'} · {v.tone.split(',')[0]})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Conversation Language
            </label>
            <select
              value={chosenLanguage}
              disabled={phase === 'active' || phase === 'connecting'}
              onChange={(e) => setChosenLanguage(e.target.value as AgentLanguage)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
            >
              {Object.entries(LANGUAGE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Consent Gate */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={consentChecked}
              disabled={phase === 'active' || phase === 'connecting'}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
            />
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              I consent to browser microphone streaming, live transcription, and automated call summary storage in my workspace.
            </span>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={noiseFilterEnabled}
              disabled={phase === 'active' || phase === 'connecting'}
              onChange={(e) => setNoiseFilterEnabled(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
            />
            Noise filter (85 Hz HPF + compressor)
          </label>
        </div>
      </div>

      {/* Security / Prompt-injection Guard Notice */}
      {securityNotice && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">{securityNotice}</div>
        </div>
      )}

      {/* Blocked Audio Autoplay Notice */}
      {phase === 'active' && audioBlocked && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-sm text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2.5">
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Your browser paused speaker output for this call.</span>
          </div>
          <button
            type="button"
            onClick={handleEnableAudio}
            className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Enable Audio
          </button>
        </div>
      )}

      {/* Error Notice */}
      {errorMsg && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">{errorMsg}</div>
        </div>
      )}

      {/* Main Split Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Calling Stage */}
        <div className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              {phase === 'active' && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              )}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {phase === 'idle' && 'Ready to connect'}
                {phase === 'connecting' && 'Connecting to Gemini Live…'}
                {phase === 'reconnecting' && 'Reconnecting (preserving context)…'}
                {phase === 'active' && (isSpeaking ? `${selectedAgent?.name} speaking` : muted ? 'Microphone muted' : 'Listening')}
                {phase === 'summarizing' && 'Generating call summary…'}
                {phase === 'ended' && 'Call ended'}
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono tabular">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatDuration(durationSec)}
              </span>
              <span
                className="inline-flex items-center gap-1"
                title="Server chunk latency vs browser end-of-speech to scheduled audible playback"
              >
                <Zap className="w-3.5 h-3.5" />
                {lastLatencyMs ? `Srv ${lastLatencyMs}ms` : 'Srv —'}
                {lastPlaybackLatencyMs ? ` · Play ${lastPlaybackLatencyMs}ms` : ''}
              </span>
            </div>
          </div>

          <div className="my-6 flex flex-col items-center">
            <VoiceOrb
              state={orbState}
              level={orbLevel}
              avatarUrl={selectedAgent?.avatarUrl}
              agentName={selectedAgent?.name || 'AI'}
            />
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {selectedAgent?.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedAgent?.businessName} · {chosenVoice} · {chosenLanguage.toUpperCase()}
            </p>
          </div>

          {/* Live Waveform */}
          <div className="w-full px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 mb-6">
            <AudioWaveform
              levelRef={levelRef}
              active={phase === 'active' && (!muted || isSpeaking)}
              mode={waveMode}
            />
          </div>

          {/* Call Controls */}
          <div className="flex items-center justify-center gap-3 w-full">
            {phase === 'active' ? (
              <>
                <button
                  onClick={() => setMuted((m) => !m)}
                  className={`h-11 px-5 rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                    muted
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {muted ? 'Unmute' : 'Mute'}
                </button>
                <button
                  onClick={() => void finalizeAndSummarizeCall()}
                  className="h-11 px-6 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <PhoneOff className="w-4 h-4" />
                  End Call
                </button>
              </>
            ) : phase === 'connecting' || phase === 'summarizing' ? (
              <button
                disabled
                className="h-11 px-6 rounded-lg bg-blue-600/80 text-white text-sm font-medium inline-flex items-center gap-2"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                {phase === 'connecting' ? 'Starting Voice Session…' : 'Saving Summary…'}
              </button>
            ) : (
              <button
                onClick={() => void startCall()}
                className="h-11 px-7 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4" />
                Start Conversation
              </button>
            )}
          </div>

          {/* Metrics Strip */}
          <div className="w-full grid grid-cols-4 gap-2 mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 text-center">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Lat</div>
              <div className="text-sm font-semibold font-mono tabular text-slate-900 dark:text-slate-100 mt-0.5">
                {avgLatencyMs ? `${avgLatencyMs}ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">P95 Lat</div>
              <div className="text-sm font-semibold font-mono tabular text-slate-900 dark:text-slate-100 mt-0.5">
                {p95LatencyMs ? `${p95LatencyMs}ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Turns</div>
              <div className="text-sm font-semibold font-mono tabular text-slate-900 dark:text-slate-100 mt-0.5">
                {transcript.filter((t) => t.role !== 'system').length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Cost</div>
              <div className="text-sm font-semibold font-mono tabular text-slate-900 dark:text-slate-100 mt-0.5">
                ${((durationSec / 60) * 0.023).toFixed(4)}
              </div>
            </div>
          </div>

          {/* Hospital Safety Disclaimer */}
          {selectedAgent?.industry === 'hospital' && (
            <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed">
              Synthetic patient data only. Does not diagnose or prescribe. For emergencies, call 108 / 112 / 911 immediately.
            </p>
          )}
        </div>

        {/* Right: Transcript + Tool Calling Activity */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          {/* Live Transcript Panel */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[360px]">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Live Transcript
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Supports interruption & auto language switch
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {transcript.length === 0 && !interimUser && !interimAgent && (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                    Start a conversation and speak naturally through your microphone in English, Hindi, or Telugu.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {quickPrompts.slice(0, 3).map((prompt) => (
                      <span
                        key={prompt}
                        className="text-xs text-slate-500 dark:text-slate-400"
                      >
                        Try: “{prompt}”
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {transcript.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <span className="font-medium">
                      {turn.role === 'user' ? 'Caller' : selectedAgent?.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular">{turn.timestamp}</span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {turn.text}
                  </div>
                </div>
              ))}

              {interimUser && (
                <div className="flex flex-col items-end opacity-75">
                  <div className="text-[11px] text-slate-500 mb-1">Caller (speaking…)</div>
                  <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm bg-blue-600/80 text-white">
                    {interimUser}
                  </div>
                </div>
              )}

              {interimAgent && (
                <div className="flex flex-col items-start opacity-85">
                  <div className="text-[11px] text-slate-500 mb-1">{selectedAgent?.name} (speaking…)</div>
                  <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm bg-slate-100 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100">
                    {interimAgent}
                  </div>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Optional quick text message during active call */}
            <form
              onSubmit={handleSendText}
              className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={textDraft}
                disabled={phase !== 'active'}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder={
                  phase === 'active'
                    ? 'Optional: type an Order ID or message while speaking…'
                    : 'Start a voice call to speak or type'
                }
                className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={phase !== 'active' || !textDraft.trim()}
                className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white inline-flex items-center justify-center transition-colors"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Function Calling Activity */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col max-h-[260px]">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Function Calling Activity
                </h3>
              </div>
              <span className="text-xs font-mono tabular text-slate-500 dark:text-slate-400">
                {toolLogs.length} calls
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2.5">
              {toolLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  Database lookups, order updates, appointment bookings, and KB searches appear here in real time.
                </p>
              ) : (
                toolLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono font-medium text-blue-600 dark:text-blue-400">
                        {log.name}()
                      </span>
                      <span className="font-mono tabular text-slate-500 dark:text-slate-400">
                        {log.status === 'confirmation_required'
                          ? 'Confirmation Required'
                          : log.status === 'blocked_duplicate'
                            ? 'Duplicate Blocked'
                            : log.status === 'error'
                              ? 'Error'
                              : 'Executed'} · {log.durationMs}ms
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      Args: {JSON.stringify(log.args)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Automatic Post-Call Summary */}
      {callSummary && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Automatic Call Summary
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              · {callSummary.resolutionStatus} · {callSummary.sentiment} sentiment · Saved to Call History
            </span>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {callSummary.summary}
          </p>
        </div>
      )}
    </div>
  );
};
