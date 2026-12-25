import React, { useState } from 'react';
import {
  AudioLines,
  BarChart3,
  BookOpen,
  Bot,
  Calendar,
  Code2,
  FileText,
  Globe,
  History,
  LayoutDashboard,
  Loader2,
  Menu,
  Mic,
  Moon,
  PhoneCall,
  Plug,
  Plus,
  Radio,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { SignInView } from './components/SignInView';
import { PublicWidgetView } from './components/PublicWidgetView';
import { VoicePlayground } from './components/VoicePlayground';
import { AnalyticsPage, OverviewPage } from './components/pages/OverviewAndAnalytics';
import { AgentsListPage, CreateAgentPage } from './components/pages/AgentsPages';
import { CallHistoryPage, LiveCallsPage, TranscriptsPage } from './components/pages/CallsPages';
import { CustomersPage, OrdersPage } from './components/pages/EcommercePages';
import { AppointmentsPage, SupportTicketsPage } from './components/pages/HospitalAndTicketsPages';
import { IntegrationsPage, KnowledgeBasePage, SettingsPage } from './components/pages/OperationsPages';
import {
  DeveloperPage,
  QaSecurityPage,
  TeamBillingPage,
  TelephonyPage,
  WidgetsPage,
} from './components/pages/EnterprisePages';
import { OnboardingPage } from './components/pages/OnboardingPage';
import type { DashboardPage } from './types/domain';

interface NavGroup {
  label: string;
  items: Array<{ id: DashboardPage; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'onboarding', label: 'Setup Wizard', icon: Plus },
      { id: 'playground', label: 'Voice Playground', icon: Mic },
      { id: 'agents', label: 'AI Agents', icon: Bot },
      { id: 'create-agent', label: 'Create Agent', icon: Plus },
    ],
  },
  {
    label: 'Calls & Insights',
    items: [
      { id: 'live-calls', label: 'Live Calls', icon: Radio },
      { id: 'call-history', label: 'Call History', icon: History },
      { id: 'transcripts', label: 'Transcripts', icon: FileText },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Support Operations',
    items: [
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'appointments', label: 'Appointments', icon: Calendar },
      { id: 'tickets', label: 'Support Tickets', icon: Ticket },
    ],
  },
  {
    label: 'Channels & Platform',
    items: [
      { id: 'telephony', label: 'Telephony', icon: PhoneCall },
      { id: 'widgets', label: 'Voice Widget', icon: Globe },
      { id: 'team', label: 'Team & Usage', icon: Users },
      { id: 'developer', label: 'Developer API', icon: Code2 },
      { id: 'qa-security', label: 'QA & Security', icon: ShieldCheck },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { id: 'knowledge-base', label: 'Knowledge Base', icon: BookOpen },
      { id: 'integrations', label: 'Integrations', icon: Plug },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const PAGE_TITLES: Record<DashboardPage, { title: string; subtitle: string }> = {
  overview: { title: 'Overview', subtitle: 'Real-time voice agent metrics, demo records, and call outcomes.' },
  onboarding: { title: 'Customer Onboarding', subtitle: '11-step commercial setup wizard with 9 industry templates.' },
  agents: { title: 'AI Agents', subtitle: 'Pre-built e-commerce, hospital, and custom voice agents.' },
  'create-agent': { title: 'Agent Builder', subtitle: 'Voice preview, flow builder, tools, webhooks, transfer, and version history.' },
  playground: { title: 'Voice Playground', subtitle: 'Speak live through your microphone with Gemini Live API.' },
  'live-calls': { title: 'Live Calls', subtitle: 'Active WebSocket voice sessions in your workspace.' },
  'call-history': { title: 'Call History', subtitle: 'Measured duration, latency, sentiment, and call summaries.' },
  transcripts: { title: 'Transcripts', subtitle: 'Full timestamped conversations and exportable logs.' },
  customers: { title: 'Customers', subtitle: '30 synthetic e-commerce customer profiles.' },
  orders: { title: 'Orders & Products', subtitle: '100 sample orders and 50 catalog items with confirmation-gated updates.' },
  appointments: { title: 'Hospital Appointments', subtitle: '20 doctors, 10 departments, diagnostics, and duplicate-slot protection.' },
  tickets: { title: 'Support Tickets', subtitle: 'Customer complaints and receptionist escalations.' },
  'knowledge-base': { title: 'Knowledge Base', subtitle: 'PDF, TXT, CSV, URL, and manual documents used for grounded answers.' },
  integrations: { title: 'Integrations', subtitle: 'Shopify, WooCommerce, REST API, HMS, CRM, Calendar, Messaging & Telephony.' },
  telephony: { title: 'Telephony & Queue', subtitle: 'Optional Twilio, Exotel, SIP trunking, TwiML webhooks, and consent-gated callbacks.' },
  widgets: { title: 'Public Voice Widget', subtitle: 'Embeddable JavaScript voice assistant with domain allowlist & rate limiting.' },
  team: { title: 'Team, Orgs & Usage', subtitle: 'Multi-organization switching, RBAC roles, free-tier usage, and CSV reports.' },
  developer: { title: 'Developer API', subtitle: 'SHA-256 hashed API keys and REST/WebSocket integration docs.' },
  'qa-security': { title: 'QA & Security Audit', subtitle: 'Measured automated evaluation results, live latency benchmarks, and active guards.' },
  analytics: { title: 'Analytics', subtitle: 'Charts derived strictly from recorded call performance.' },
  settings: { title: 'Settings', subtitle: 'Workspace preferences, consent controls, data deletion, and setup notes.' },
};

const PREVIEW_PAGES = new Set<DashboardPage>(['overview', 'analytics', 'call-history', 'transcripts']);

const DashboardShell: React.FC<{ preview: boolean }> = ({ preview }) => {
  const {
    user,
    authReady,
    loadingData,
    dataError,
    refreshWorkspace,
    theme,
    toggleTheme,
    activePage,
    setActivePage,
    setEditingAgent,
  } = useWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F19]">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user && !preview) {
    return <SignInView />;
  }

  const pageMeta = PAGE_TITLES[activePage];

  const renderPage = () => {
    if (preview && !PREVIEW_PAGES.has(activePage)) {
      return (
        <p className="rounded-lg border border-slate-300 p-4 text-sm dark:border-slate-700">
          {pageMeta.title} is available in a VoxDesk installation connected to its server.
        </p>
      );
    }
    switch (activePage) {
      case 'overview': return <OverviewPage />;
      case 'onboarding': return <OnboardingPage />;
      case 'agents': return <AgentsListPage />;
      case 'create-agent': return <CreateAgentPage />;
      case 'playground': return <VoicePlayground />;
      case 'live-calls': return <LiveCallsPage />;
      case 'call-history': return <CallHistoryPage />;
      case 'transcripts': return <TranscriptsPage />;
      case 'customers': return <CustomersPage />;
      case 'orders': return <OrdersPage />;
      case 'appointments': return <AppointmentsPage />;
      case 'tickets': return <SupportTicketsPage />;
      case 'knowledge-base': return <KnowledgeBasePage />;
      case 'integrations': return <IntegrationsPage />;
      case 'telephony': return <TelephonyPage />;
      case 'widgets': return <WidgetsPage />;
      case 'team': return <TeamBillingPage />;
      case 'developer': return <DeveloperPage />;
      case 'qa-security': return <QaSecurityPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'settings': return <SettingsPage />;
      default: return <OverviewPage />;
    }
  };

  const navigate = (page: DashboardPage) => {
    if (page === 'create-agent') setEditingAgent(null);
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] h-screen sticky top-0">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800/80">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <AudioLines className="w-4 h-4" />
          </div>
          <span className="text-base font-semibold tracking-tight whitespace-nowrap">VoxDesk</span>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigate(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
            {(user?.displayName || user?.email || 'V').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
              {preview ? 'Preview workspace' : user?.displayName || 'Workspace Owner'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white dark:bg-[#0F1623] h-full border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <span className="text-base font-semibold">VoxDesk</span>
              <button onClick={() => setMobileMenuOpen(false)} aria-label="Close menu">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-4">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <div className="px-3 mb-1 text-[11px] font-medium text-slate-400">{group.label}</div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigate(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm ${
                          activePage === item.id
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 font-medium'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0B0F19]/80 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                {pageMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={toggleTheme}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!preview && activePage !== 'playground' && (
              <button
                onClick={() => navigate('playground')}
                className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                Voice Call
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {preview && (
            <p role="status" className="mb-4 rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100">
              GitHub Pages preview with sample data. Live calls, sign-in, and workspace changes require the VoxDesk server.
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">{pageMeta.subtitle}</p>

          {loadingData ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <span>Loading your tenant workspace from Firestore…</span>
            </div>
          ) : dataError ? (
            <div className="p-6 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 space-y-3">
              <div>{dataError}</div>
              <button
                onClick={() => void refreshWorkspace()}
                className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
              >
                Retry Load
              </button>
            </div>
          ) : (
            renderPage()
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  const preview = import.meta.env.MODE === 'pages';
  const widgetId =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('widget') : null;

  if (widgetId && !preview) {
    return (
      <ErrorBoundary>
        <PublicWidgetView widgetId={widgetId} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <WorkspaceProvider preview={preview}>
        <DashboardShell preview={preview} />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
