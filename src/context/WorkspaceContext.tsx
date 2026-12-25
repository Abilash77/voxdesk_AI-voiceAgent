import { createPreviewWorkspace } from '../data/previewWorkspace';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  applyOrderMutationTransactional,
  deleteAgentDoc,
  deleteKnowledgeDoc,
  loadOrSeedWorkspace,
  purgeWorkspaceRecords,
  saveAgentDoc,
  saveAppointmentDoc,
  saveCallDoc,
  saveDatasetShard,
  saveIntegrationsShard,
  saveKnowledgeDoc,
  saveOrdersShards,
  saveTicketDoc,
  saveWorkspaceSettings,
} from '../lib/firestoreStore';
import type {
  ApiKeyMeta,
  Appointment,
  CallQueueItem,
  CallRecord,
  DashboardPage,
  IntegrationConfig,
  KnowledgeDoc,
  Order,
  Organization,
  SupportTicket,
  TeamMember,
  TenantWorkspaceState,
  VoiceAgent,
  VoiceOption,
  WidgetConfig,
} from '../types/domain';
import { PRESET_VOICES } from '../data/voices';

interface WorkspaceContextValue {
  user: User | null;
  authReady: boolean;
  loadingData: boolean;
  dataError: string | null;
  workspace: TenantWorkspaceState | null;
  voices: VoiceOption[];
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  activePage: DashboardPage;
  setActivePage: (page: DashboardPage) => void;
  selectedAgentId: string;
  setSelectedAgentId: (id: string) => void;
  editingAgent: VoiceAgent | null;
  setEditingAgent: (agent: VoiceAgent | null) => void;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  getIdToken: () => Promise<string>;
  // Mutations persisted to Firestore
  upsertAgent: (agent: VoiceAgent, isNew: boolean) => Promise<void>;
  removeAgent: (agentId: string) => Promise<void>;
  addCallRecord: (call: CallRecord) => Promise<void>;
  applyOrderUpdate: (order: Order) => Promise<void>;
  upsertAppointment: (appt: Appointment, isNew: boolean) => Promise<{ ok: boolean; error?: string }>;
  upsertTicket: (ticket: SupportTicket, isNew: boolean) => Promise<void>;
  addKnowledgeDoc: (docItem: KnowledgeDoc) => Promise<void>;
  removeKnowledgeDoc: (docId: string) => Promise<void>;
  saveIntegration: (updated: IntegrationConfig) => Promise<void>;
  saveCallQueue: (items: CallQueueItem[]) => Promise<void>;
  saveWidgets: (items: WidgetConfig[]) => Promise<void>;
  saveOrganizations: (items: Organization[]) => Promise<void>;
  saveTeamMembers: (items: TeamMember[]) => Promise<void>;
  saveApiKeys: (items: ApiKeyMeta[]) => Promise<void>;
  purgeAllActivityData: () => Promise<{ deletedCount: number }>;
  updateSettings: (next: TenantWorkspaceState['settings']) => Promise<void>;
  handleRealtimeMutation: (mutation: {
    type: string;
    order?: Order;
    appointment?: Appointment;
    ticket?: SupportTicket;
  }) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode; preview?: boolean }> = ({ children, preview = false }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(preview);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<TenantWorkspaceState | null>(() => preview ? createPreviewWorkspace() : null);
  const [voices, setVoices] = useState<VoiceOption[]>(PRESET_VOICES);
  const [activePage, setActivePage] = useState<DashboardPage>('overview');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('agent-ecommerce-aria');
  const [editingAgent, setEditingAgent] = useState<VoiceAgent | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('voxdesk_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage failures
    }
    return 'dark';
  });

  // Apply dual theme class synchronously to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('voxdesk_theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Load dynamic voice catalog from server (falls back cleanly to curated presets)
  useEffect(() => {
    if (preview) return;
    fetch('/api/voices')
      .then((r) => r.json())
      .then((d: { voices?: VoiceOption[] }) => {
        if (Array.isArray(d.voices) && d.voices.length > 0) setVoices(d.voices);
      })
      .catch(() => {
        // Keep curated presets
      });
  }, [preview]);

  // Test Firestore connectivity on boot and subscribe to Auth state
  useEffect(() => {
    if (preview) return;
    void testConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, [preview]);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const data = await loadOrSeedWorkspace(user.uid);
      setWorkspace(data);
      if (data.agents.length > 0) {
        setSelectedAgentId((prev) => (data.agents.some((a) => a.id === prev) ? prev : data.agents[0].id));
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load workspace from Firestore.');
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (preview) return;
    if (authReady && user) {
      void refreshWorkspace();
    } else if (authReady && !user) {
      setWorkspace(null);
    }
  }, [authReady, user, refreshWorkspace, preview]);

  const signIn = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setWorkspace(null);
    setActivePage('overview');
  }, []);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    return auth.currentUser.getIdToken();
  }, []);

  const upsertAgent = useCallback(async (agent: VoiceAgent, isNew: boolean) => {
    if (!user || !workspace) return;
    await saveAgentDoc(user.uid, agent, isNew);
    setWorkspace((prev) => {
      if (!prev) return prev;
      const agents = isNew
        ? [agent, ...prev.agents]
        : prev.agents.map((a) => (a.id === agent.id ? agent : a));
      return { ...prev, agents };
    });
    setSelectedAgentId(agent.id);
  }, [user, workspace]);

  const removeAgent = useCallback(async (agentId: string) => {
    if (!user || !workspace) return;
    await deleteAgentDoc(user.uid, agentId);
    setWorkspace((prev) => {
      if (!prev) return prev;
      const agents = prev.agents.filter((a) => a.id !== agentId);
      if (selectedAgentId === agentId && agents.length > 0) {
        setSelectedAgentId(agents[0].id);
      }
      return { ...prev, agents };
    });
  }, [user, workspace, selectedAgentId]);

  const addCallRecord = useCallback(async (call: CallRecord) => {
    if (!user) return;
    await saveCallDoc(user.uid, call);
    setWorkspace((prev) => {
      if (!prev) return prev;
      return { ...prev, calls: [call, ...prev.calls] };
    });
  }, [user]);

  const applyOrderUpdate = useCallback(async (updatedOrder: Order) => {
    if (!user || !workspace) return;
    const nextOrders = workspace.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
    await saveOrdersShards(user.uid, nextOrders);
    setWorkspace((prev) => (prev ? { ...prev, orders: nextOrders } : prev));
  }, [user, workspace]);

  const upsertAppointment = useCallback(
    async (appt: Appointment, isNew: boolean): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !workspace) return { ok: false, error: 'Workspace not loaded.' };
      if (appt.bookingType === 'consultation' && appt.status !== 'cancelled') {
        const duplicate = workspace.appointments.find(
          (a) =>
            a.id !== appt.id &&
            a.doctorId === appt.doctorId &&
            a.date === appt.date &&
            a.timeSlot === appt.timeSlot &&
            a.status !== 'cancelled'
        );
        if (duplicate) {
          return {
            ok: false,
            error: `${appt.doctorName} already has an active appointment on ${appt.date} at ${appt.timeSlot}. Please pick another slot.`,
          };
        }
      }
      await saveAppointmentDoc(user.uid, appt, isNew);
      setWorkspace((prev) => {
        if (!prev) return prev;
        const appointments = isNew
          ? [appt, ...prev.appointments]
          : prev.appointments.map((a) => (a.id === appt.id ? appt : a));
        return { ...prev, appointments };
      });
      return { ok: true };
    },
    [user, workspace]
  );

  const upsertTicket = useCallback(async (ticket: SupportTicket, isNew: boolean) => {
    if (!user) return;
    await saveTicketDoc(user.uid, ticket, isNew);
    setWorkspace((prev) => {
      if (!prev) return prev;
      const tickets = isNew
        ? [ticket, ...prev.tickets]
        : prev.tickets.map((t) => (t.id === ticket.id ? ticket : t));
      return { ...prev, tickets };
    });
  }, [user]);

  const addKnowledgeDoc = useCallback(async (docItem: KnowledgeDoc) => {
    if (!user) return;
    await saveKnowledgeDoc(user.uid, docItem);
    setWorkspace((prev) => (prev ? { ...prev, knowledgeDocs: [docItem, ...prev.knowledgeDocs] } : prev));
  }, [user]);

  const removeKnowledgeDoc = useCallback(async (docId: string) => {
    if (!user) return;
    await deleteKnowledgeDoc(user.uid, docId);
    setWorkspace((prev) =>
      prev ? { ...prev, knowledgeDocs: prev.knowledgeDocs.filter((d) => d.id !== docId) } : prev
    );
  }, [user]);

  const saveIntegration = useCallback(async (updated: IntegrationConfig) => {
    if (!user || !workspace) return;
    const next = workspace.integrations.map((i) => (i.id === updated.id ? updated : i));
    await saveIntegrationsShard(user.uid, next);
    setWorkspace((prev) => (prev ? { ...prev, integrations: next } : prev));
  }, [user, workspace]);

  const syncWidgetsToServer = useCallback(async (widgetsList: WidgetConfig[], agentsList: VoiceAgent[]) => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      await fetch('/api/widget/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ widgets: widgetsList, agents: agentsList }),
      });
    } catch {
      // Non-blocking sync
    }
  }, []);

  const saveCallQueue = useCallback(async (items: CallQueueItem[]) => {
    if (!user) return;
    await saveDatasetShard(user.uid, 'call_queue', 'call_queue', items);
    setWorkspace((prev) => (prev ? { ...prev, callQueue: items } : prev));
  }, [user]);

  const saveWidgets = useCallback(async (items: WidgetConfig[]) => {
    if (!user || !workspace) return;
    await saveDatasetShard(user.uid, 'widgets', 'widgets', items);
    setWorkspace((prev) => (prev ? { ...prev, widgets: items } : prev));
    void syncWidgetsToServer(items, workspace.agents);
  }, [user, workspace, syncWidgetsToServer]);

  const saveOrganizations = useCallback(async (items: Organization[]) => {
    if (!user) return;
    await saveDatasetShard(user.uid, 'organizations', 'organizations', items);
    setWorkspace((prev) => (prev ? { ...prev, organizations: items } : prev));
  }, [user]);

  const saveTeamMembers = useCallback(async (items: TeamMember[]) => {
    if (!user) return;
    await saveDatasetShard(user.uid, 'team_members', 'team_members', items);
    setWorkspace((prev) => (prev ? { ...prev, teamMembers: items } : prev));
  }, [user]);

  const saveApiKeys = useCallback(async (items: ApiKeyMeta[]) => {
    if (!user) return;
    await saveDatasetShard(user.uid, 'api_keys', 'api_keys', items);
    setWorkspace((prev) => (prev ? { ...prev, apiKeys: items } : prev));
  }, [user]);

  const purgeAllActivityData = useCallback(async () => {
    if (!user) return { deletedCount: 0 };
    const result = await purgeWorkspaceRecords(user.uid);
    setWorkspace((prev) =>
      prev ? { ...prev, calls: [], appointments: [], tickets: [], knowledgeDocs: [] } : prev
    );
    return result;
  }, [user]);

  // Auto-sync widgets whenever workspace loads or agents change
  useEffect(() => {
    if (user && workspace?.widgets && workspace.widgets.length > 0 && workspace.agents.length > 0) {
      void syncWidgetsToServer(workspace.widgets, workspace.agents);
    }
  }, [user, workspace?.widgets, workspace?.agents, syncWidgetsToServer]);

  const updateSettings = useCallback(async (next: TenantWorkspaceState['settings']) => {
    if (!user) return;
    await saveWorkspaceSettings(user.uid, next);
    setWorkspace((prev) => (prev ? { ...prev, settings: next } : prev));
  }, [user]);

  // Persists real-time mutations produced by Gemini Live function calls
  const handleRealtimeMutation = useCallback(
    async (mutation: { type: string; order?: Order; appointment?: Appointment; ticket?: SupportTicket }) => {
      if (!user) return;
      if (mutation.type === 'order_updated' && mutation.order) {
        const updatedOrder = mutation.order;
        const txResult = await applyOrderMutationTransactional(user.uid, updatedOrder);
        if (!txResult.deduplicated) {
          setWorkspace((prev) => {
            if (!prev) return prev;
            const nextOrders = prev.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
            return { ...prev, orders: nextOrders };
          });
        }
      } else if (mutation.type === 'appointment_created' && mutation.appointment) {
        const appt = mutation.appointment;
        await saveAppointmentDoc(user.uid, appt, true);
        setWorkspace((prev) => (prev ? { ...prev, appointments: [appt, ...prev.appointments] } : prev));
      } else if (mutation.type === 'appointment_updated' && mutation.appointment) {
        const appt = mutation.appointment;
        await saveAppointmentDoc(user.uid, appt, false);
        setWorkspace((prev) =>
          prev ? { ...prev, appointments: prev.appointments.map((a) => (a.id === appt.id ? appt : a)) } : prev
        );
      } else if (mutation.type === 'ticket_created' && mutation.ticket) {
        const tkt = mutation.ticket;
        await saveTicketDoc(user.uid, tkt, true);
        setWorkspace((prev) => (prev ? { ...prev, tickets: [tkt, ...prev.tickets] } : prev));
      }
    },
    [user]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        authReady,
        loadingData,
        dataError,
        workspace,
        voices,
        theme,
        toggleTheme,
        activePage,
        setActivePage,
        selectedAgentId,
        setSelectedAgentId,
        editingAgent,
        setEditingAgent,
        signIn,
        signOutUser,
        refreshWorkspace,
        getIdToken,
        upsertAgent,
        removeAgent,
        addCallRecord,
        applyOrderUpdate,
        upsertAppointment,
        upsertTicket,
        addKnowledgeDoc,
        removeKnowledgeDoc,
        saveIntegration,
        saveCallQueue,
        saveWidgets,
        saveOrganizations,
        saveTeamMembers,
        saveApiKeys,
        purgeAllActivityData,
        updateSettings,
        handleRealtimeMutation,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
