import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  Globe,
  Mic,
  PhoneCall,
  Plug,
  Rocket,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { INDUSTRY_TEMPLATES } from '../../data/industryTemplates';
import { PRESET_VOICES } from '../../data/voices';
import type { AgentLanguage, KnowledgeDoc, Organization, VoiceAgent, WidgetConfig } from '../../types/domain';

const STEP_LABELS = [
  { id: 1, label: 'Register Org', icon: Building2 },
  { id: 2, label: 'Industry', icon: Sparkles },
  { id: 3, label: 'Create Agent', icon: Bot },
  { id: 4, label: 'Knowledge Base', icon: BookOpen },
  { id: 5, label: 'Integrations', icon: Plug },
  { id: 6, label: 'Voice & Lang', icon: Mic },
  { id: 7, label: 'Test Agent', icon: Mic },
  { id: 8, label: 'Escalation', icon: ShieldAlert },
  { id: 9, label: 'Website Widget', icon: Globe },
  { id: 10, label: 'Phone Number', icon: PhoneCall },
  { id: 11, label: 'Publish', icon: Rocket },
];

export const OnboardingPage: React.FC = () => {
  const {
    user,
    workspace,
    saveOrganizations,
    upsertAgent,
    addKnowledgeDoc,
    saveWidgets,
    updateSettings,
    setActivePage,
    setSelectedAgentId,
  } = useWorkspace();

  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedAgentId, setPublishedAgentId] = useState<string | null>(null);

  // Step 1: Organization
  const [orgName, setOrgName] = useState(workspace?.settings.workspaceName || 'My Business');
  const [orgPlan, setOrgPlan] = useState<Organization['plan']>('free_tier');

  // Step 2: Industry Template (9 templates)
  const [templateId, setTemplateId] = useState(INDUSTRY_TEMPLATES[0].id);
  const template = INDUSTRY_TEMPLATES.find((t) => t.id === templateId) || INDUSTRY_TEMPLATES[0];

  // Step 3: Agent Basics
  const [agentName, setAgentName] = useState(template.defaultAgentName);
  const [greeting, setGreeting] = useState(template.greetingMessage);
  const [systemPrompt, setSystemPrompt] = useState(template.systemPrompt);

  // Step 4: Knowledge Base
  const [kbTitle, setKbTitle] = useState(template.sampleKbTitle);
  const [kbContent, setKbContent] = useState(template.sampleKbContent);

  // Step 5: Connected Business Systems (checkbox selection — keeps sandbox safe)
  const [selectedIntegrations, setSelectedIntegrations] = useState<string[]>(['custom_rest']);

  // Step 6: Voice & Language
  const [voiceName, setVoiceName] = useState(template.defaultVoiceName);
  const [language, setLanguage] = useState<AgentLanguage>(template.defaultLanguage);

  // Step 8: Escalation
  const [transferNumber, setTransferNumber] = useState('');
  const [escalationRules, setEscalationRules] = useState(template.escalationRules);

  // Step 9: Widget
  const [createWidget, setCreateWidget] = useState(true);
  const [allowedDomains, setAllowedDomains] = useState('localhost');
  const [widgetColor, setWidgetColor] = useState('#2563EB');

  // Step 10: Optional Telephony Number
  const [phoneProvider, setPhoneProvider] = useState<'none' | 'twilio' | 'exotel' | 'sip'>('none');
  const [phoneNumber, setPhoneNumber] = useState('');

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const tpl = INDUSTRY_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setAgentName(tpl.defaultAgentName);
    setGreeting(tpl.greetingMessage);
    setSystemPrompt(tpl.systemPrompt);
    setKbTitle(tpl.sampleKbTitle);
    setKbContent(tpl.sampleKbContent);
    setVoiceName(tpl.defaultVoiceName);
    setLanguage(tpl.defaultLanguage);
    setEscalationRules(tpl.escalationRules);
  };

  const handlePublish = async () => {
    if (!workspace || !user) return;
    setBusy(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      const orgId = `org_${Date.now()}`;
      const newOrg: Organization = {
        id: orgId,
        name: orgName.trim() || 'My Business',
        industry: template.industry,
        plan: orgPlan,
        monthlyMinuteLimit: orgPlan === 'free_tier' ? 60 : orgPlan === 'starter' ? 500 : orgPlan === 'growth' ? 2500 : 10000,
        billingActive: false,
        createdAt: now,
      };
      await saveOrganizations([newOrg, ...(workspace.organizations || [])]);

      let kbIds: string[] = [];
      if (kbTitle.trim() && kbContent.trim()) {
        const kbDoc: KnowledgeDoc = {
          id: `kb_${Date.now()}`,
          ownerId: user.uid,
          title: kbTitle.trim(),
          sourceType: 'manual',
          sourceLabel: 'Onboarding Wizard',
          category: template.industry === 'ecommerce' ? 'ecommerce' : template.industry === 'hospital' ? 'hospital' : 'general',
          content: kbContent.trim(),
          charCount: kbContent.trim().length,
          createdAt: now,
        };
        await addKnowledgeDoc(kbDoc);
        kbIds = [kbDoc.id];
      }

      const selectedVoice = PRESET_VOICES.find((v) => v.id === voiceName) || PRESET_VOICES[0];
      const newAgentId = `agt_${Date.now()}`;
      const agent: VoiceAgent = {
        id: newAgentId,
        ownerId: user.uid,
        name: agentName.trim() || template.defaultAgentName,
        businessName: orgName.trim() || 'My Business',
        industry: template.industry,
        voiceName: selectedVoice.id,
        voiceGender: selectedVoice.gender,
        language,
        personality: `Professional ${template.name} voice support executive`,
        systemPrompt: systemPrompt.trim(),
        greetingMessage: greeting.trim(),
        closingMessage: template.closingMessage,
        businessInfo: `${orgName.trim()} (${template.name})`,
        workingHours: template.workingHours,
        escalationRules: escalationRules.trim(),
        transferNumber: transferNumber.trim() || undefined,
        faqs: [],
        knowledgeDocIds: kbIds,
        status: 'published',
        version: 1,
        enabledTools: template.recommendedTools,
        createdAt: now,
        updatedAt: now,
      };
      await upsertAgent(agent, true);

      if (createWidget) {
        const wdg: WidgetConfig = {
          id: `wdg_${Date.now()}`,
          name: `${orgName.trim()} Web Widget`,
          agentId: newAgentId,
          brandName: orgName.trim() || 'Support',
          primaryColor: widgetColor,
          buttonLabel: 'Talk to Support',
          welcomeText: greeting.trim(),
          allowedDomains: allowedDomains.split(',').map((d) => d.trim()).filter(Boolean),
          rateLimitPerMin: 10,
          enabled: true,
          createdAt: now,
        };
        await saveWidgets([wdg, ...(workspace.widgets || [])]);
      }

      await updateSettings({
        ...workspace.settings,
        workspaceName: orgName.trim() || workspace.settings.workspaceName,
        activeOrgId: orgId,
        defaultLanguage: language,
        onboardingCompleted: true,
      });

      setSelectedAgentId(newAgentId);
      setPublishedAgentId(newAgentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete onboarding.');
    } finally {
      setBusy(false);
    }
  };

  const progressPct = Math.round((step / STEP_LABELS.length) * 100);

  return (
    <div className="space-y-6">
      {/* Stepper Header */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Commercial Onboarding · Step {step} of {STEP_LABELS.length}: {STEP_LABELS[step - 1].label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Guided setup across 9 industry templates. Live PSTN dialing &amp; paid billing stay disabled until approved.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400 shrink-0">{progressPct}%</span>
        </div>
        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {STEP_LABELS.map((s) => (
            <button
              key={s.id}
              onClick={() => setStep(s.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                step === s.id
                  ? 'bg-blue-600 text-white'
                  : s.id < step
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {s.id}. {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Step Body */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 min-h-[300px]">
        {step === 1 && (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold">1. Register Organization</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Business / Organization Name</label>
                <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Initial Tier</label>
                <select value={orgPlan} onChange={(e) => setOrgPlan(e.target.value as Organization['plan'])} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm">
                  <option value="free_tier">Free Sandbox (60 min/mo · No customer PII)</option>
                  <option value="starter">Starter ($49/mo · Billing disabled until approved)</option>
                  <option value="growth">Growth ($199/mo · Billing disabled until approved)</option>
                  <option value="enterprise">Enterprise ($699/mo · Custom SLA)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">2. Select Industry Template ({INDUSTRY_TEMPLATES.length} templates)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {INDUSTRY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    templateId === tpl.id
                      ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{tpl.name}</div>
                  <p className="text-xs text-slate-500 mt-1">{tpl.tagline}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-semibold">3. Create AI Voice Agent ({template.name})</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Agent Name</label>
                <input value={agentName} onChange={(e) => setAgentName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Greeting Message</label>
                <input value={greeting} onChange={(e) => setGreeting(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">System Prompt</label>
                <textarea value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} rows={4} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-semibold">4. Add Initial Knowledge Base</h3>
            <p className="text-xs text-slate-500">You can also upload PDF, TXT, CSV, or website URLs later from the Knowledge Base page.</p>
            <input value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} placeholder="Document title" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
            <textarea value={kbContent} onChange={(e) => setKbContent(e.target.value)} rows={5} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">5. Connect Business Systems (Optional)</h3>
            <p className="text-xs text-slate-500">Select systems to configure credentials later under Integrations. Demo sandbox stays isolated from live data.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                { id: 'shopify', label: 'Shopify Store' },
                { id: 'woocommerce', label: 'WooCommerce' },
                { id: 'custom_rest', label: 'Custom REST API' },
                { id: 'hms', label: 'Hospital Management (HMS)' },
                { id: 'crm', label: 'CRM (HubSpot / Zoho / SF)' },
                { id: 'google_calendar', label: 'Google Calendar' },
                { id: 'email', label: 'Email Notifications' },
                { id: 'sms', label: 'SMS / WhatsApp Alerts' },
              ].map((item) => {
                const checked = selectedIntegrations.includes(item.id);
                return (
                  <label key={item.id} className={`p-3.5 rounded-lg border flex items-center gap-2.5 cursor-pointer ${checked ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIntegrations((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        )
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold">6. Configure Voice &amp; Language</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Voice Preset</label>
                <select value={voiceName} onChange={(e) => setVoiceName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm">
                  {PRESET_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>{v.name} ({v.gender})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Language Mode</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value as AgentLanguage)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm">
                  <option value="auto">Auto Detect (EN / HI / TE)</option>
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="te">Telugu (తెలుగు)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold">7. Test Agent Before Publishing</h3>
            <p className="text-xs text-slate-500">
              After publishing in step 11, launch the Voice Playground to test live microphone conversations, interruptions, English/Hindi/Telugu switching, and latency.
            </p>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
              <div><strong>Selected Agent:</strong> {agentName}</div>
              <div><strong>Voice:</strong> {voiceName} · <strong>Language:</strong> {language}</div>
              <div><strong>Greeting:</strong> “{greeting}”</div>
              <div><strong>Verified Live Baseline Cost:</strong> ~$0.023/min linear ($0.025–$0.055/min long multi-turn calls on Paid Tier).</div>
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-semibold">8. Configure Human Escalation &amp; Safety</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Human Transfer Phone Number (Optional)</label>
              <input value={transferNumber} onChange={(e) => setTransferNumber(e.target.value)} placeholder="+91 98000 00000" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Escalation Rules</label>
              <textarea value={escalationRules} onChange={(e) => setEscalationRules(e.target.value)} rows={4} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
            </div>
          </div>
        )}

        {step === 9 && (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold">9. Generate Embeddable Website Widget</h3>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={createWidget} onChange={(e) => setCreateWidget(e.target.checked)} />
              Create a ready-to-embed website voice button (5-min HMAC tokens + replay guard)
            </label>
            {createWidget && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Authorized Domains (comma-separated)</label>
                  <input value={allowedDomains} onChange={(e) => setAllowedDomains(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Brand Color</label>
                  <input type="color" value={widgetColor} onChange={(e) => setWidgetColor(e.target.value)} className="h-9 w-12 rounded border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
            )}
          </div>
        )}

        {step === 10 && (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold">10. Connect Phone Number (Optional)</h3>
            <p className="text-xs text-slate-500">
              Live inbound/outbound PSTN dialing stays disabled until server credentials and <code className="font-mono">TELEPHONY_LIVE_APPROVED=true</code> are configured.
            </p>
            <select value={phoneProvider} onChange={(e) => setPhoneProvider(e.target.value as 'none' | 'twilio' | 'exotel' | 'sip')} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm">
              <option value="none">Skip for now (Use Browser / Website Widget)</option>
              <option value="twilio">Twilio Voice (HMAC-SHA1 verified webhook)</option>
              <option value="exotel">Exotel India (HMAC-SHA256 verified webhook)</option>
              <option value="sip">Custom SIP Trunking</option>
            </select>
            {phoneProvider !== 'none' && (
              <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+91 80 0000 0000" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm" />
            )}
          </div>
        )}

        {step === 11 && (
          <div className="space-y-4 max-w-2xl">
            <h3 className="text-base font-semibold">11. Review &amp; Publish Agent</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div><strong>Organization:</strong> {orgName}</div>
              <div><strong>Industry:</strong> {template.name}</div>
              <div><strong>Agent:</strong> {agentName}</div>
              <div><strong>Voice / Lang:</strong> {voiceName} / {language}</div>
              <div><strong>KB Doc:</strong> {kbTitle || 'None'}</div>
              <div><strong>Widget:</strong> {createWidget ? `Enabled (${allowedDomains})` : 'Skipped'}</div>
              <div><strong>Telephony:</strong> {phoneProvider === 'none' ? 'Browser/Widget Only' : `${phoneProvider} (${phoneNumber || 'pending'})`}</div>
              <div><strong>Live Billing:</strong> Disabled (Sandbox Safe)</div>
            </div>

            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            {publishedAgentId ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  Workspace, Agent, Knowledge Base{createWidget ? ' & Widget' : ''} Published!
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setActivePage('playground')}
                    className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium"
                  >
                    Open Voice Playground
                  </button>
                  <button
                    onClick={() => setActivePage('widgets')}
                    className="h-9 px-4 rounded-lg border border-emerald-300 dark:border-emerald-800 font-medium"
                  >
                    Get Widget Snippet
                  </button>
                </div>
              </div>
            ) : (
              <button
                disabled={busy}
                onClick={() => void handlePublish()}
                className="h-10 px-6 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Rocket className="w-4 h-4" />
                {busy ? 'Publishing…' : 'Publish Agent & Complete Setup'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between">
        <button
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        {step < STEP_LABELS.length && (
          <button
            onClick={() => setStep((s) => Math.min(STEP_LABELS.length, s + 1))}
            className="h-9 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            Continue
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
