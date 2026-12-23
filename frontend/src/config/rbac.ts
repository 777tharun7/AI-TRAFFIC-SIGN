/**
 * Centralized Role-Based Access Control (RBAC) & Portal Navigation Config.
 * Single Source of Truth for role landing routes, permissions, and isolated portal menus.
 */

import { UserRole } from '../types/auth';

export const ROLE_ROUTES: Record<UserRole, string> = {
  citizen: '/citizen',
  operator: '/operator',
  officer: '/inspector',
  admin: '/admin',
};

export interface PortalNavItem {
  id: string;
  label: string;
  to: string;
  iconName:
    | 'home'
    | 'navigation'
    | 'car'
    | 'file'
    | 'shield'
    | 'activity'
    | 'camera'
    | 'users'
    | 'settings'
    | 'barChart'
    | 'search';
}

export interface RolePortalTheme {
  portalTitle: string;
  roleBadgeLabel: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  pillClass: string;
}

export const ROLE_PORTAL_THEME: Record<UserRole, RolePortalTheme> = {
  citizen: {
    portalTitle: 'Citizen Portal',
    roleBadgeLabel: 'Citizen Driver',
    accentBg: 'bg-emerald-600',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-200',
    pillClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  operator: {
    portalTitle: 'Traffic Operator Portal',
    roleBadgeLabel: 'Traffic Operations',
    accentBg: 'bg-blue-600',
    accentText: 'text-blue-700',
    accentBorder: 'border-blue-200',
    pillClass: 'bg-blue-50 text-blue-700 border border-blue-200',
  },
  officer: {
    portalTitle: 'Traffic Inspector Portal',
    roleBadgeLabel: 'Traffic Enforcement',
    accentBg: 'bg-amber-600',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-200',
    pillClass: 'bg-amber-50 text-amber-700 border border-amber-200',
  },
  admin: {
    portalTitle: 'Administration Portal',
    roleBadgeLabel: 'System Administrator',
    accentBg: 'bg-indigo-600',
    accentText: 'text-indigo-700',
    accentBorder: 'border-indigo-200',
    pillClass: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  },
};

export const PORTAL_NAV_ITEMS: Record<UserRole, PortalNavItem[]> = {
  citizen: [
    { id: 'home', label: 'Home', to: '/citizen', iconName: 'home' },
    { id: 'driving', label: '3D Driving Game', to: '/citizen/driving-simulation', iconName: 'car' },
    { id: 'corridor', label: '2-Way Vehicle Preview', to: '/citizen/corridor', iconName: 'navigation' },
    { id: 'records', label: 'My Driving History', to: '/citizen/records', iconName: 'activity' },
    { id: 'challans', label: 'Simulated e-Challans', to: '/citizen/challans', iconName: 'file' },
    { id: 'profile', label: 'Profile & Security', to: '/citizen/profile', iconName: 'shield' },
  ],
  operator: [
    { id: 'home', label: 'Traffic Operations Dashboard', to: '/operator', iconName: 'home' },
    { id: 'studio', label: 'Cyber Towers 4-Way Studio', to: '/operator/studio', iconName: 'navigation' },
    { id: 'junction', label: 'Live Junction Monitoring', to: '/operator/junction', iconName: 'activity' },
    { id: 'analytics', label: 'Traffic Flow Analytics', to: '/operator/analytics', iconName: 'barChart' },
    { id: 'profile', label: 'Operator Profile', to: '/operator/profile', iconName: 'shield' },
  ],
  officer: [
    { id: 'home', label: 'Inspector Dashboard', to: '/inspector', iconName: 'home' },
    { id: 'violations', label: 'Traffic Violations', to: '/inspector/violations', iconName: 'activity' },
    { id: 'camera', label: 'Camera & OCR', to: '/inspector/camera', iconName: 'camera' },
    { id: 'vehicles', label: 'Vehicle Identification', to: '/inspector/vehicles', iconName: 'search' },
    { id: 'challans', label: 'e-Challan Management', to: '/inspector/challans', iconName: 'file' },
    { id: 'profile', label: 'Inspector Profile', to: '/inspector/profile', iconName: 'shield' },
  ],
  admin: [
    { id: 'home', label: 'Administration Dashboard', to: '/admin', iconName: 'home' },
    { id: 'users', label: 'User & Role Management', to: '/admin/users', iconName: 'users' },
    { id: 'system', label: 'Junction & System Config', to: '/admin/system', iconName: 'settings' },
    { id: 'audit', label: 'Audit & Security Sessions', to: '/admin/audit', iconName: 'activity' },
    { id: 'profile', label: 'Administration Profile', to: '/admin/profile', iconName: 'shield' },
  ],
};

export function getRoleLandingRoute(role: UserRole | undefined): string {
  if (!role) return '/login';
  return ROLE_ROUTES[role] || '/citizen';
}
