import React, { useRef, useState } from 'react';
import {
  Copy,
  History,
  Loader2,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { LANGUAGE_LABELS } from '../../data/voices';
import type {
  AgentFAQ,
  AgentIndustry,
  AgentLanguage,
  AgentVersionSnapshot,
  ConversationFlowStep,
  VoiceAgent,
} from '../../types/domain';

const TOOL_CATALOG: Record<AgentIndustry, Array<{ id: string; label: string }>> = {
  ecommerce: [
    { id: 'track_order', label: 'Track Order' },
    { id: 'search_products', label: 'Search Products' },
    { id: 'recommend_products', label: 'Recommend Products' },
    { id: 'check_refund_and_payment_status', label: 'Refund & Payment Status' },
    { id: 'cancel_order', label: 'Cancel Order (Confirm Gate)' },
    { id: 'request_return_or_replacement', label: 'Return / Replacement (Confirm Gate)' },
    { id: 'create_support_ticket', label: 'Create Support Ticket' },
    { id: 'search_knowledge_base', label: 'Knowledge Base Lookup' },
    { id: 'request_human_transfer', label: 'Human Transfer Request' },
  ],
  hospital: [
    { id: 'get_departments_and_timings', label: 'Departments & Timings' },
    { id: 'check_doctor_availability', label: 'Doctor Availability' },
    { id: 'book_appointment', label: 'Book Appointment (Race-Safe)' },
    { id: 'cancel_appointment', label: 'Cancel Appointment (Confirm Gate)' },
    { id: 'reschedule_appointment', label: 'Reschedule Appointment' },
    { id: 'list_or_book_diagnostic_test', label: 'Diagnostic Tests' },
    { id: 'check_insurance_info', label: 'Insurance & TPA Info' },
    { id: 'escalate_to_receptionist', label: 'Receptionist Escalation' },
    { id: 'search_knowledge_base', label: 'Knowledge Base Lookup' },
    { id: 'request_human_transfer', label: 'Human Transfer Request' },
  ],
  custom: [
    { id: 'search_knowledge_base', label: 'Knowledge Base Lookup' },
    { id: 'create_support_ticket', label: 'Create Support Ticket' },
    { id: 'request_human_transfer', label: 'Human Transfer Request' },
  ],
};

export const AgentsListPage: React.FC = () => {
  const { user, workspace, setActivePage, setSelectedAgentId, setEditingAgent, upsertAgent, removeAgent } =
    useWorkspace();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const agents = (workspace?.agents || []).filter((a) => {
    const st = a.status || 'published';
    return statusFilter === 'all' ? true : st === statusFilter;
  });

  const handleDelete = async (id: string) => {
    await removeAgent(id);
    setConfirmDeleteId(null);
  };

  const handleDuplicate = async (ag: VoiceAgent) => {
    if (!user) return;
    const now = new Date().toISOString();
    const copy: VoiceAgent = {
      ...ag,
      id: `agent_${Date.now()}`,
      ownerId: user.uid,
      name: `${ag.name} (Copy)`,
      isDefault: false,
      status: 'draft',
      version: 1,
      versions: [],
      createdAt: now,
      updatedAt: now,
    };
    await upsertAgent(copy, true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-xs">
          {(['all', 'published', 'draft'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`pb-1.5 border-b-2 capitalize font-medium transition-colors ${
                statusFilter === tab
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            setEditingAgent(null);
            setActivePage('create-agent');
          }}
          className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Create Agent
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {agents.map((ag) => (
          <div
            key={ag.id}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {ag.avatarUrl ? (
                  <img
                    src={ag.avatarUrl}
                    alt={ag.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-semibold shrink-0">
                    {ag.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {ag.name}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {ag.businessName}
                  </div>
                </div>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 text-right">
                {ag.industry} · v{ag.version || 1}
              </span>
            </div>

            <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 flex-1">
              {ag.personality || ag.systemPrompt}
            </p>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <div>
                State: <span className="capitalize text-slate-700 dark:text-slate-200 font-medium">{ag.status || 'published'}</span> · Voice: {ag.voiceName}
              </div>
              <div>Language: {LANGUAGE_LABELS[ag.language] || ag.language}</div>
              <div>Hours: {ag.workingHours || 'Not specified'}</div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                onClick={() => {
                  setSelectedAgentId(ag.id);
                  setActivePage('playground');
                }}
                className="flex-1 h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                Test Call
              </button>
              <button
                onClick={() => void handleDuplicate(ag)}
                title="Duplicate Agent"
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs inline-flex items-center"
                aria-label={`Duplicate ${ag.name}`}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setEditingAgent(ag);
                  setActivePage('create-agent');
                }}
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs inline-flex items-center"
                aria-label={`Edit ${ag.name}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              {!ag.isDefault &&
                (confirmDeleteId === ag.id ? (
                  <button
                    onClick={() => void handleDelete(ag.id)}
                    className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteId(ag.id)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 text-xs inline-flex items-center"
                    aria-label={`Delete ${ag.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CreateAgentPage: React.FC = () => {
  const { user, workspace, voices, editingAgent, setEditingAgent, upsertAgent, setActivePage, getIdToken } =
    useWorkspace();
  const isEditing = Boolean(editingAgent);

  const [name, setName] = useState(editingAgent?.name || '');
  const [businessName, setBusinessName] = useState(editingAgent?.businessName || '');
  const [industry, setIndustry] = useState<AgentIndustry>(editingAgent?.industry || 'custom');
  const [status, setStatus] = useState<'draft' | 'published'>(editingAgent?.status || 'published');
  const [voiceName, setVoiceName] = useState(editingAgent?.voiceName || 'Zephyr');
  const [language, setLanguage] = useState<AgentLanguage>(editingAgent?.language || 'auto');
  const [personality, setPersonality] = useState(
    editingAgent?.personality || 'Warm, attentive, concise customer support executive who speaks naturally like a human agent.'
  );
  const [greetingMessage, setGreetingMessage] = useState(
    editingAgent?.greetingMessage || 'Hello! Thank you for calling. How may I assist you today?'
  );
  const [closingMessage, setClosingMessage] = useState(
    editingAgent?.closingMessage || 'Thank you for calling! Have a great day ahead.'
  );
  const [systemPrompt, setSystemPrompt] = useState(
    editingAgent?.systemPrompt ||
      'You are a professional voice support agent. Speak concisely in 1–3 natural sentences. Never invent information outside verified tools or knowledge base. Never ask for passwords, PINs, card numbers, or OTPs.'
  );
  const [businessInfo, setBusinessInfo] = useState(editingAgent?.businessInfo || '');
  const [workingHours, setWorkingHours] = useState(editingAgent?.workingHours || 'Mon–Sat · 09:00 AM – 07:00 PM');
  const [escalationRules, setEscalationRules] = useState(
    editingAgent?.escalationRules || 'Create a high-priority ticket whenever the caller asks for a human supervisor.'
  );
  const [transferNumber, setTransferNumber] = useState(editingAgent?.transferNumber || '');
  const [transferRules, setTransferRules] = useState(editingAgent?.transferRules || '');
  const [businessApiUrl, setBusinessApiUrl] = useState(editingAgent?.businessApiUrl || '');
  const [businessApiAuthType, setBusinessApiAuthType] = useState<'none' | 'bearer' | 'api_key'>(
    editingAgent?.businessApiAuthType || 'none'
  );
  const [webhookUrl, setWebhookUrl] = useState(editingAgent?.webhookUrl || '');
  const [webhookEvents, setWebhookEvents] = useState<
    Array<'call.ended' | 'ticket.created' | 'appointment.booked' | 'order.updated'>
  >(editingAgent?.webhookEvents || ['call.ended', 'ticket.created']);
  const [enabledTools, setEnabledTools] = useState<string[]>(
    editingAgent?.enabledTools?.length
      ? editingAgent.enabledTools
      : TOOL_CATALOG[editingAgent?.industry || 'custom'].map((t) => t.id)
  );
  const [flowSteps, setFlowSteps] = useState<ConversationFlowStep[]>(
    editingAgent?.flowSteps || [
      { id: 'step_1', title: 'Greet & Identify Intent', instruction: 'Welcome caller warmly and ask how to help.' },
      { id: 'step_2', title: 'Verify & Lookup', instruction: 'Look up verified records using tools before stating facts.' },
      { id: 'step_3', title: 'Confirm Before Action', instruction: 'Always read back details and get explicit confirmation before updating records.' },
    ]
  );
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepInstr, setNewStepInstr] = useState('');
  const [faqs, setFaqs] = useState<AgentFAQ[]>(editingAgent?.faqs || []);
  const [selectedKbIds, setSelectedKbIds] = useState<string[]>(editingAgent?.knowledgeDocIds || []);
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [versionNote, setVersionNote] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleIndustryChange = (next: AgentIndustry) => {
    setIndustry(next);
    setEnabledTools(TOOL_CATALOG[next].map((t) => t.id));
  };

  const handlePreviewVoice = async () => {
    setPreviewing(true);
    setError(null);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/voices/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          voiceName,
          language,
          text: greetingMessage.trim().slice(0, 220) || undefined,
        }),
      });
      const data = (await resp.json()) as { audioBase64?: string; mimeType?: string; error?: string };
      if (!resp.ok || !data.audioBase64) throw new Error(data.error || 'Voice preview failed.');
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview voice.');
    } finally {
      setPreviewing(false);
    }
  };

  const handleTestWebhook = async () => {
    if (!webhookUrl.trim()) return;
    setWebhookStatus('Testing webhook…');
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/webhooks/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ url: webhookUrl.trim(), event: 'webhook.test', agentName: name || 'VoxDesk Agent' }),
      });
      const data = (await resp.json()) as { delivered?: boolean; statusCode?: number; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Webhook test failed.');
      setWebhookStatus(
        data.delivered
          ? `Delivered (HTTP ${data.statusCode}) with HMAC-SHA256 signature.`
          : `Endpoint responded with HTTP ${data.statusCode}.`
      );
    } catch (err) {
      setWebhookStatus(err instanceof Error ? err.message : 'Webhook test failed.');
    }
  };

  const handleRestoreVersion = (snap: AgentVersionSnapshot) => {
    setSystemPrompt(snap.systemPrompt);
    setGreetingMessage(snap.greetingMessage);
    if (snap.closingMessage) setClosingMessage(snap.closingMessage);
    setVoiceName(snap.voiceName);
    setLanguage(snap.language);
    setVersionNote(`Restored from v${snap.version}`);
  };

  const handleSave = async (targetStatus: 'draft' | 'published', testAfter: boolean) => {
    if (!user) return;
    if (!name.trim() || !businessName.trim() || !systemPrompt.trim()) {
      setError('Agent Name, Business Name, and System Prompt are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const voiceObj = voices.find((v) => v.id === voiceName);
      const now = new Date().toISOString();
      const nextVersion = (editingAgent?.version || 0) + 1;
      const snapshot: AgentVersionSnapshot = {
        version: nextVersion,
        savedAt: now,
        status: targetStatus,
        note: versionNote.trim() || (isEditing ? 'Updated configuration' : 'Initial release'),
        systemPrompt: systemPrompt.trim(),
        greetingMessage: greetingMessage.trim(),
        closingMessage: closingMessage.trim(),
        voiceName,
        language,
      };
      const priorVersions = editingAgent?.versions || [];
      const agent: VoiceAgent = {
        id: editingAgent?.id || `agent_${Date.now()}`,
        ownerId: user.uid,
        name: name.trim(),
        businessName: businessName.trim(),
        industry,
        status: targetStatus,
        version: nextVersion,
        versions: [snapshot, ...priorVersions].slice(0, 15),
        voiceName,
        voiceGender: voiceObj?.gender || 'female',
        language,
        personality: personality.trim(),
        systemPrompt: systemPrompt.trim(),
        greetingMessage: greetingMessage.trim(),
        closingMessage: closingMessage.trim(),
        businessInfo: businessInfo.trim(),
        workingHours: workingHours.trim(),
        escalationRules: escalationRules.trim(),
        transferNumber: transferNumber.trim() || undefined,
        transferRules: transferRules.trim() || undefined,
        flowSteps,
        enabledTools,
        businessApiUrl: businessApiUrl.trim() || undefined,
        businessApiAuthType,
        webhookUrl: webhookUrl.trim() || undefined,
        webhookEvents,
        faqs,
        knowledgeDocIds: selectedKbIds,
        avatarUrl: editingAgent?.avatarUrl,
        isDefault: editingAgent?.isDefault,
        createdAt: editingAgent?.createdAt || now,
        updatedAt: now,
      };
      setStatus(targetStatus);
      await upsertAgent(agent, !isEditing);
      setEditingAgent(null);
      setActivePage(testAfter ? 'playground' : 'agents');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save agent.');
    } finally {
      setSaving(false);
    }
  };

  const kbDocs = workspace?.knowledgeDocs || [];
  const toolOptions = TOOL_CATALOG[industry];

  return (
    <div className="max-w-4xl space-y-6">
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        {/* Identity */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isEditing ? `Editing ${editingAgent?.name} (v${editingAgent?.version || 1})` : 'New Commercial Voice Agent'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              State: <span className="capitalize font-medium">{status}</span> · Real-time Gemini Live + TTS Voice Preview
            </p>
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Agent Name *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rohan"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Business Name *</label>
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Sunrise Pharmacy"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Industry Toolset</label>
            <select
              value={industry}
              onChange={(e) => handleIndustryChange(e.target.value as AgentIndustry)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="ecommerce">E-commerce (Orders & Products)</option>
              <option value="hospital">Hospital (Doctors & Appointments)</option>
              <option value="custom">Custom (KB & Tickets)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Voice Persona</label>
            <div className="flex gap-2">
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.gender})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={previewing}
                onClick={() => void handlePreviewVoice()}
                title="Preview voice using Gemini TTS"
                className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0"
              >
                {previewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as AgentLanguage)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              {Object.entries(LANGUAGE_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Greeting & Closing */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Greeting Message</label>
            <input
              value={greetingMessage}
              onChange={(e) => setGreetingMessage(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Closing Message</label>
            <input
              value={closingMessage}
              onChange={(e) => setClosingMessage(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Personality & Speaking Style</label>
          <input
            value={personality}
            onChange={(e) => setPersonality(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">System Prompt *</label>
          <textarea
            rows={5}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 font-mono"
          />
        </div>

        {/* Conversation Flow Builder */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Conversation Flow Builder</h4>
          <div className="space-y-2">
            {flowSteps.map((step, i) => (
              <div key={step.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 text-xs">
                <div>
                  <span className="font-mono text-blue-600 dark:text-blue-400 mr-2">{i + 1}.</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{step.title}</span>
                  <div className="text-slate-600 dark:text-slate-400 mt-0.5 ml-5">{step.instruction}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setFlowSteps((prev) => prev.filter((x) => x.id !== step.id))}
                  className="text-slate-400 hover:text-red-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
            <input
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
              placeholder="Step title"
              className="md:col-span-4 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              value={newStepInstr}
              onChange={(e) => setNewStepInstr(e.target.value)}
              placeholder="Step instruction"
              className="md:col-span-6 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                if (!newStepTitle.trim() || !newStepInstr.trim()) return;
                setFlowSteps((prev) => [...prev, { id: `step_${Date.now()}`, title: newStepTitle.trim(), instruction: newStepInstr.trim() }]);
                setNewStepTitle('');
                setNewStepInstr('');
              }}
              className="md:col-span-2 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              Add Step
            </button>
          </div>
        </div>

        {/* Configurable Agent Tools */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Enabled Agent Tools</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {toolOptions.map((tool) => (
              <label key={tool.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabledTools.includes(tool.id)}
                  onChange={() =>
                    setEnabledTools((prev) =>
                      prev.includes(tool.id) ? prev.filter((t) => t !== tool.id) : [...prev, tool.id]
                    )
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                <span className="text-slate-700 dark:text-slate-200">{tool.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Business API, Webhook & Transfer Config */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Call Transfer, Business API & Webhook
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Human Transfer Number</label>
              <input
                value={transferNumber}
                onChange={(e) => setTransferNumber(e.target.value)}
                placeholder="+91 40 2345 6789 (optional)"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Transfer Condition</label>
              <input
                value={transferRules}
                onChange={(e) => setTransferRules(e.target.value)}
                placeholder="Billing disputes or caller asks for supervisor"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Custom Business REST API URL</label>
              <input
                value={businessApiUrl}
                onChange={(e) => setBusinessApiUrl(e.target.value)}
                placeholder="https://api.yourbusiness.com/v1"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">API Auth Mode</label>
              <select
                value={businessApiAuthType}
                onChange={(e) => setBusinessApiAuthType(e.target.value as 'none' | 'bearer' | 'api_key')}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="none">None (Public)</option>
                <option value="bearer">Bearer Token</option>
                <option value="api_key">X-API-Key Header</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Event Webhook URL (HMAC-SHA256 Signed)</label>
            <div className="flex gap-2">
              <input
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hooks.yourbusiness.com/voxdesk"
                className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={!webhookUrl.trim()}
                onClick={() => void handleTestWebhook()}
                className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                Test
              </button>
            </div>
            {webhookStatus && <p className="text-[11px] text-slate-500 mt-1.5">{webhookStatus}</p>}
            <div className="flex flex-wrap gap-3 mt-2 text-xs">
              {(['call.ended', 'ticket.created', 'appointment.booked', 'order.updated'] as const).map((ev) => (
                <label key={ev} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={webhookEvents.includes(ev)}
                    onChange={() =>
                      setWebhookEvents((prev) =>
                        prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
                      )
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-mono">{ev}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Hours, Info & Escalation */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Business Information</label>
            <textarea
              rows={3}
              value={businessInfo}
              onChange={(e) => setBusinessInfo(e.target.value)}
              placeholder="Location, services, return policies, or clinic highlights…"
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Business Working Hours</label>
              <input
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Escalation Rules</label>
              <input
                value={escalationRules}
                onChange={(e) => setEscalationRules(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* FAQs */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Frequently Asked Questions</h4>
          <div className="space-y-2 mb-3">
            {faqs.map((f) => (
              <div key={f.id} className="flex items-start justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 text-xs">
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">Q: {f.question}</div>
                  <div className="text-slate-600 dark:text-slate-400 mt-0.5">A: {f.answer}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setFaqs((prev) => prev.filter((x) => x.id !== f.id))}
                  className="text-slate-400 hover:text-red-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
            <input
              value={faqQ}
              onChange={(e) => setFaqQ(e.target.value)}
              placeholder="Question"
              className="md:col-span-5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              value={faqA}
              onChange={(e) => setFaqA(e.target.value)}
              placeholder="Verified answer"
              className="md:col-span-5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                if (!faqQ.trim() || !faqA.trim()) return;
                setFaqs((prev) => [...prev, { id: `faq_${Date.now()}`, question: faqQ.trim(), answer: faqA.trim() }]);
                setFaqQ('');
                setFaqA('');
              }}
              className="md:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Add FAQ
            </button>
          </div>
        </div>

        {/* Linked KB */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">Linked Knowledge Base Documents</h4>
          {kbDocs.length === 0 ? (
            <p className="text-xs text-slate-500">No knowledge base documents uploaded yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {kbDocs.map((doc) => (
                <label key={doc.id} className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedKbIds.includes(doc.id)}
                    onChange={() =>
                      setSelectedKbIds((prev) =>
                        prev.includes(doc.id) ? prev.filter((x) => x !== doc.id) : [...prev, doc.id]
                      )
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="truncate text-slate-700 dark:text-slate-200">{doc.title}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Version History */}
        {editingAgent?.versions && editingAgent.versions.length > 0 && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <History className="w-4 h-4 text-slate-400" />
              Version History
            </h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {editingAgent.versions.map((ver) => (
                <div key={ver.version} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">v{ver.version}</span>
                    <span className="text-slate-500"> · {ver.status} · {ver.note} · {new Date(ver.savedAt).toLocaleString()}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreVersion(ver)}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Save Actions */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <input
            value={versionNote}
            onChange={(e) => setVersionNote(e.target.value)}
            placeholder="Optional version note (e.g. Improved Hindi refund phrasing)"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingAgent(null);
                setActivePage('agents');
              }}
              className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('draft', false)}
              className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('published', false)}
              className="h-10 px-5 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Publish
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(status, true)}
              className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Phone className="w-4 h-4" />
              Save & Test Call
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
