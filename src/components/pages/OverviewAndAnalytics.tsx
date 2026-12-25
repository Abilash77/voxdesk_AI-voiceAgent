import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Bot, Calendar, Clock, PhoneCall, ShoppingBag, Ticket, Zap } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatCurrency, formatDuration } from '../../lib/audio';

const COLORS = ['#2563EB', '#16A34A', '#D97706', '#DC2626', '#64748B'];

export const OverviewPage: React.FC = () => {
  const { workspace, setActivePage, setSelectedAgentId } = useWorkspace();

  const stats = useMemo(() => {
    const calls = workspace?.calls || [];
    const orders = workspace?.orders || [];
    const appts = workspace?.appointments || [];
    const tickets = workspace?.tickets || [];
    const agents = workspace?.agents || [];

    const avgLatency =
      calls.length > 0
        ? Math.round(
            calls.filter((c) => c.avgLatencyMs > 0).reduce((s, c) => s + c.avgLatencyMs, 0) /
              Math.max(1, calls.filter((c) => c.avgLatencyMs > 0).length)
          )
        : 0;
    const resolvedCalls = calls.filter((c) => c.resolutionStatus === 'resolved').length;
    const resolutionRate = calls.length > 0 ? Math.round((resolvedCalls / calls.length) * 100) : 0;
    const totalDuration = calls.reduce((s, c) => s + c.durationSec, 0);
    const totalOrderValue = orders.reduce((s, o) => s + o.totalAmount, 0);
    const openTickets = tickets.filter((t) => t.status !== 'resolved').length;
    const activeAppts = appts.filter((a) => a.status !== 'cancelled').length;

    return {
      totalCalls: calls.length,
      avgLatency,
      resolutionRate,
      totalDuration,
      activeAgents: agents.length,
      totalOrders: orders.length,
      totalOrderValue,
      openTickets,
      activeAppts,
    };
  }, [workspace]);

  const orderStatusData = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of workspace?.orders || []) {
      map.set(o.status, (map.get(o.status) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({
      name: name.replace(/_/g, ' '),
      value,
    }));
  }, [workspace?.orders]);

  const recentCalls = (workspace?.calls || []).slice(0, 5);
  const currency = workspace?.settings.currency || 'INR';

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Recorded Voice Calls</span>
            <PhoneCall className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular text-slate-900 dark:text-slate-100">
            {stats.totalCalls}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular">
            {formatDuration(stats.totalDuration)} total talk time
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Measured Avg Latency</span>
            <Zap className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular text-slate-900 dark:text-slate-100">
            {stats.avgLatency > 0 ? `${stats.avgLatency} ms` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.totalCalls > 0 ? 'First-audio response delay' : 'Measured during live calls'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Resolution Rate</span>
            <Bot className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular text-slate-900 dark:text-slate-100">
            {stats.totalCalls > 0 ? `${stats.resolutionRate}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular">
            {stats.activeAgents} configured agents
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Demo Database Value</span>
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular text-slate-900 dark:text-slate-100">
            {formatCurrency(stats.totalOrderValue, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular">
            {stats.totalOrders} orders · {stats.activeAppts} active appts
          </div>
        </div>
      </div>

      {/* Main Split: Ready Agents & Order Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ready Voice Agents
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Launch a live microphone call directly in your browser.
              </p>
            </div>
            <button
              onClick={() => setActivePage('create-agent')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Create Agent
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {(workspace?.agents || []).slice(0, 4).map((ag) => (
              <div
                key={ag.id}
                className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {ag.avatarUrl ? (
                    <img
                      src={ag.avatarUrl}
                      alt={ag.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-semibold text-sm shrink-0">
                      {ag.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {ag.name} — {ag.businessName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {ag.industry} · Voice {ag.voiceName} ({ag.voiceGender}) · Language {ag.language.toUpperCase()}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setSelectedAgentId(ag.id);
                    setActivePage('playground');
                  }}
                  className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  Test Call
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              E-commerce Order Status
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live distribution across {stats.totalOrders} database orders.
            </p>
          </div>
          <div className="flex-1 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orderStatusData} margin={{ top: 8, right: 8, left: -18, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94A3B8' }} angle={-20} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="value" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom: Recent Actual Calls + Quick Operational Counts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Call History
            </h3>
            <button
              onClick={() => setActivePage('call-history')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              View All
            </button>
          </div>
          {recentCalls.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No calls recorded yet. Metrics update automatically from actual live conversations.
              </p>
              <button
                onClick={() => setActivePage('playground')}
                className="mt-4 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                Start First Voice Call
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentCalls.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.agentName} · {c.resolutionStatus}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {c.summary}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    <div>{formatDuration(c.durationSec)}</div>
                    <div>{c.avgLatencyMs ? `${c.avgLatencyMs}ms` : '—'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Workspace Operations
          </h3>
          <button
            onClick={() => setActivePage('tickets')}
            className="w-full flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left"
          >
            <span className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <Ticket className="w-4 h-4 text-amber-500" />
              Open Support Tickets
            </span>
            <span className="font-mono tabular font-semibold text-slate-900 dark:text-slate-100">
              {stats.openTickets}
            </span>
          </button>
          <button
            onClick={() => setActivePage('appointments')}
            className="w-full flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left"
          >
            <span className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <Calendar className="w-4 h-4 text-emerald-500" />
              Scheduled Appointments
            </span>
            <span className="font-mono tabular font-semibold text-slate-900 dark:text-slate-100">
              {stats.activeAppts}
            </span>
          </button>
          <button
            onClick={() => setActivePage('knowledge-base')}
            className="w-full flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left"
          >
            <span className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <Clock className="w-4 h-4 text-blue-500" />
              Knowledge Base Docs
            </span>
            <span className="font-mono tabular font-semibold text-slate-900 dark:text-slate-100">
              {workspace?.knowledgeDocs.length || 0}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const AnalyticsPage: React.FC = () => {
  const { workspace, setActivePage } = useWorkspace();
  const calls = workspace?.calls || [];

  const byAgent = useMemo(() => {
    const map = new Map<string, { name: string; calls: number; avgLatency: number; sumLat: number; countLat: number }>();
    for (const c of calls) {
      const existing = map.get(c.agentName) || { name: c.agentName, calls: 0, avgLatency: 0, sumLat: 0, countLat: 0 };
      existing.calls += 1;
      if (c.avgLatencyMs > 0) {
        existing.sumLat += c.avgLatencyMs;
        existing.countLat += 1;
        existing.avgLatency = Math.round(existing.sumLat / existing.countLat);
      }
      map.set(c.agentName, existing);
    }
    return Array.from(map.values());
  }, [calls]);

  const sentimentData = useMemo(() => {
    const counts = { positive: 0, neutral: 0, negative: 0 };
    for (const c of calls) {
      counts[c.sentiment] = (counts[c.sentiment] || 0) + 1;
    }
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value }));
  }, [calls]);

  const resolutionData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of calls) {
      counts.set(c.resolutionStatus, (counts.get(c.resolutionStatus) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [calls]);

  if (calls.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No call analytics yet
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
          VoxDesk displays strictly measured latency, resolution rates, sentiment, and usage from actual recorded Gemini Live calls—no fabricated demo telemetry.
        </p>
        <button
          onClick={() => setActivePage('playground')}
          className="mt-5 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
        >
          Open Voice Playground
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Calls & Latency by Agent
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byAgent}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', color: '#F1F5F9', borderRadius: 8 }} />
                <Bar dataKey="avgLatency" name="Avg Latency (ms)" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Caller Sentiment Mix
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sentimentData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={4}>
                  {sentimentData.map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', color: '#F1F5F9', borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Resolution Breakdown
        </h3>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={resolutionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <Tooltip contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', color: '#F1F5F9', borderRadius: 8 }} />
              <Bar dataKey="value" name="Calls" fill="#16A34A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
