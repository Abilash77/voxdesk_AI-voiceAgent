import React, { useEffect, useState } from 'react';
import { Download, PhoneCall, Radio, Search } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatDuration } from '../../lib/audio';
import type { LiveSessionInfo } from '../../types/domain';

export const LiveCallsPage: React.FC = () => {
  const { user, getIdToken, setActivePage } = useWorkspace();
  const [sessions, setSessions] = useState<LiveSessionInfo[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) return;
    let ws: WebSocket | null = null;
    let cancelled = false;

    const connect = async () => {
      try {
        const token = await getIdToken();
        if (cancelled) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-monitor`);
        ws.onopen = () => {
          setConnected(true);
          ws?.send(JSON.stringify({ type: 'auth', idToken: token }));
        };
        ws.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data as string) as { type?: string; sessions?: LiveSessionInfo[] };
            if (msg.type === 'live_sessions' && Array.isArray(msg.sessions)) {
              setSessions(msg.sessions);
            }
          } catch {
            // Ignore malformed message
          }
        };
        ws.onclose = () => setConnected(false);
      } catch {
        setConnected(false);
      }
    };

    void connect();
    return () => {
      cancelled = true;
      ws?.close();
    };
  }, [user, getIdToken]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <Radio className={`w-4 h-4 ${connected ? 'text-emerald-500' : 'text-slate-400'}`} />
          <span>{connected ? 'Live monitor connected via WebSocket' : 'Connecting to live monitor…'}</span>
        </div>
        <span className="font-mono tabular">{sessions.length} active calls</span>
      </div>

      {sessions.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <PhoneCall className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No active calls right now
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Open the Voice Playground in this or another tab to place a live Gemini call and watch session telemetry stream here in real time.
          </p>
          <button
            onClick={() => setActivePage('playground')}
            className="mt-5 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
          >
            Start Call in Playground
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((s) => (
            <div
              key={s.sessionId}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {s.agentName} ({s.industry})
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-500">{s.sessionId}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-4 text-xs font-mono tabular">
                <div>
                  <div className="text-slate-500 font-sans">Status</div>
                  <div className="text-slate-900 dark:text-slate-100 capitalize mt-0.5">{s.status}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Turns</div>
                  <div className="text-slate-900 dark:text-slate-100 mt-0.5">{s.turnCount}</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Avg Latency</div>
                  <div className="text-slate-900 dark:text-slate-100 mt-0.5">
                    {s.avgLatencyMs ? `${s.avgLatencyMs} ms` : '—'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const CallHistoryPage: React.FC = () => {
  const { workspace, setActivePage } = useWorkspace();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const calls = (workspace?.calls || []).filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.agentName} ${c.industry} ${c.summary} ${c.resolutionStatus}`.toLowerCase().includes(q);
  });
  const selected = calls.find((c) => c.id === selectedId) || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search calls by agent or summary…"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
        <span className="text-xs font-mono tabular text-slate-500">{calls.length} recorded calls</span>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        {calls.length === 0 ? (
          <div className="py-14 text-center px-6">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No completed calls found. Start a voice session in the Playground to log calls here.
            </p>
            <button
              onClick={() => setActivePage('playground')}
              className="mt-4 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Open Voice Playground
            </button>
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-medium">Agent</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Language</th>
                <th className="py-3 px-4 font-medium text-right">Duration</th>
                <th className="py-3 px-4 font-medium text-right">Latency</th>
                <th className="py-3 px-4 font-medium">Outcome</th>
                <th className="py-3 px-4 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {calls.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelectedId(c.id === selectedId ? null : c.id)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {c.agentName}
                  </td>
                  <td className="py-3 px-4 font-mono tabular text-xs text-slate-500 whitespace-nowrap">
                    {new Date(c.startedAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-xs uppercase text-slate-600 dark:text-slate-300">
                    {c.language}
                  </td>
                  <td className="py-3 px-4 font-mono tabular text-xs text-right text-slate-700 dark:text-slate-300">
                    {formatDuration(c.durationSec)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular text-xs text-right text-slate-700 dark:text-slate-300">
                    {c.avgLatencyMs ? `${c.avgLatencyMs}ms` : '—'}
                  </td>
                  <td className="py-3 px-4 text-xs capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {c.resolutionStatus} · {c.sentiment}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                    {c.summary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selected.agentName} — Call Detail ({selected.id})
            </h4>
            <span className="text-xs text-slate-500">
              {selected.turnCount} turns · {selected.toolCallCount} tool calls · Consent recorded
            </span>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{selected.summary}</p>
        </div>
      )}
    </div>
  );
};

export const TranscriptsPage: React.FC = () => {
  const { workspace } = useWorkspace();
  const calls = workspace?.calls || [];
  const [selectedId, setSelectedId] = useState<string>(calls[0]?.id || '');
  const activeCall = calls.find((c) => c.id === selectedId) || calls[0];

  const downloadTranscript = () => {
    if (!activeCall) return;
    const text = [
      `VoxDesk Call Transcript — ${activeCall.id}`,
      `Agent: ${activeCall.agentName} (${activeCall.industry})`,
      `Date: ${activeCall.startedAt}`,
      `Duration: ${formatDuration(activeCall.durationSec)}`,
      `Avg Latency: ${activeCall.avgLatencyMs}ms`,
      `Summary: ${activeCall.summary}`,
      '',
      '--- Transcript ---',
      ...activeCall.transcript.map((t) => `[${t.timestamp}] ${t.role.toUpperCase()}: ${t.text}`),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCall.id}-transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (calls.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
        Transcripts from live Gemini voice sessions will appear here automatically after each call ends.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
        {calls.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedId(c.id)}
            className={`w-full text-left p-4 transition-colors ${
              activeCall?.id === c.id
                ? 'bg-blue-50 dark:bg-blue-950/30'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
            }`}
          >
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{c.agentName}</div>
            <div className="text-xs font-mono tabular text-slate-500 mt-0.5">
              {new Date(c.startedAt).toLocaleDateString()} · {formatDuration(c.durationSec)} · {c.turnCount} turns
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{c.summary}</div>
          </button>
        ))}
      </div>

      <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col max-h-[640px]">
        {activeCall && (
          <>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeCall.agentName} — {activeCall.id}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeCall.resolutionStatus} · {activeCall.language.toUpperCase()} · {activeCall.toolCallCount} tool calls
                </p>
              </div>
              <button
                onClick={downloadTranscript}
                className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export TXT
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {activeCall.transcript.map((t) => (
                <div key={t.id} className="text-sm">
                  <div className="text-xs text-slate-500 font-mono mb-0.5">
                    {t.role === 'user' ? 'Caller' : activeCall.agentName} · {t.timestamp}
                  </div>
                  <div className="text-slate-800 dark:text-slate-200 leading-relaxed">{t.text}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
