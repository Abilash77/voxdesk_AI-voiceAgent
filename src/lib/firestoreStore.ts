import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  generateDefaultIntegrations,
  generateSeedAgents,
  generateSeedAppointments,
  generateSeedCustomers,
  generateSeedDepartments,
  generateSeedDiagnosticTests,
  generateSeedDoctors,
  generateSeedInsuranceProviders,
  generateSeedKnowledgeDocs,
  generateSeedOrders,
  generateSeedProducts,
  generateSeedTickets,
} from '../data/seedData';
import type {
  ApiKeyMeta,
  Appointment,
  CallQueueItem,
  CallRecord,
  Customer,
  Department,
  DiagnosticTest,
  Doctor,
  InsuranceProvider,
  IntegrationConfig,
  KnowledgeDoc,
  Order,
  Organization,
  Product,
  SupportTicket,
  TeamMember,
  TenantWorkspaceState,
  VoiceAgent,
  WidgetConfig,
} from '../types/domain';

function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

export async function loadOrSeedWorkspace(uid: string): Promise<TenantWorkspaceState> {
  const userDocRef = doc(db, 'users', uid);
  let seeded = false;
  let settings: TenantWorkspaceState['settings'] = {
    workspaceName: 'VoxDesk Operations',
    defaultLanguage: 'auto',
    recordingConsentRequired: true,
    strictPrivacyGuard: true,
    emergencyNumber: '108 / 112 (India) · 911 (US)',
    preferredModel: 'gemini-4-live',
    voiceEngine: 'gemini_live',
    currency: 'INR',
  };

  try {
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      const data = snap.data();
      seeded = Boolean(data.seeded);
      settings = {
        workspaceName: String(data.workspaceName || settings.workspaceName),
        defaultLanguage: (data.defaultLanguage || 'auto') as TenantWorkspaceState['settings']['defaultLanguage'],
        recordingConsentRequired: data.recordingConsentRequired !== false,
        strictPrivacyGuard: data.strictPrivacyGuard !== false,
        emergencyNumber: String(data.emergencyNumber || settings.emergencyNumber),
        preferredModel: String(data.preferredModel || 'gemini-4-live'),
        voiceEngine: data.voiceEngine === 'local_engine' ? 'local_engine' : 'gemini_live',
        currency: data.currency === 'USD' ? 'USD' : 'INR',
        activeOrgId: data.activeOrgId ? String(data.activeOrgId) : undefined,
        onboardingCompleted: Boolean(data.onboardingCompleted),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  // First-time workspace bootstrap (uses 1 atomic batch, quota-friendly sharding)
  if (!seeded) {
    const now = new Date().toISOString();
    const products = generateSeedProducts();
    const customers = generateSeedCustomers();
    const orders = generateSeedOrders(products, customers);
    const departments = generateSeedDepartments();
    const doctors = generateSeedDoctors(departments);
    const diagnosticTests = generateSeedDiagnosticTests();
    const insuranceProviders = generateSeedInsuranceProviders();
    const agents = generateSeedAgents(uid);
    const knowledgeDocs = generateSeedKnowledgeDocs(uid);
    const appointments = generateSeedAppointments(uid, doctors);
    const tickets = generateSeedTickets(uid);
    const integrations = generateDefaultIntegrations();

    try {
      const batch = writeBatch(db);
      batch.set(userDocRef, {
        ownerId: uid,
        ...settings,
        seeded: true,
        createdAt: now,
        updatedAt: now,
      });

      // Sharded datasets (6 docs total for all 200+ demo records)
      batch.set(doc(db, 'users', uid, 'datasets', 'ecommerce_products'), stripUndefined({
        ownerId: uid, kind: 'ecommerce_products', items: products, updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'ecommerce_customers'), stripUndefined({
        ownerId: uid, kind: 'ecommerce_customers', items: customers, updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'ecommerce_orders_a'), stripUndefined({
        ownerId: uid, kind: 'ecommerce_orders', items: orders.slice(0, 50), updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'ecommerce_orders_b'), stripUndefined({
        ownerId: uid, kind: 'ecommerce_orders', items: orders.slice(50, 100), updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'hospital_departments'), stripUndefined({
        ownerId: uid, kind: 'hospital_departments', items: departments, updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'hospital_doctors'), stripUndefined({
        ownerId: uid, kind: 'hospital_doctors', items: doctors, updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'hospital_diagnostics'), stripUndefined({
        ownerId: uid, kind: 'hospital_diagnostics', items: diagnosticTests, updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'hospital_insurance'), stripUndefined({
        ownerId: uid, kind: 'hospital_insurance', items: insuranceProviders, updatedAt: now,
      }));
      batch.set(doc(db, 'users', uid, 'datasets', 'integrations'), stripUndefined({
        ownerId: uid, kind: 'integrations', items: integrations, updatedAt: now,
      }));

      for (const ag of agents) {
        batch.set(doc(db, 'users', uid, 'agents', ag.id), stripUndefined(ag));
      }
      for (const kb of knowledgeDocs) {
        batch.set(doc(db, 'users', uid, 'knowledge', kb.id), stripUndefined(kb));
      }
      for (const apt of appointments) {
        batch.set(doc(db, 'users', uid, 'appointments', apt.id), stripUndefined(apt));
      }
      for (const tkt of tickets) {
        batch.set(doc(db, 'users', uid, 'tickets', tkt.id), stripUndefined(tkt));
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    return {
      agents,
      products,
      customers,
      orders,
      departments,
      doctors,
      diagnosticTests,
      insuranceProviders,
      appointments,
      tickets,
      knowledgeDocs,
      calls: [],
      integrations,
      callQueue: [],
      widgets: [],
      organizations: [
        {
          id: 'org_default',
          name: settings.workspaceName,
          industry: 'ecommerce',
          plan: 'free_tier',
          monthlyMinuteLimit: 300,
          billingActive: false,
          createdAt: now,
        },
      ],
      teamMembers: [
        {
          id: `mem_${uid.slice(0, 8)}`,
          name: 'Workspace Owner',
          email: 'owner@workspace.local',
          role: 'owner',
          status: 'active',
          orgId: 'org_default',
          addedAt: now,
        },
      ],
      apiKeys: [],
      settings: { ...settings, activeOrgId: 'org_default' },
    };
  }

  // Subsequent visits: read tenant collections in parallel with bounded queries
  try {
    const [
      agentsSnap,
      callsSnap,
      appointmentsSnap,
      ticketsSnap,
      kbSnap,
      datasetsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'agents'), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'calls'), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'appointments'), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'tickets'), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'knowledge'), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'datasets'), limit(20))),
    ]);

    const dsMap = new Map<string, unknown[]>();
    for (const d of datasetsSnap.docs) {
      dsMap.set(d.id, (d.data().items as unknown[]) || []);
    }

    const products = (dsMap.get('ecommerce_products') as Product[]) || generateSeedProducts();
    const customers = (dsMap.get('ecommerce_customers') as Customer[]) || generateSeedCustomers();
    const ordersA = (dsMap.get('ecommerce_orders_a') as Order[]) || [];
    const ordersB = (dsMap.get('ecommerce_orders_b') as Order[]) || [];
    const orders = [...ordersA, ...ordersB].length > 0 ? [...ordersA, ...ordersB] : generateSeedOrders(products, customers);
    const departments = (dsMap.get('hospital_departments') as Department[]) || generateSeedDepartments();
    const doctors = (dsMap.get('hospital_doctors') as Doctor[]) || generateSeedDoctors(departments);
    const diagnosticTests = (dsMap.get('hospital_diagnostics') as DiagnosticTest[]) || generateSeedDiagnosticTests();
    const insuranceProviders = (dsMap.get('hospital_insurance') as InsuranceProvider[]) || generateSeedInsuranceProviders();
    const storedIntegrations = (dsMap.get('integrations') as IntegrationConfig[]) || [];
    const defaultIntegrations = generateDefaultIntegrations();
    const integrations = defaultIntegrations.map((def) => {
      const existing = storedIntegrations.find((i) => i.id === def.id);
      return existing ? { ...def, ...existing, category: existing.category || def.category, dataSource: existing.dataSource || (existing.configured ? 'live_configured' : 'demo_sandbox') } : def;
    });

    const callQueue = (dsMap.get('call_queue') as CallQueueItem[]) || [];
    const widgets = (dsMap.get('widgets') as WidgetConfig[]) || [];
    const nowFallback = new Date().toISOString();
    const organizations = (dsMap.get('organizations') as Organization[]) || [
      {
        id: 'org_default',
        name: settings.workspaceName,
        industry: 'ecommerce',
        plan: 'free_tier',
        monthlyMinuteLimit: 300,
        billingActive: false,
        createdAt: nowFallback,
      },
    ];
    const teamMembers = (dsMap.get('team_members') as TeamMember[]) || [];
    const apiKeys = (dsMap.get('api_keys') as ApiKeyMeta[]) || [];

    const agents = agentsSnap.docs.map((d) => d.data() as VoiceAgent);
    const calls = callsSnap.docs
      .map((d) => d.data() as CallRecord)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const appointments = appointmentsSnap.docs
      .map((d) => d.data() as Appointment)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const tickets = ticketsSnap.docs
      .map((d) => d.data() as SupportTicket)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const knowledgeDocs = kbSnap.docs
      .map((d) => d.data() as KnowledgeDoc)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      agents,
      products,
      customers,
      orders,
      departments,
      doctors,
      diagnosticTests,
      insuranceProviders,
      appointments,
      tickets,
      knowledgeDocs,
      calls,
      integrations,
      callQueue,
      widgets,
      organizations,
      teamMembers,
      apiKeys,
      settings,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
  }
}

export async function saveAgentDoc(uid: string, agent: VoiceAgent, isNew: boolean): Promise<void> {
  const path = `users/${uid}/agents/${agent.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'agents', agent.id), stripUndefined(agent));
    } else {
      const { id: _id, ownerId: _o, createdAt: _c, ...mutable } = stripUndefined(agent);
      await updateDoc(doc(db, 'users', uid, 'agents', agent.id), mutable);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteAgentDoc(uid: string, agentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'agents', agentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/agents/${agentId}`);
  }
}

export async function saveCallDoc(uid: string, call: CallRecord): Promise<void> {
  try {
    const safeCall: CallRecord = {
      ...call,
      transcript: call.transcript.slice(0, 250),
      toolCalls: call.toolCalls.slice(0, 80),
      summary: call.summary.slice(0, 2800),
    };
    await setDoc(doc(db, 'users', uid, 'calls', safeCall.id), stripUndefined(safeCall));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/calls/${call.id}`);
  }
}

export async function saveOrdersShards(uid: string, orders: Order[]): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'datasets', 'ecommerce_orders_a'), {
      items: stripUndefined(orders.slice(0, 50)),
      updatedAt: now,
    });
    batch.update(doc(db, 'users', uid, 'datasets', 'ecommerce_orders_b'), {
      items: stripUndefined(orders.slice(50, 100)),
      updatedAt: now,
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/datasets/ecommerce_orders_a`);
  }
}

function buildSlotLockId(doctorId: string, date: string, timeSlot: string): string {
  const raw = `${doctorId}_${date}_${timeSlot}`.replace(/[^a-zA-Z0-9_\-]/g, '-');
  return raw.slice(0, 120);
}

function sanitizeIdemId(key: string): string {
  return key.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
}

/**
 * Atomic transactional appointment booking/update using deterministic `slot_locks/{lockId}` docs.
 * Prevents double-booking the same doctor/date/timeSlot across concurrent browser tabs and server instances.
 */
export async function saveAppointmentDoc(uid: string, appt: Appointment, isNew: boolean): Promise<void> {
  const apptRef = doc(db, 'users', uid, 'appointments', appt.id);
  const targetLockRef = doc(db, 'users', uid, 'slot_locks', buildSlotLockId(appt.doctorId, appt.date, appt.timeSlot));

  try {
    await runTransaction(db, async (tx) => {
      const now = appt.updatedAt || new Date().toISOString();

      if (isNew) {
        if (appt.status !== 'cancelled') {
          const lockSnap = await tx.get(targetLockRef);
          if (lockSnap.exists()) {
            const ld = lockSnap.data();
            if (ld.active !== false && ld.appointmentId && ld.appointmentId !== appt.id) {
              throw new Error(`SLOT_ALREADY_BOOKED: ${appt.doctorName} on ${appt.date} at ${appt.timeSlot} is already reserved.`);
            }
          }
          tx.set(targetLockRef, {
            ownerId: uid,
            appointmentId: appt.id,
            active: true,
            updatedAt: now,
          });
        }
        tx.set(apptRef, stripUndefined(appt));
      } else {
        const existingSnap = await tx.get(apptRef);
        const existing = existingSnap.exists() ? (existingSnap.data() as Appointment) : null;

        if (appt.status === 'cancelled') {
          const lockToRelease = existing
            ? doc(db, 'users', uid, 'slot_locks', buildSlotLockId(existing.doctorId, existing.date, existing.timeSlot))
            : targetLockRef;
          const lockSnap = await tx.get(lockToRelease);
          if (lockSnap.exists() && lockSnap.data().appointmentId === appt.id) {
            tx.delete(lockToRelease);
          }
        } else {
          const slotChanged = existing && (existing.date !== appt.date || existing.timeSlot !== appt.timeSlot || existing.doctorId !== appt.doctorId);
          if (slotChanged) {
            const newLockSnap = await tx.get(targetLockRef);
            if (newLockSnap.exists() && newLockSnap.data().active !== false && newLockSnap.data().appointmentId !== appt.id) {
              throw new Error(`SLOT_ALREADY_BOOKED: ${appt.doctorName} on ${appt.date} at ${appt.timeSlot} is already reserved.`);
            }
            const oldLockRef = doc(db, 'users', uid, 'slot_locks', buildSlotLockId(existing.doctorId, existing.date, existing.timeSlot));
            const oldLockSnap = await tx.get(oldLockRef);
            if (oldLockSnap.exists() && oldLockSnap.data().appointmentId === appt.id) {
              tx.delete(oldLockRef);
            }
            tx.set(targetLockRef, {
              ownerId: uid,
              appointmentId: appt.id,
              active: true,
              updatedAt: now,
            });
          }
        }

        tx.update(apptRef, {
          date: appt.date,
          timeSlot: appt.timeSlot,
          status: appt.status,
          reason: appt.reason,
          updatedAt: now,
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('SLOT_ALREADY_BOOKED:')) {
      throw err;
    }
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `users/${uid}/appointments/${appt.id}`);
  }
}

/**
 * Idempotent transactional order mutation guarded by `users/{uid}/idempotency/{keyId}`.
 * Guarantees retries or concurrent tabs never double-apply the same order cancellation/return.
 */
export async function applyOrderMutationTransactional(
  uid: string,
  updatedOrder: Order,
  idempotencyKey?: string
): Promise<{ applied: boolean; deduplicated: boolean }> {
  const safeKey = sanitizeIdemId(
    idempotencyKey || `ord_${updatedOrder.id}_${updatedOrder.status}_${updatedOrder.updatedAt}`
  );
  const idemRef = doc(db, 'users', uid, 'idempotency', safeKey);
  const shardARef = doc(db, 'users', uid, 'datasets', 'ecommerce_orders_a');
  const shardBRef = doc(db, 'users', uid, 'datasets', 'ecommerce_orders_b');
  const now = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists()) {
        return { applied: false, deduplicated: true };
      }
      const [snapA, snapB] = await Promise.all([tx.get(shardARef), tx.get(shardBRef)]);
      const itemsA = (snapA.exists() ? (snapA.data().items as Order[]) : []) || [];
      const itemsB = (snapB.exists() ? (snapB.data().items as Order[]) : []) || [];

      const idxA = itemsA.findIndex((o) => o.id === updatedOrder.id);
      const idxB = itemsB.findIndex((o) => o.id === updatedOrder.id);

      if (idxA >= 0) {
        const nextA = [...itemsA];
        nextA[idxA] = stripUndefined(updatedOrder);
        tx.update(shardARef, { items: nextA, updatedAt: now });
      } else if (idxB >= 0) {
        const nextB = [...itemsB];
        nextB[idxB] = stripUndefined(updatedOrder);
        tx.update(shardBRef, { items: nextB, updatedAt: now });
      }

      tx.set(idemRef, {
        ownerId: uid,
        targetId: updatedOrder.id,
        createdAt: now,
      });
      return { applied: idxA >= 0 || idxB >= 0, deduplicated: false };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/idempotency/${safeKey}`);
  }
}

export async function saveTicketDoc(uid: string, ticket: SupportTicket, isNew: boolean): Promise<void> {
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'tickets', ticket.id), stripUndefined(ticket));
    } else {
      await updateDoc(doc(db, 'users', uid, 'tickets', ticket.id), {
        status: ticket.status,
        priority: ticket.priority,
        description: ticket.description,
        subject: ticket.subject,
        updatedAt: ticket.updatedAt,
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `users/${uid}/tickets/${ticket.id}`);
  }
}

export async function saveKnowledgeDoc(uid: string, docItem: KnowledgeDoc): Promise<void> {
  try {
    await setDoc(doc(db, 'users', uid, 'knowledge', docItem.id), stripUndefined(docItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/knowledge/${docItem.id}`);
  }
}

export async function deleteKnowledgeDoc(uid: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'knowledge', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/knowledge/${docId}`);
  }
}

export async function saveIntegrationsShard(uid: string, integrations: IntegrationConfig[]): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', uid, 'datasets', 'integrations'), {
      items: stripUndefined(integrations),
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/datasets/integrations`);
  }
}

export async function saveWorkspaceSettings(
  uid: string,
  settings: TenantWorkspaceState['settings']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(settings),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveDatasetShard<T>(uid: string, shardId: string, kind: string, items: T[]): Promise<void> {
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'users', uid, 'datasets', shardId), {
      ownerId: uid,
      kind,
      items: stripUndefined(items.slice(0, 120)),
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/datasets/${shardId}`);
  }
}

export async function purgeWorkspaceRecords(uid: string): Promise<{ deletedCount: number }> {
  let deletedCount = 0;
  try {
    const targets = ['calls', 'appointments', 'tickets', 'knowledge'] as const;
    for (const colName of targets) {
      const snap = await getDocs(query(collection(db, 'users', uid, colName), limit(100)));
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
        deletedCount += 1;
      }
      if (!snap.empty) await batch.commit();
    }
    return { deletedCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
