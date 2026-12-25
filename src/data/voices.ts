import type { VoiceOption } from '../types/domain';

export const PRESET_VOICES: VoiceOption[] = [
  {
    id: 'Aoede',
    name: 'Aoede',
    gender: 'female',
    tone: 'Warm, empathetic, reassuring',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Hospital & Patient Care',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    gender: 'female',
    tone: 'Bright, crisp, helpful',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'E-commerce Support',
  },
  {
    id: 'Kore',
    name: 'Kore',
    gender: 'female',
    tone: 'Calm, poised, articulate',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Enterprise & Billing',
  },
  {
    id: 'Leda',
    name: 'Leda',
    gender: 'female',
    tone: 'Gentle, patient, friendly',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Onboarding & Returns',
  },
  {
    id: 'Puck',
    name: 'Puck',
    gender: 'male',
    tone: 'Energetic, approachable, natural',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Retail & Product Guidance',
  },
  {
    id: 'Charon',
    name: 'Charon',
    gender: 'male',
    tone: 'Steady, authoritative, composed',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Hospital Helpdesk',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    gender: 'male',
    tone: 'Confident, clear, direct',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Order Resolution & Escalations',
  },
  {
    id: 'Orus',
    name: 'Orus',
    gender: 'male',
    tone: 'Smooth, conversational, polite',
    languages: 'English, Hindi, Telugu',
    recommendedFor: 'Concierge & Appointments',
  },
];

export const LANGUAGE_LABELS: Record<string, string> = {
  auto: 'Auto-detect (English / Hindi / Telugu)',
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  te: 'Telugu (తెలుగు)',
};
