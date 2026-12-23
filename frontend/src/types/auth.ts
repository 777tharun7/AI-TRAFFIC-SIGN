/**
 * Canonical Authentication, Role & Profile TypeScript Models for RoadSense AI.
 */

export type UserRole = 'operator' | 'officer' | 'citizen' | 'admin';

export interface User {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  organization: string;
  badge_or_vehicle: string;
  phone: string;
  preferred_junction: 'hyd-cyber-towers' | 'hyd-jubilee-checkpost' | string;
  avatar_initials: string;
  created_at: string;
  last_login_at: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  role?: UserRole;
  organization?: string;
  badge_or_vehicle?: string;
  phone?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export type RefreshResponse = AuthResponse;

export interface ProfileUpdateRequest {
  full_name?: string;
  organization?: string;
  badge_or_vehicle?: string;
  phone?: string;
  preferred_junction?: string;
}

export interface SessionActivityItem {
  jti: string;
  created_at: string;
  expires_at: string;
  revoked: boolean;
  user_agent: string;
}

export interface ProfileActivity {
  active_session_count: number;
  last_login_at: string | null;
  sessions: SessionActivityItem[];
}

export interface PersonaMetadata {
  role: UserRole;
  displayName: string;
  shortLabel: string;
  description: string;
  defaultLandingRoute: string;
  badgeClassName: string;
  kpiFocus: string;
  capabilities: string[];
  devDemo?: {
    email: string;
    passwordHint: string;
    sampleName: string;
  };
}

export const PERSONAS: PersonaMetadata[] = [
  {
    role: 'operator',
    displayName: 'Traffic Operations',
    shortLabel: 'Operator',
    description: 'Manage 4-way adaptive signal phasing, PCU queue balancing, and 108 Ambulance EVP corridors.',
    defaultLandingRoute: '/profile',
    badgeClassName: 'bg-blue-50 text-blue-700 border border-blue-200',
    kpiFocus: 'Corridor Signal Efficiency',
    capabilities: ['4-Way Adaptive Signal Control', '108 Ambulance EVP Preemption', 'V-RIU Beacon Telemetry'],
    devDemo: {
      email: 'operator@roadsense-ai.local',
      passwordHint: 'Operator@2026!',
      sampleName: 'Dr. P. Venkatesh',
    },
  },
  {
    role: 'officer',
    displayName: 'Traffic Enforcement',
    shortLabel: 'Officer',
    description: 'Audit ANPR violations, verify Telangana MV Act e-Challans, and review Camera OCR evidence.',
    defaultLandingRoute: '/profile',
    badgeClassName: 'bg-amber-50 text-amber-700 border border-amber-200',
    kpiFocus: 'e-Challan Adjudication',
    capabilities: ['ANPR & Speed-Trap Evidence', 'Telangana MV Act Audit', 'Camera OCR Verification'],
    devDemo: {
      email: 'officer@roadsense-ai.local',
      passwordHint: 'Officer@2026!',
      sampleName: 'Insp. K. Sridhar, TPS',
    },
  },
  {
    role: 'citizen',
    displayName: 'Citizen Driver',
    shortLabel: 'Citizen',
    description: 'Access Green-Wave speed advisories, stopping distance alerts, and personal e-Challan records.',
    defaultLandingRoute: '/profile',
    badgeClassName: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    kpiFocus: 'Safe Driving & Advisories',
    capabilities: ['Cockpit Speed Advisory', 'e-Challan Status & Disputes', '3D Corridor Preview'],
    devDemo: {
      email: 'citizen@roadsense-ai.local',
      passwordHint: 'Citizen@2026!',
      sampleName: 'Devanboina Tharun',
    },
  },
  {
    role: 'admin',
    displayName: 'System Administrator',
    shortLabel: 'Admin',
    description: 'Oversee platform security, AI model calibration, multi-junction presets, and active sessions.',
    defaultLandingRoute: '/profile',
    badgeClassName: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
    kpiFocus: 'Platform & Security Health',
    capabilities: ['Multi-Junction Config', 'Session & Security Audit', 'AI Vision Model Center'],
    devDemo: {
      email: 'admin@roadsense-ai.local',
      passwordHint: 'Admin@2026!',
      sampleName: 'System Administrator',
    },
  },
];

export function getPersonaMeta(role: UserRole | string | undefined): PersonaMetadata {
  return PERSONAS.find((p) => p.role === role) || PERSONAS[2];
}
