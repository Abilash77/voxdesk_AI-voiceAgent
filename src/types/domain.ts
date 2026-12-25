export type DashboardPage =
  | 'overview'
  | 'onboarding'
  | 'agents'
  | 'create-agent'
  | 'playground'
  | 'live-calls'
  | 'call-history'
  | 'transcripts'
  | 'customers'
  | 'orders'
  | 'appointments'
  | 'tickets'
  | 'knowledge-base'
  | 'integrations'
  | 'telephony'
  | 'widgets'
  | 'team'
  | 'developer'
  | 'qa-security'
  | 'analytics'
  | 'settings';

export type AgentIndustry = 'ecommerce' | 'hospital' | 'custom';
export type AgentLanguage = 'auto' | 'en' | 'hi' | 'te';
export type VoiceGender = 'female' | 'male';

export interface VoiceOption {
  id: string;
  name: string;
  gender: VoiceGender;
  tone: string;
  languages: string;
  recommendedFor: string;
}

export interface AgentFAQ {
  id: string;
  question: string;
  answer: string;
}

export interface ConversationFlowStep {
  id: string;
  title: string;
  instruction: string;
  condition?: string;
}

export interface AgentVersionSnapshot {
  version: number;
  savedAt: string;
  status: 'draft' | 'published';
  note: string;
  systemPrompt: string;
  greetingMessage: string;
  closingMessage?: string;
  voiceName: string;
  language: AgentLanguage;
}

export interface VoiceAgent {
  id: string;
  ownerId: string;
  name: string;
  businessName: string;
  industry: AgentIndustry;
  voiceName: string;
  voiceGender: VoiceGender;
  language: AgentLanguage;
  personality: string;
  systemPrompt: string;
  greetingMessage: string;
  closingMessage?: string;
  businessInfo: string;
  workingHours: string;
  escalationRules: string;
  faqs: AgentFAQ[];
  knowledgeDocIds: string[];
  avatarUrl?: string;
  isDefault?: boolean;
  // Phase 2 commercial Agent Builder fields (all optional for full backward compatibility)
  status?: 'draft' | 'published';
  version?: number;
  versions?: AgentVersionSnapshot[];
  enabledTools?: string[];
  transferNumber?: string;
  transferRules?: string;
  flowSteps?: ConversationFlowStep[];
  businessApiUrl?: string;
  businessApiAuthType?: 'none' | 'bearer' | 'api_key';
  webhookUrl?: string;
  webhookEvents?: Array<'call.ended' | 'ticket.created' | 'appointment.booked' | 'order.updated'>;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  rating: number;
  warranty: string;
  brand: string;
  description: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  loyaltyTier: 'Standard' | 'Silver' | 'Gold' | 'Platinum';
  joinedDate: string;
  totalOrders: number;
  totalSpent: number;
}

export type OrderStatus =
  | 'processing'
  | 'confirmed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'replacement_requested'
  | 'refunded';

export type PaymentStatus = 'paid' | 'pending' | 'refund_initiated' | 'refunded' | 'failed';

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking' | 'COD' | 'Wallet';
  carrier: string;
  trackingCode: string;
  orderDate: string;
  deliveryEta: string;
  cancellationReason?: string;
  returnReason?: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  name: string;
  floor: string;
  timings: string;
  headDoctor: string;
  extension: string;
  description: string;
}

export interface Doctor {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  languages: string[];
  availableDays: string[];
  roomNumber: string;
  timeSlots: string[];
}

export interface DiagnosticTest {
  id: string;
  name: string;
  category: string;
  fee: number;
  preparation: string;
  reportTurnaround: string;
}

export interface InsuranceProvider {
  id: string;
  name: string;
  cashlessAvailable: boolean;
  deskHours: string;
  notes: string;
}

export interface Appointment {
  id: string;
  ownerId: string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  departmentName: string;
  date: string;
  timeSlot: string;
  consultationFee: number;
  reason: string;
  status: 'scheduled' | 'rescheduled' | 'cancelled' | 'completed';
  bookingType: 'consultation' | 'diagnostic';
  diagnosticTestName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  ownerId: string;
  source: 'ecommerce' | 'hospital' | 'custom';
  customerName: string;
  referenceId?: string;
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'escalated' | 'resolved';
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDoc {
  id: string;
  ownerId: string;
  title: string;
  sourceType: 'pdf' | 'txt' | 'csv' | 'url' | 'manual';
  sourceLabel: string;
  category: 'ecommerce' | 'hospital' | 'general';
  content: string;
  charCount: number;
  createdAt: string;
}

export interface TranscriptTurn {
  id: string;
  role: 'user' | 'agent' | 'system';
  text: string;
  timestamp: string;
  latencyMs?: number;
}

export interface ToolCallLog {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  durationMs: number;
  status: 'success' | 'confirmation_required' | 'blocked_duplicate' | 'error';
  timestamp: string;
}

export interface CallRecord {
  id: string;
  ownerId: string;
  agentId: string;
  agentName: string;
  industry: AgentIndustry;
  voiceName: string;
  language: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  avgLatencyMs: number;
  p95LatencyMs?: number;
  turnCount: number;
  toolCallCount: number;
  channel?: 'browser' | 'widget' | 'twilio' | 'exotel' | 'sip';
  estimatedCostUsd?: number;
  status: 'completed' | 'escalated' | 'dropped' | 'failed';
  resolutionStatus: 'resolved' | 'follow_up' | 'escalated' | 'unresolved';
  consentAccepted: boolean;
  summary: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  transcript: TranscriptTurn[];
  toolCalls: ToolCallLog[];
}

export type IntegrationId =
  | 'twilio'
  | 'exotel'
  | 'sip'
  | 'shopify'
  | 'woocommerce'
  | 'custom_rest'
  | 'hms'
  | 'crm'
  | 'google_calendar'
  | 'email'
  | 'sms';

export interface IntegrationConfig {
  id: IntegrationId;
  name: string;
  category?: 'telephony' | 'commerce' | 'healthcare' | 'productivity' | 'messaging';
  description: string;
  mode: 'browser_independent' | 'optional_telephony' | 'live_or_demo';
  dataSource?: 'demo_sandbox' | 'live_configured';
  enabled: boolean;
  configured: boolean;
  fields: Record<string, string>;
}

export interface CallQueueItem {
  id: string;
  direction: 'inbound' | 'outbound';
  type: 'callback' | 'appointment_reminder' | 'support_outbound' | 'inbound_routing';
  contactName: string;
  phoneNumber: string;
  agentId: string;
  scheduledAt: string;
  consentVerified: boolean;
  status: 'queued' | 'awaiting_credentials' | 'completed' | 'cancelled';
  notes: string;
}

export interface WidgetConfig {
  id: string;
  name: string;
  agentId: string;
  brandName: string;
  primaryColor: string;
  buttonLabel: string;
  welcomeText: string;
  allowedDomains: string[];
  rateLimitPerMin: number;
  enabled: boolean;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  industry: AgentIndustry;
  plan: 'free_tier' | 'starter' | 'growth' | 'enterprise';
  monthlyMinuteLimit: number;
  billingActive: boolean;
  createdAt: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'agent_manager' | 'viewer';
  status: 'active' | 'invited';
  orgId: string;
  addedAt: string;
}

export interface ApiKeyMeta {
  id: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string[];
  createdAt: string;
  expiresAt?: string;
  lastUsedAt?: string;
  revoked: boolean;
}

export interface TenantWorkspaceState {
  agents: VoiceAgent[];
  products: Product[];
  customers: Customer[];
  orders: Order[];
  departments: Department[];
  doctors: Doctor[];
  diagnosticTests: DiagnosticTest[];
  insuranceProviders: InsuranceProvider[];
  appointments: Appointment[];
  tickets: SupportTicket[];
  knowledgeDocs: KnowledgeDoc[];
  calls: CallRecord[];
  integrations: IntegrationConfig[];
  callQueue?: CallQueueItem[];
  widgets?: WidgetConfig[];
  organizations?: Organization[];
  teamMembers?: TeamMember[];
  apiKeys?: ApiKeyMeta[];
  settings: {
    workspaceName: string;
    activeOrgId?: string;
    defaultLanguage: AgentLanguage;
    recordingConsentRequired: boolean;
    strictPrivacyGuard: boolean;
    emergencyNumber: string;
    preferredModel: string;
    voiceEngine?: 'gemini_live' | 'local_engine';
    currency: 'INR' | 'USD';
    onboardingCompleted?: boolean;
  };
}

export interface LiveSessionInfo {
  sessionId: string;
  agentId: string;
  agentName: string;
  industry: AgentIndustry;
  channel?: 'browser' | 'widget';
  startedAt: string;
  status: 'connecting' | 'active' | 'reconnecting' | 'ended';
  turnCount: number;
  avgLatencyMs: number;
  language: string;
}
