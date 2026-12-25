import {
  generateSeedAgents, generateSeedAppointments, generateSeedCustomers, generateSeedDepartments,
  generateSeedDiagnosticTests, generateSeedDoctors, generateSeedInsuranceProviders,
  generateSeedKnowledgeDocs, generateSeedOrders, generateSeedProducts, generateSeedTickets,
} from './seedData';
import type { TenantWorkspaceState } from '../types/domain';

export function createPreviewWorkspace(): TenantWorkspaceState {
  const owner = 'preview';
  const products = generateSeedProducts();
  const customers = generateSeedCustomers();
  const departments = generateSeedDepartments();
  const doctors = generateSeedDoctors(departments);

  return {
    agents: generateSeedAgents(owner),
    products,
    customers,
    orders: generateSeedOrders(products, customers),
    departments,
    doctors,
    diagnosticTests: generateSeedDiagnosticTests(),
    insuranceProviders: generateSeedInsuranceProviders(),
    appointments: generateSeedAppointments(owner, doctors),
    tickets: generateSeedTickets(owner),
    knowledgeDocs: generateSeedKnowledgeDocs(owner),
    calls: [],
    integrations: [],
    settings: {
      workspaceName: 'VoxDesk Preview',
      defaultLanguage: 'auto',
      recordingConsentRequired: true,
      strictPrivacyGuard: true,
      emergencyNumber: '108 / 112 (India) · 911 (US)',
      preferredModel: 'gemini-4-live',
      voiceEngine: 'gemini_live',
      currency: 'INR',
    },
  };
}
