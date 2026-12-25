import React, { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  LogOut,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { IntegrationConfig, KnowledgeDoc } from '../../types/domain';

export const KnowledgeBasePage: React.FC = () => {
  const { user, workspace, getIdToken, addKnowledgeDoc, removeKnowledgeDoc } = useWorkspace();
  const [category, setCategory] = useState<'ecommerce' | 'hospital' | 'general'>('general');
  const [urlInput, setUrlInput] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualContent, setManualContent] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const docs = workspace?.knowledgeDocs || [];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setBusy('Uploading & extracting content…');
    setFeedback(null);
    try {
      const token = await getIdToken();
      const form = new FormData();
      form.append('file', file);
      const resp = await fetch('/api/kb/extract-file', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = (await resp.json()) as {
        fileName?: string;
        sourceType?: 'pdf' | 'txt' | 'csv';
        content?: string;
        charCount?: number;
        error?: string;
      };
      if (!resp.ok || !data.content) {
        throw new Error(data.error || 'Could not extract file content.');
      }
      const docItem: KnowledgeDoc = {
        id: `kb_${Date.now()}`,
        ownerId: user.uid,
        title: data.fileName || file.name,
        sourceType: data.sourceType || 'txt',
        sourceLabel: file.name,
        category,
        content: data.content,
        charCount: data.charCount || data.content.length,
        createdAt: new Date().toISOString(),
      };
      await addKnowledgeDoc(docItem);
      setFeedback({ type: 'ok', text: `Extracted ${docItem.charCount} characters from ${file.name}.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setBusy(null);
      e.target.value = '';
    }
  };

  const handleFetchUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !user) return;
    setBusy('Fetching & extracting URL…');
    setFeedback(null);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/kb/fetch-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = (await resp.json()) as {
        title?: string;
        url?: string;
        content?: string;
        charCount?: number;
        error?: string;
      };
      if (!resp.ok || !data.content) {
        throw new Error(data.error || 'Unable to extract website content.');
      }
      await addKnowledgeDoc({
        id: `kb_${Date.now()}`,
        ownerId: user.uid,
        title: data.title || urlInput.trim(),
        sourceType: 'url',
        sourceLabel: data.url || urlInput.trim(),
        category,
        content: data.content,
        charCount: data.charCount || data.content.length,
        createdAt: new Date().toISOString(),
      });
      setUrlInput('');
      setFeedback({ type: 'ok', text: 'Website content added to Knowledge Base.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'URL fetch failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !manualTitle.trim() || !manualContent.trim()) return;
    setBusy('Saving document…');
    setFeedback(null);
    try {
      const trimmed = manualContent.trim().slice(0, 12000);
      await addKnowledgeDoc({
        id: `kb_${Date.now()}`,
        ownerId: user.uid,
        title: manualTitle.trim(),
        sourceType: 'manual',
        sourceLabel: 'Manual Entry',
        category,
        content: trimmed,
        charCount: trimmed.length,
        createdAt: new Date().toISOString(),
      });
      setManualTitle('');
      setManualContent('');
      setFeedback({ type: 'ok', text: 'Business information saved and ready for agent lookup.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Upload File */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Upload PDF, TXT, or CSV
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              Max 5 MB per file. PDFs are parsed server-side with Gemini; TXT and CSV extract instantly.
            </p>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
              className="mt-3 w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="general">General Business</option>
              <option value="ecommerce">E-commerce</option>
              <option value="hospital">Hospital</option>
            </select>
          </div>
          <label className="mt-4 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Choose File
            <input type="file" accept=".pdf,.txt,.csv,.md" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* Add URL */}
        <form
          onSubmit={handleFetchUrl}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Import Website URL
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              Public HTTP/HTTPS pages only. Private network addresses and redirects are blocked.
            </p>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/faq"
              className="mt-3 w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={Boolean(busy) || !urlInput.trim()}
            className="mt-4 h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-50"
          >
            Extract Page Content
          </button>
        </form>

        {/* Manual Note */}
        <form
          onSubmit={handleManualAdd}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-2.5"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Add Business Info
          </div>
          <input
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Title (e.g. Holiday Delivery Schedule)"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
          />
          <textarea
            rows={2}
            value={manualContent}
            onChange={(e) => setManualContent(e.target.value)}
            placeholder="Paste verified facts, policies, or pricing…"
            className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={Boolean(busy) || !manualTitle.trim() || !manualContent.trim()}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-50"
          >
            Save Entry
          </button>
        </form>
      </div>

      {busy && (
        <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {busy}
        </div>
      )}
      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Indexed Docs */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {docs.map((doc) => (
          <div key={doc.id} className="p-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {doc.title}
                </h4>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {doc.sourceType.toUpperCase()} · {doc.category} · {doc.charCount.toLocaleString()} chars · {doc.sourceLabel}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                {doc.content}
              </p>
            </div>
            <button
              onClick={() => void removeKnowledgeDoc(doc.id)}
              className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
              aria-label={`Delete ${doc.title}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const IntegrationsPage: React.FC = () => {
  const { workspace, getIdToken, saveIntegration } = useWorkspace();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [categoryTab, setCategoryTab] = useState<'all' | 'commerce' | 'healthcare' | 'productivity' | 'messaging' | 'telephony'>('all');
  const integrations = (workspace?.integrations || []).filter((i) =>
    categoryTab === 'all' ? true : (i.category || 'telephony') === categoryTab
  );

  const getFieldVal = (intg: IntegrationConfig, key: string) =>
    drafts[intg.id]?.[key] ?? intg.fields[key] ?? '';

  const setFieldVal = (id: string, key: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [key]: value } }));
  };

  const handleSave = async (intg: IntegrationConfig) => {
    const mergedFields: Record<string, string> = {};
    for (const key of Object.keys(intg.fields)) {
      mergedFields[key] = getFieldVal(intg, key);
    }
    const token = await getIdToken();
    const resp = await fetch('/api/integrations/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider: intg.name, fields: mergedFields }),
    });
    const data = (await resp.json()) as { validFormat?: boolean; message?: string; dataSource?: 'demo_sandbox' | 'live_configured' };
    await saveIntegration({
      ...intg,
      fields: mergedFields,
      configured: Boolean(data.validFormat),
      dataSource: data.validFormat ? 'live_configured' : 'demo_sandbox',
      enabled: false, // Explicitly gated until admin verifies live webhook/env secrets
    });
    setMessages((prev) => ({ ...prev, [intg.id]: data.message || 'Saved.' }));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-5 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Demo Sandbox vs Live Business Data — Strictly Separated
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            All unconfigured connectors stay in <strong className="font-medium">Demo Sandbox</strong> mode using synthetic products, orders, and hospital slots. Live calls and external writes remain disabled until credentials are validated and server webhooks are provisioned.
          </p>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap items-center gap-5 border-b border-slate-200 dark:border-slate-800 text-xs">
        {(['all', 'commerce', 'healthcare', 'productivity', 'messaging', 'telephony'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setCategoryTab(tab)}
            className={`pb-2.5 border-b-2 capitalize font-medium transition-colors ${
              categoryTab === tab
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {integrations.map((intg) => (
          <div
            key={intg.id}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col"
          >
            <div className="flex items-start justify-between gap-2 mb-1">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{intg.name}</h4>
              <span className="text-[11px] text-slate-500 text-right shrink-0">
                {intg.dataSource === 'live_configured' ? 'Credentials Saved' : 'Demo Sandbox'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {intg.category ? `${intg.category.toUpperCase()} · ` : ''}{intg.description}
            </p>

            <div className="space-y-3 flex-1">
              {Object.keys(intg.fields).map((fieldKey) => (
                <div key={fieldKey}>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1 capitalize">
                    {fieldKey.replace(/([A-Z])/g, ' $1')}
                  </label>
                  <input
                    type={
                      fieldKey.toLowerCase().includes('token') ||
                      fieldKey.toLowerCase().includes('secret') ||
                      fieldKey.toLowerCase().includes('password') ||
                      fieldKey.toLowerCase().includes('key')
                        ? 'password'
                        : 'text'
                    }
                    value={getFieldVal(intg, fieldKey)}
                    onChange={(e) => setFieldVal(intg.id, fieldKey, e.target.value)}
                    placeholder={`Enter ${fieldKey}`}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>

            {messages[intg.id] && (
              <p className="mt-3 text-[11px] text-amber-600 dark:text-amber-400 leading-relaxed">
                {messages[intg.id]}
              </p>
            )}

            <button
              onClick={() => void handleSave(intg)}
              className="mt-4 h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              Validate & Save Configuration
            </button>
            <p className="text-[11px] text-slate-400 mt-2 text-center">
              Live dispatch gated · Demo sandbox remains isolated
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, workspace, updateSettings, purgeAllActivityData, signOutUser, theme, toggleTheme } = useWorkspace();
  const [workspaceName, setWorkspaceName] = useState(workspace?.settings.workspaceName || 'VoxDesk Operations');
  const [defaultLanguage, setDefaultLanguage] = useState(workspace?.settings.defaultLanguage || 'auto');
  const [recordingConsentRequired, setRecordingConsentRequired] = useState(
    workspace?.settings.recordingConsentRequired !== false
  );
  const [strictPrivacyGuard, setStrictPrivacyGuard] = useState(
    workspace?.settings.strictPrivacyGuard !== false
  );
  const [emergencyNumber, setEmergencyNumber] = useState(
    workspace?.settings.emergencyNumber || '108 / 112 (India) · 911 (US)'
  );
  const [currency, setCurrency] = useState<'INR' | 'USD'>(workspace?.settings.currency || 'INR');
  const [voiceEngine, setVoiceEngine] = useState<'gemini_live' | 'local_engine'>(
    workspace?.settings.voiceEngine || 'gemini_live'
  );
  const [engineStatus, setEngineStatus] = useState<{
    engines: Array<{
      id: 'gemini_live' | 'local_engine';
      name: string;
      status: 'online' | 'offline' | 'unconfigured';
      pipeline: string;
      estimatedAiCostPerMinUsd: string;
      hardwareRequirement: string;
      notes: string;
    }>;
  } | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [purgeResult, setPurgeResult] = useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    fetch('/api/voice-engines/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.engines) setEngineStatus(data);
      })
      .catch(() => {
        // Non-blocking status probe
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      workspaceName: workspaceName.trim() || 'VoxDesk Operations',
      defaultLanguage,
      recordingConsentRequired,
      strictPrivacyGuard,
      emergencyNumber,
      preferredModel: 'gemini-4-live',
      voiceEngine,
      currency,
    });
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 3000);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Workspace & Safety Settings
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as {user?.email || 'Google user'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Workspace Name
            </label>
            <input
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Default Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as 'INR' | 'USD')}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Default Language Mode
            </label>
            <select
              value={defaultLanguage}
              onChange={(e) => setDefaultLanguage(e.target.value as typeof defaultLanguage)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="auto">Auto-detect (EN / HI / TE)</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="te">Telugu</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Hospital Emergency Directive
            </label>
            <input
              value={emergencyNumber}
              onChange={(e) => setEmergencyNumber(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Voice Engine Provider
              </label>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Gemini Live is default. Switch to self-hosted worker only after deploying <code className="font-mono">local-voice-engine/</code>.
              </p>
            </div>
            <select
              value={voiceEngine}
              onChange={(e) => setVoiceEngine(e.target.value as 'gemini_live' | 'local_engine')}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100 shrink-0"
            >
              <option value="gemini_live">Gemini Live (Default)</option>
              <option value="local_engine">Self-Hosted Local Engine (Optional)</option>
            </select>
          </div>
          {engineStatus && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
              {engineStatus.engines.map((eng) => (
                <div
                  key={eng.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{eng.name}</span>
                    <span
                      className={
                        eng.status === 'online'
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium uppercase tracking-wide text-[10px]'
                          : 'text-amber-600 dark:text-amber-400 font-medium uppercase tracking-wide text-[10px]'
                      }
                    >
                      {eng.status}
                    </span>
                  </div>
                  <p className="text-slate-500">{eng.estimatedAiCostPerMinUsd}</p>
                  <p className="text-slate-500">{eng.notes}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 pt-2">
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={recordingConsentRequired}
              onChange={(e) => setRecordingConsentRequired(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Require explicit caller consent before microphone streaming
          </label>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={strictPrivacyGuard}
              onChange={(e) => setStrictPrivacyGuard(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Enforce PII guard (never collect banking PINs, passwords, cards, or OTPs)
          </label>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-red-600 dark:text-red-400 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
          <div className="flex items-center gap-3">
            {savedMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">Settings saved</span>}
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Save Settings
            </button>
          </div>
        </div>
      </form>

      {/* Privacy & Data Deletion (GDPR / DPDP) */}
      <div className="bg-white dark:bg-[#111827] border border-red-200 dark:border-red-900/50 rounded-xl p-6 space-y-3">
        <h3 className="text-sm font-semibold text-red-600 dark:text-red-400">
          Privacy & Data Retention (Delete Activity Data)
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Permanently delete all recorded call transcripts, appointments, support tickets, and uploaded knowledge base documents from your tenant workspace. Your agents and synthetic demo catalogs remain intact.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {purgeConfirm ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  const res = await purgeAllActivityData();
                  setPurgeResult(`Deleted ${res.deletedCount} records permanently from Firestore.`);
                  setPurgeConfirm(false);
                }}
                className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
              >
                Confirm Permanent Deletion
              </button>
              <button
                type="button"
                onClick={() => setPurgeConfirm(false)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setPurgeConfirm(true)}
              className="h-9 px-4 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium"
            >
              Delete All Recorded Activity Data
            </button>
          )}
          {purgeResult && <span className="text-xs text-emerald-600 dark:text-emerald-400">{purgeResult}</span>}
        </div>
      </div>

      {/* Setup & Runtime Documentation */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
          Architecture & Setup Notes
        </h3>
        <p>• Voice engine uses <strong className="font-mono text-slate-800 dark:text-slate-200">gemini-4-live</strong> over server-proxied WebSockets with 16kHz PCM input and 24kHz PCM gapless playback.</p>
        <p>• Voice previews use <strong className="font-mono text-slate-800 dark:text-slate-200">gemini-3.8-flash-lite-tts</strong> (WAV audio) and summaries/PDF extraction use <strong className="font-mono text-slate-800 dark:text-slate-200">gemini-helium</strong>.</p>
        <p>• Your Gemini API credential lives exclusively on the server via <strong className="font-mono text-slate-800 dark:text-slate-200">GEMINI_API_KEY</strong> in Settings → Secrets.</p>
        <p>• Optional telephony (Twilio, Exotel, SIP) stays disabled until credentials and public webhooks are configured; browser calling works independently.</p>
      </div>
    </div>
  );
};
