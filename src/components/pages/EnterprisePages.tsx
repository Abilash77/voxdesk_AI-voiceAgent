import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  PhoneCall,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type {
  ApiKeyMeta,
  CallQueueItem,
  Organization,
  TeamMember,
  WidgetConfig,
} from '../../types/domain';

// -----------------------------------------------------------------------------
// 1. Optional Telephony & Call Queue Page (Phase 4)
// -----------------------------------------------------------------------------
export const TelephonyPage: React.FC = () => {
  const { workspace, saveCallQueue, getIdToken } = useWorkspace();
  const [health, setHealth] = useState<{ twilio: boolean; exotel: boolean; sip: boolean; liveCallingEnabled?: boolean } | null>(null);
  const [optOuts, setOptOuts] = useState<Array<{ phoneNumber: string; reason: string; addedAt: string }>>([]);
  const [dndPhone, setDndPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [type, setType] = useState<CallQueueItem['type']>('callback');
  const [scheduledAt, setScheduledAt] = useState('');
  const [consentVerified, setConsentVerified] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState(workspace?.agents[0]?.id || '');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { telephony?: { twilio: boolean; exotel: boolean; sip: boolean; liveCallingEnabled?: boolean } }) => {
        if (d.telephony) setHealth(d.telephony);
      })
      .catch(() => {});
    void getIdToken().then((token) => {
      if (!token) return;
      fetch('/api/telephony/opt-outs', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d: { optOuts?: Array<{ phoneNumber: string; reason: string; addedAt: string }> }) => {
          if (d.optOuts) setOptOuts(d.optOuts);
        })
        .catch(() => {});
    });
  }, [getIdToken]);

  const queue = workspace?.callQueue || [];
  const agents = workspace?.agents || [];
  const twimlUrl = `${window.location.origin}/api/telephony/twilio/voice`;
  const statusUrl = `${window.location.origin}/api/telephony/twilio/status`;

  const handleQueueAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !phoneNumber.trim()) return;
    if (type !== 'inbound_routing' && !consentVerified) {
      setMsg('Explicit outbound caller consent is required before scheduling a call.');
      return;
    }
    const item: CallQueueItem = {
      id: `q_${Date.now()}`,
      direction: type === 'inbound_routing' ? 'inbound' : 'outbound',
      type,
      contactName: contactName.trim(),
      phoneNumber: phoneNumber.trim(),
      agentId: selectedAgentId || agents[0]?.id || '',
      scheduledAt: scheduledAt || new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
      consentVerified,
      status: 'awaiting_credentials',
      notes: notes.trim(),
    };
    await saveCallQueue([item, ...queue]);
    setContactName('');
    setPhoneNumber('');
    setNotes('');
    setConsentVerified(false);
    setMsg('Queued safely in awaiting_credentials state. Live dialing stays disabled until Twilio/Exotel/SIP env secrets are configured.');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: 'Twilio Voice', active: health?.twilio, note: 'TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN' },
          { label: 'Exotel India', active: health?.exotel, note: 'EXOTEL_API_KEY + EXOTEL_API_TOKEN' },
          { label: 'SIP Trunking', active: health?.sip, note: 'SIP_TRUNK_HOST + SIP_TRUNK_USERNAME' },
        ].map((p) => (
          <div key={p.label} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.label}</span>
              <span className={`text-xs font-medium ${p.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                {p.active ? 'Configured' : 'Disabled'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-500 mt-2 truncate">{p.note}</p>
          </div>
        ))}
      </div>

      {/* Webhook Endpoints */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Inbound & Status Webhook URLs</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          {[
            { label: 'Twilio Inbound TwiML (POST)', url: twimlUrl },
            { label: 'Call Status Callback (POST)', url: statusUrl },
          ].map((item) => (
            <div key={item.label} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className="font-mono text-slate-800 dark:text-slate-200 truncate mt-0.5">{item.url}</div>
              </div>
              <button
                onClick={() => void navigator.clipboard.writeText(item.url)}
                className="p-2 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 shrink-0"
                title="Copy URL"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          Browser-based Gemini Live calling works immediately without telephony credentials. Live PSTN outbound calling is intentionally gated until valid credentials are supplied on the server.
        </p>
      </div>

      {/* Schedule Callback / Reminder Queue */}
      <form onSubmit={handleQueueAdd} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
          <PhoneCall className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Schedule Outbound Callback / Appointment Reminder
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contact name" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+91 90000 00000" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <select value={type} onChange={(e) => setType(e.target.value as CallQueueItem['type'])} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs">
            <option value="callback">Scheduled Callback</option>
            <option value="appointment_reminder">Appointment Reminder</option>
            <option value="support_outbound">Support Follow-up</option>
            <option value="inbound_routing">Inbound Routing Rule</option>
          </select>
          <select value={selectedAgentId} onChange={(e) => setSelectedAgentId(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs">
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (e.g. Confirm Dr. Rao slot tomorrow)" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={consentVerified} onChange={(e) => setConsentVerified(e.target.checked)} className="rounded border-slate-300 text-blue-600" />
            Caller gave explicit consent for outbound calling & optional recording
          </label>
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Add to Call Queue
          </button>
        </div>
        {msg && <p className="text-xs text-amber-600 dark:text-amber-400">{msg}</p>}
      </form>

      {/* Queue List */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 text-sm font-semibold">
          Call Queue ({queue.length})
        </div>
        {queue.length === 0 ? (
          <p className="p-6 text-xs text-slate-500 text-center">No scheduled callbacks or reminders queued yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {queue.map((q) => (
              <div key={q.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {q.contactName} · <span className="font-mono">{q.phoneNumber}</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {q.direction} · {q.type.replace(/_/g, ' ')} · {q.scheduledAt} · {q.status.replace(/_/g, ' ')}
                  </div>
                </div>
                <button
                  onClick={() => void saveCallQueue(queue.filter((x) => x.id !== q.id))}
                  className="p-1.5 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Customer Opt-Out / DND Registry */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Opt-Out / DND Suppression List ({optOuts.length})</h3>
        <p className="text-xs text-slate-500">Numbers added here are blocked server-side from outbound calling regardless of agent prompt. Codecs ready: G.711 μ-law 8kHz ↔ PCM16 16kHz/24kHz.</p>
        <div className="flex gap-2">
          <input value={dndPhone} onChange={(e) => setDndPhone(e.target.value)} placeholder="+91 90000 00000" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <button
            type="button"
            onClick={async () => {
              if (!dndPhone.trim()) return;
              const token = await getIdToken();
              const resp = await fetch('/api/telephony/opt-outs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ phoneNumber: dndPhone.trim() }),
              });
              if (resp.ok) {
                const d = (await resp.json()) as { record: { phoneNumber: string; reason: string; addedAt: string } };
                setOptOuts((prev) => [d.record, ...prev.filter((x) => x.phoneNumber !== d.record.phoneNumber)]);
                setDndPhone('');
              }
            }}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Add DND
          </button>
        </div>
        {optOuts.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {optOuts.map((o) => (
              <div key={o.phoneNumber} className="py-2 flex items-center justify-between">
                <span className="font-mono">{o.phoneNumber}</span>
                <button
                  type="button"
                  onClick={async () => {
                    const token = await getIdToken();
                    await fetch(`/api/telephony/opt-outs/${encodeURIComponent(o.phoneNumber)}`, {
                      method: 'DELETE',
                      headers: { Authorization: `Bearer ${token}` },
                    });
                    setOptOuts((prev) => prev.filter((x) => x.phoneNumber !== o.phoneNumber));
                  }}
                  className="text-red-500 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 2. Public Embeddable Website Voice Widget Page (Phase 5)
// -----------------------------------------------------------------------------
export const WidgetsPage: React.FC = () => {
  const { workspace, saveWidgets } = useWorkspace();
  const agents = workspace?.agents || [];
  const widgets = workspace?.widgets || [];

  const [name, setName] = useState('Website Support Button');
  const [brandName, setBrandName] = useState(workspace?.settings.workspaceName || 'VoxDesk Support');
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [primaryColor, setPrimaryColor] = useState('#2563EB');
  const [buttonLabel, setButtonLabel] = useState('Talk to Support');
  const [welcomeText, setWelcomeText] = useState('Tap below to speak with our AI support assistant in English, Hindi, or Telugu.');
  const [allowedDomainsRaw, setAllowedDomainsRaw] = useState('example.com, localhost');
  const [rateLimitPerMin, setRateLimitPerMin] = useState(10);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentId && !agents[0]) return;
    const item: WidgetConfig = {
      id: `wdg_${Date.now()}`,
      name: name.trim() || 'Voice Widget',
      agentId: agentId || agents[0].id,
      brandName: brandName.trim() || 'Support',
      primaryColor,
      buttonLabel: buttonLabel.trim() || 'Talk to Support',
      welcomeText: welcomeText.trim(),
      allowedDomains: allowedDomainsRaw.split(',').map((d) => d.trim()).filter(Boolean),
      rateLimitPerMin: Math.max(1, Math.min(60, rateLimitPerMin)),
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    await saveWidgets([item, ...widgets]);
  };

  const getSnippet = (w: WidgetConfig) =>
    `<script src="${window.location.origin}/widget.js" data-widget-id="${w.id}" data-label="${w.buttonLabel}" data-color="${w.primaryColor}" async></script>`;

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Create Embeddable Voice Widget</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Visitors can start voice calls directly from your website without logging in, protected by authorized domain allowlists, per-IP rate limiting, and 5-minute HMAC session tokens.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Widget Name" className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Brand Header Name" className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <select value={agentId} onChange={(e) => setAgentId(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs">
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.industry})</option>)}
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input value={buttonLabel} onChange={(e) => setButtonLabel(e.target.value)} placeholder="Floating button label" className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <input value={allowedDomainsRaw} onChange={(e) => setAllowedDomainsRaw(e.target.value)} placeholder="Allowed domains (comma-separated)" className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <div className="flex gap-2">
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-10 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent p-1" />
            <input type="number" min={1} max={60} value={rateLimitPerMin} onChange={(e) => setRateLimitPerMin(Number(e.target.value))} className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" title="Max sessions per minute per IP" />
          </div>
        </div>
        <input value={welcomeText} onChange={(e) => setWelcomeText(e.target.value)} placeholder="Welcome prompt" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
        <div className="flex justify-end">
          <button type="submit" className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Create Widget
          </button>
        </div>
      </form>

      <div className="space-y-4">
        {widgets.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
            Create your first website voice widget above to generate an embeddable JavaScript snippet.
          </div>
        ) : (
          widgets.map((w) => (
            <div key={w.id} className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{w.name}</h4>
                  <p className="text-xs text-slate-500">
                    {w.brandName} · Domains: {w.allowedDomains.join(', ') || 'All'} · {w.rateLimitPerMin}/min · {w.enabled ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/?widget=${encodeURIComponent(w.id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Preview
                  </a>
                  <button
                    onClick={() => void saveWidgets(widgets.map((x) => (x.id === w.id ? { ...x, enabled: !x.enabled } : x)))}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    {w.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    onClick={() => void saveWidgets(widgets.filter((x) => x.id !== w.id))}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <code className="text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-nowrap">
                  {getSnippet(w)}
                </code>
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(getSnippet(w));
                    setCopiedId(w.id);
                    setTimeout(() => setCopiedId(null), 2000);
                  }}
                  className="text-xs text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedId === w.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 3. Team, Organizations, Usage & Billing Page (Phase 6)
// -----------------------------------------------------------------------------
export const TeamBillingPage: React.FC = () => {
  const { workspace, saveOrganizations, saveTeamMembers, updateSettings, getIdToken } = useWorkspace();
  const orgs = workspace?.organizations || [];
  const members = workspace?.teamMembers || [];
  const calls = workspace?.calls || [];

  const [orgName, setOrgName] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<TeamMember['role']>('agent_manager');
  const [hardCapUsd, setHardCapUsd] = useState(10);
  const [alertPct, setAlertPct] = useState(80);
  const [capSavedMsg, setCapSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    void getIdToken().then((token) => {
      if (!token) return;
      fetch('/api/billing/usage', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d: { meter?: { monthlyHardCapUsd: number; alertThresholdPct: number } }) => {
          if (d.meter) {
            setHardCapUsd(d.meter.monthlyHardCapUsd);
            setAlertPct(d.meter.alertThresholdPct);
          }
        })
        .catch(() => {});
    });
  }, [getIdToken]);

  const totalSec = calls.reduce((s, c) => s + (c.durationSec || 0), 0);
  const totalMinutes = totalSec / 60;
  const estCost = calls.reduce((s, c) => s + (c.estimatedCostUsd ?? (c.durationSec / 60) * 0.023), 0);

  const exportUsageCsv = () => {
    const header = 'call_id,agent_name,channel,duration_sec,avg_latency_ms,p95_latency_ms,estimated_cost_usd,started_at\n';
    const rows = calls
      .map((c) => `${c.id},"${c.agentName}",${c.channel || 'browser'},${c.durationSec},${c.avgLatencyMs},${c.p95LatencyMs || 0},${(c.estimatedCostUsd || 0).toFixed(5)},${c.startedAt}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voxdesk-usage-${new Date().toISOString().slice(0, 7)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Usage & Plan Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Active Plan</div>
          <div className="text-lg font-semibold mt-1">Free Tier Sandbox</div>
          <div className="text-xs text-slate-500 mt-1">Razorpay &amp; Stripe live billing disabled</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Recorded Usage</div>
          <div className="text-lg font-semibold font-mono tabular mt-1">{totalMinutes.toFixed(1)} min</div>
          <div className="text-xs text-slate-500 mt-1">{calls.length} recorded calls across workspace</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-slate-500">Paid-Tier Ref. Cost Est.</div>
            <div className="text-lg font-semibold font-mono tabular mt-1">${estCost.toFixed(4)}</div>
            <div className="text-xs text-slate-500 mt-1">~$0.023/min linear ($0.025–$0.055 long)</div>
          </div>
          <button onClick={exportUsageCsv} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1.5 shrink-0">
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Spending Alert & Hard Cap Controls */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="text-sm font-semibold">Spending Alert &amp; Hard Cap Guardrail</div>
        <p className="text-xs text-slate-500">Server-enforced cap blocks new live voice sessions when estimated monthly spend hits your threshold. Note: Free Tier is for prototyping only — never send real customer/patient PII without Paid Tier + DPA.</p>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-slate-500 mb-1">Monthly Hard Cap (USD)</label>
            <input type="number" min={0} max={50000} value={hardCapUsd} onChange={(e) => setHardCapUsd(Number(e.target.value))} className="h-9 w-32 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Alert Threshold (%)</label>
            <input type="number" min={10} max={100} value={alertPct} onChange={(e) => setAlertPct(Number(e.target.value))} className="h-9 w-28 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
          </div>
          <button
            type="button"
            onClick={async () => {
              const token = await getIdToken();
              const resp = await fetch('/api/billing/limits', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ monthlyHardCapUsd: hardCapUsd, alertThresholdPct: alertPct }),
              });
              setCapSavedMsg(resp.ok ? 'Spending limits updated on server.' : 'Failed to update limits.');
              setTimeout(() => setCapSavedMsg(null), 3000);
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-medium"
          >
            Save Limits
          </button>
          {capSavedMsg && <span className="text-emerald-600 dark:text-emerald-400">{capSavedMsg}</span>}
        </div>
      </div>

      {/* Organizations */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Organizations ({orgs.length})
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {orgs.map((o) => {
            const active = (workspace?.settings.activeOrgId || 'org_default') === o.id;
            return (
              <div key={o.id} className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${active ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{o.name}</div>
                  <div className="text-slate-500 mt-0.5 capitalize">{o.industry} · {o.plan.replace('_', ' ')} · Limit {o.monthlyMinuteLimit} min/mo</div>
                </div>
                {!active && workspace && (
                  <button
                    onClick={() => void updateSettings({ ...workspace.settings, activeOrgId: o.id })}
                    className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-600 text-[11px]"
                  >
                    Switch
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="New organization name" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <button
            onClick={async () => {
              if (!orgName.trim()) return;
              const next: Organization = {
                id: `org_${Date.now()}`,
                name: orgName.trim(),
                industry: 'custom',
                plan: 'free_tier',
                monthlyMinuteLimit: 300,
                billingActive: false,
                createdAt: new Date().toISOString(),
              };
              await saveOrganizations([...orgs, next]);
              setOrgName('');
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white text-xs font-medium"
          >
            Add Org
          </button>
        </div>
      </div>

      {/* Team Members & RBAC */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="text-sm font-semibold">Team Members & Role-Based Access</div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="Full name" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <input value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} placeholder="Email address" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as TeamMember['role'])} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs">
            <option value="admin">Admin</option>
            <option value="agent_manager">Agent Manager</option>
            <option value="viewer">Viewer (Read-Only)</option>
          </select>
          <button
            onClick={async () => {
              if (!memberName.trim() || !memberEmail.trim()) return;
              const next: TeamMember = {
                id: `mem_${Date.now()}`,
                name: memberName.trim(),
                email: memberEmail.trim(),
                role: memberRole,
                status: 'invited',
                orgId: workspace?.settings.activeOrgId || 'org_default',
                addedAt: new Date().toISOString(),
              };
              await saveTeamMembers([...members, next]);
              setMemberName('');
              setMemberEmail('');
            }}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Invite Member
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {members.map((m) => (
            <div key={m.id} className="py-2.5 flex items-center justify-between">
              <div>
                <span className="font-medium text-slate-900 dark:text-slate-100">{m.name}</span>
                <span className="text-slate-500"> · {m.email} · {m.role.replace('_', ' ')} · {m.status}</span>
              </div>
              {m.role !== 'owner' && (
                <button onClick={() => void saveTeamMembers(members.filter((x) => x.id !== m.id))} className="text-slate-400 hover:text-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 4. Developer API Keys & Docs Page (Phase 6)
// -----------------------------------------------------------------------------
export const DeveloperPage: React.FC = () => {
  const { workspace, getIdToken, saveApiKeys } = useWorkspace();
  const keys = workspace?.apiKeys || [];
  const [label, setLabel] = useState('');
  const [rawOnce, setRawOnce] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGenerate = async () => {
    if (!label.trim()) return;
    setBusy(true);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/developer/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: label.trim(), scopes: ['agents:read', 'calls:read'] }),
      });
      const data = (await resp.json()) as ApiKeyMeta & { rawKey?: string };
      if (resp.ok && data.rawKey) {
        setRawOnce(data.rawKey);
        const meta: ApiKeyMeta = {
          id: data.id,
          name: data.name,
          keyPrefix: data.keyPrefix,
          keyHash: data.keyHash,
          scopes: data.scopes,
          createdAt: data.createdAt,
          revoked: false,
        };
        await saveApiKeys([meta, ...keys]);
        setLabel('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Workspace API Keys (SHA-256 Hashed)
        </div>
        <div className="flex gap-2">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Key label (e.g. CRM Webhook Sync)" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          <button disabled={busy || !label.trim()} onClick={() => void handleGenerate()} className="h-9 px-4 rounded-lg bg-blue-600 text-white text-xs font-medium disabled:opacity-50">
            Generate Key
          </button>
        </div>
        {rawOnce && (
          <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs space-y-1.5">
            <div className="font-medium text-amber-800 dark:text-amber-300">Copy this key now — it will not be shown again:</div>
            <div className="flex items-center justify-between gap-2 font-mono text-slate-900 dark:text-slate-100 break-all">
              <span>{rawOnce}</span>
              <button onClick={() => void navigator.clipboard.writeText(rawOnce)} className="shrink-0 text-blue-600">Copy</button>
            </div>
          </div>
        )}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {keys.length === 0 ? (
            <p className="py-3 text-slate-500">No API keys created yet.</p>
          ) : (
            keys.map((k) => (
              <div key={k.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{k.name}</span>
                  <span className="font-mono text-slate-500"> · {k.keyPrefix}•••• · {k.revoked ? 'Revoked' : 'Active'}</span>
                </div>
                {!k.revoked && (
                  <button
                    onClick={() => void saveApiKeys(keys.map((x) => (x.id === k.id ? { ...x, revoked: true } : x)))}
                    className="text-red-500 hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Code2 className="w-4 h-4 text-slate-400" />
          REST & WebSocket Endpoints
        </div>
        <div className="space-y-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900">GET  /api/health · Runtime & telephony status</div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900">GET  /api/models · Verified Gemini Live/TTS/Text model registry</div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900">POST /api/voices/preview · Real WAV preview via gemini-3.8-flash-lite-tts</div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900">POST /api/widget/session · Mint 5-min HMAC token for public website widget</div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900">POST /api/webhooks/test · SSRF-guarded HMAC-SHA256 webhook verification</div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900">WSS  /ws/live · Bidirectional 16kHz/24kHz PCM Gemini Live voice stream</div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 5. QA Benchmarks & Security Report Page (Phases 7–8)
// -----------------------------------------------------------------------------
interface QaReport {
  available: boolean;
  generatedAt?: string;
  totalScenarios?: number;
  passed?: number;
  failed?: number;
  completionRatePct?: number;
  toolAccuracyPct?: number;
  bookingAccuracyPct?: number;
  categories?: Record<string, { total: number; passed: number }>;
  liveBenchmark?: {
    executed: boolean;
    model?: string;
    wsOpenMs?: number;
    firstAudioMs?: number;
    turnCompleteMs?: number;
    audioBytes?: number;
    note?: string;
  };
}

export const QaSecurityPage: React.FC = () => {
  const { getIdToken } = useWorkspace();
  const [report, setReport] = useState<QaReport | null>(null);
  const [auditEvents, setAuditEvents] = useState<Array<{ id: string; action: string; actor: string; severity: string; timestamp: string; details?: string }>>([]);

  useEffect(() => {
    fetch('/api/qa/report')
      .then((r) => r.json())
      .then((d: QaReport) => setReport(d))
      .catch(() => setReport({ available: false }));
    void getIdToken().then((token) => {
      if (!token) return;
      fetch('/api/audit-logs?limit=20', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d: { events?: Array<{ id: string; action: string; actor: string; severity: string; timestamp: string; details?: string }> }) => {
          if (d.events) setAuditEvents(d.events);
        })
        .catch(() => {});
    });
  }, [getIdToken]);

  return (
    <div className="space-y-6">
      {!report?.available ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-sm text-slate-500">
          No automated test report generated yet. Run <code className="font-mono">npx tsx tests/voxdesk-eval.ts</code> to produce verified metrics.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Synthetic Scenarios</div>
              <div className="text-2xl font-semibold font-mono tabular mt-1">
                {report.passed}/{report.totalScenarios}
              </div>
              <div className="text-xs text-slate-500 mt-1">{report.failed} failed</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Tool Accuracy</div>
              <div className="text-2xl font-semibold font-mono tabular mt-1">{report.toolAccuracyPct?.toFixed(1)}%</div>
              <div className="text-xs text-slate-500 mt-1">Measured from runner</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Booking Race Safety</div>
              <div className="text-2xl font-semibold font-mono tabular mt-1">{report.bookingAccuracyPct?.toFixed(1)}%</div>
              <div className="text-xs text-slate-500 mt-1">Mutex-locked atomic check</div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Live First Audio</div>
              <div className="text-2xl font-semibold font-mono tabular mt-1">
                {report.liveBenchmark?.firstAudioMs ? `${report.liveBenchmark.firstAudioMs}ms` : '—'}
              </div>
              <div className="text-xs text-slate-500 mt-1">{report.liveBenchmark?.model || 'gemini-4-live'}</div>
            </div>
          </div>

          {report.categories && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Verified Suite Breakdown
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {Object.entries(report.categories).map(([cat, stats]) => (
                  <div key={cat} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
                    <span className="capitalize text-slate-700 dark:text-slate-300">{cat.replace(/_/g, ' ')}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {stats.passed}/{stats.total}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2 mb-1">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Active Security & Privacy Controls
        </h3>
        <p>• Tenant Isolation: All Firestore collections live under <code className="font-mono">users/{'{uid}'}/...</code> with strict email-verified ownership rules deployed.</p>
        <p>• Race-Condition Defense: Async mutex locks (<code className="font-mono">withResourceLock</code>) serialize appointment bookings and order cancellations/returns.</p>
        <p>• SSRF & DNS Rebinding Guard: Knowledge base URL fetchers and webhook testers pin resolved public IPs and block loopback, private, metadata, and 3xx redirects.</p>
        <p>• Public Widget Safety: Embeddable voice calls use 5-minute HMAC-SHA256 tokens with <code className="font-mono">jti</code> replay protection, secret rotation keyring, domain allowlists, per-IP/org rate limits, and read-only tool subsets.</p>
        <p>• Privacy &amp; Safety: Server-side PII redaction masks cards/OTP/PIN/CVV, prompt-injection patterns are flagged and sandboxed, and healthcare agents enforce emergency escalation (108 / 112 / 911).</p>
      </div>

      {/* Security Audit Log Viewer */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Security Audit Events ({auditEvents.length})</h3>
        {auditEvents.length === 0 ? (
          <p className="text-slate-500">No security audit events recorded on this server instance yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditEvents.map((ev) => (
              <div key={ev.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{ev.action}</span>
                  <span className="text-slate-500"> · {ev.actor}{ev.details ? ` · ${ev.details}` : ''}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0 font-mono">{ev.timestamp.slice(11, 19)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
