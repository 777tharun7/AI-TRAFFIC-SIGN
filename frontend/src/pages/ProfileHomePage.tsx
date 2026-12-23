import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Home,
  Navigation,
  Camera,
  FileText,
  Shield,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Lock,
  Sparkles,
  BarChart3,
  ArrowRight,
  Monitor,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getPersonaMeta, ProfileActivity } from '../types/auth';
import { RoadSenseLogo } from '../components/RoadSenseLogo';

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const JUNCTION_LABELS: Record<string, string> = {
  'hyd-cyber-towers': 'Cyber Towers X Road',
  'hyd-jubilee-checkpost': 'Jubilee Hills Check Post',
};

export const ProfileHomePage: React.FC = () => {
  const { user, logout, updateProfile, getActivity, changePassword } = useAuth();
  const navigate = useNavigate();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Editable Profile Form State
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [badgeOrVehicle, setBadgeOrVehicle] = useState(user?.badge_or_vehicle || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredJunction, setPreferredJunction] = useState(user?.preferred_junction || 'hyd-cyber-towers');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileToast, setProfileToast] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Activity State
  const [activity, setActivity] = useState<ProfileActivity | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);

  // Change Password Collapsible State
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setOrganization(user.organization || '');
      setBadgeOrVehicle(user.badge_or_vehicle || '');
      setPhone(user.phone || '');
      setPreferredJunction(user.preferred_junction || 'hyd-cyber-towers');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    (async () => {
      setActivityLoading(true);
      setActivityError(null);
      try {
        const data = await getActivity();
        if (active) setActivity(data);
      } catch (err) {
        if (active) setActivityError(err instanceof Error ? err.message : 'Unable to load activity');
      } finally {
        if (active) setActivityLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [getActivity]);

  if (!user) return null;

  const persona = getPersonaMeta(user.role);
  const firstName = user.full_name.split(' ')[0] || user.full_name;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileToast(null);
    setProfileError(null);

    if (fullName.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        organization: organization.trim(),
        badge_or_vehicle: badgeOrVehicle.trim(),
        phone: phone.trim(),
        preferred_junction: preferredJunction,
      });
      setProfileToast('Profile saved to database.');
      setTimeout(() => setProfileToast(null), 4000);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPwSuccess('Password updated and other sessions revoked.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setPwSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const navLinks = [
    { label: 'Home', icon: Home, to: '/profile', active: true },
    { label: 'Cyber Towers 4-Way', icon: Navigation, to: '/live_experience', active: false },
    { label: 'Camera & OCR', icon: Camera, to: '/camera_tracker', active: false },
    { label: 'e-Challan Records', icon: FileText, to: '/evidence_workflow', active: false },
    {
      label: 'Profile & Security',
      icon: Shield,
      to: '#profile-security',
      active: false,
      onClick: () => {
        document.getElementById('profile-security')?.scrollIntoView({ behavior: 'smooth' });
        setMobileNavOpen(false);
      },
    },
  ];

  const RailContent = () => (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="px-2 pt-1">
          <Link to="/" className="inline-flex items-center rs-light-focus rounded-xl">
            <RoadSenseLogo size="md" />
          </Link>
        </div>

        <nav aria-label="Profile navigation" className="space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            if (item.onClick) {
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-[#475569] hover:bg-[#EFF6FF] hover:text-[#0F172A] transition-colors cursor-pointer rs-light-focus"
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            }
            return (
              <Link
                key={item.label}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                className={`min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors rs-light-focus ${
                  item.active
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-[#475569] text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer rs-light-focus"
      >
        <LogOut className="w-4 h-4 shrink-0" />
        <span>Sign Out</span>
      </button>
    </div>
  );

  return (
    <div className="rs-light-page min-h-screen min-h-dvh flex flex-col lg:flex-row overflow-x-hidden">
      {/* Mobile Header */}
      <header className="lg:hidden bg-white border-b border-[#E2E8F0] px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <Link to="/" className="inline-flex items-center">
          <RoadSenseLogo size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          aria-label="Toggle navigation drawer"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E2E8F0] text-[#0F172A] cursor-pointer"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-72 bg-white border-r border-[#E2E8F0] h-full shadow-2xl">
            <RailContent />
          </div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Zone A — Desktop Left Navigation Rail */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-[#E2E8F0]">
        <div className="sticky top-0 h-screen">
          <RailContent />
        </div>
      </aside>

      {/* Main Content + Right Sidebar */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-6 p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto w-full">
        {/* Zone B — Main Dashboard (8 cols) */}
        <main className="xl:col-span-8 space-y-6">
          {/* Welcome Header */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${persona.badgeClassName}`}>
                  {persona.displayName}
                </span>
                <span className="text-xs text-[#475569] font-mono">
                  {persona.kpiFocus}
                </span>
              </div>
              <h1 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#0F172A]">
                {getTimeGreeting()}, {firstName}
              </h1>
              <p className="text-sm text-[#475569]">
                {persona.description}
              </p>
            </div>

            <Link
              to="/live_experience"
              className="rs-btn-primary px-4 py-2.5 text-sm inline-flex items-center justify-center gap-2 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>Launch 3D Studio</span>
            </Link>
          </div>

          {/* 4 KPI Cards (Real Profile/Session Data Only) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rs-light-card p-4 space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Preferred Junction
              </span>
              <div className="text-sm font-bold text-[#0F172A]">
                {JUNCTION_LABELS[user.preferred_junction] || 'Not configured'}
              </div>
            </div>

            <div className="rs-light-card p-4 space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Active Sessions
              </span>
              <div className="text-xl font-bold text-[#2563EB] font-mono tabular-nums">
                {activityLoading ? '…' : activity ? activity.active_session_count : 'Unavailable'}
              </div>
            </div>

            <div className="rs-light-card p-4 space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Saved Preset
              </span>
              <div className="text-sm font-bold text-[#0F172A] font-mono">
                {user.preferred_junction ? user.preferred_junction : 'Not configured'}
              </div>
            </div>

            <div className="rs-light-card p-4 space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Badge / Vehicle
              </span>
              <div className="text-sm font-bold text-[#0F172A] font-mono">
                {user.badge_or_vehicle || 'Not configured'}
              </div>
            </div>
          </div>

          {/* Quick Launch Cards */}
          <section className="space-y-3">
            <h2 className="text-[20px] font-semibold text-[#0F172A]">Quick Launch</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  title: 'Open Cyber Towers 4-Way',
                  desc: '3D WebGL adaptive signal digital twin & 108 Ambulance EVP.',
                  to: '/live_experience',
                  icon: Navigation,
                },
                {
                  title: 'Camera & OCR Studio',
                  desc: '43-class ONNX vision, speed-limit OCR, and evidence PNG export.',
                  to: '/camera_tracker',
                  icon: Camera,
                },
                {
                  title: 'e-Challan Records',
                  desc: 'Review Telangana MV Act violations and automated evidence.',
                  to: '/evidence_workflow',
                  icon: FileText,
                },
                {
                  title: 'Traffic Analytics',
                  desc: 'Explore Hyderabad corridor telemetry and road intelligence.',
                  to: '/road_intelligence',
                  icon: BarChart3,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.to}
                    to={card.to}
                    className="rs-light-card p-5 hover:border-[#2563EB] hover:shadow-sm transition-all flex items-start justify-between gap-3 rs-light-focus"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                          <Icon className="w-4 h-4" />
                        </div>
                        <h3 className="text-[15px] font-semibold text-[#0F172A]">{card.title}</h3>
                      </div>
                      <p className="text-sm text-[#475569]">{card.desc}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#475569] shrink-0 mt-1" />
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Editable Profile Details */}
          <section id="profile-security" className="rs-light-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-[20px] font-semibold text-[#0F172A]">Editable Profile Details</h2>
                <p className="text-sm text-[#475569]">Changes persist directly to the backend database.</p>
              </div>
            </div>

            {profileToast && (
              <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{profileToast}</span>
              </div>
            )}
            {profileError && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="prof-name" className="text-sm font-medium text-[#0F172A] block">
                  Full name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prof-org" className="text-sm font-medium text-[#0F172A] block">
                  Organization
                </label>
                <input
                  id="prof-org"
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prof-badge" className="text-sm font-medium text-[#0F172A] block">
                  Badge or vehicle plate
                </label>
                <input
                  id="prof-badge"
                  type="text"
                  value={badgeOrVehicle}
                  onChange={(e) => setBadgeOrVehicle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] font-mono rs-light-focus"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prof-phone" className="text-sm font-medium text-[#0F172A] block">
                  Phone
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] font-mono rs-light-focus"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="prof-junction" className="text-sm font-medium text-[#0F172A] block">
                  Preferred junction
                </label>
                <select
                  id="prof-junction"
                  value={preferredJunction}
                  onChange={(e) => setPreferredJunction(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] bg-white rs-light-focus"
                >
                  <option value="hyd-cyber-towers">Cyber Towers X Road (HITEC City)</option>
                  <option value="hyd-jubilee-checkpost">Jubilee Hills Check Post (Work Zone)</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rs-btn-primary px-6 py-2.5 text-sm cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            </form>
          </section>
        </main>

        {/* Zone C — Profile & Security Sidebar (4 cols) */}
        <aside className="xl:col-span-4 space-y-6">
          {/* Identity Card */}
          <div className="rs-light-card p-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white font-bold text-lg flex items-center justify-center shrink-0">
                {user.avatar_initials}
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-[#0F172A] truncate">
                  {user.full_name}
                </h3>
                <p className="text-xs text-[#475569] truncate">{user.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0] text-xs">
              <span className={`font-semibold px-2.5 py-0.5 rounded-full ${persona.badgeClassName}`}>
                Verified {persona.shortLabel}
              </span>
              <span className="text-[#475569] font-mono">
                Joined {new Date(user.created_at).toLocaleDateString()}
              </span>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="rs-light-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#2563EB]" />
                Recent Activity
              </h3>
              {activity && (
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  {activity.active_session_count} active
                </span>
              )}
            </div>

            {activityLoading ? (
              <p className="text-xs text-[#475569]">Loading session audit log...</p>
            ) : activityError ? (
              <p className="text-xs text-red-700">{activityError}</p>
            ) : !activity || activity.sessions.length === 0 ? (
              <p className="text-xs text-[#475569]">No recent session records found.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {activity.sessions.slice(0, 5).map((s) => (
                  <div
                    key={s.jti}
                    className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#0F172A]">
                        Session {s.jti}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          s.revoked
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {s.revoked ? 'Rotated / Revoked' : 'Active'}
                      </span>
                    </div>
                    <p className="text-[#475569] truncate">{s.user_agent}</p>
                    <p className="text-[#475569] font-mono text-[11px]">
                      {new Date(s.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Collapsible Change Password */}
          <div className="rs-light-card p-5 space-y-3">
            <button
              type="button"
              onClick={() => setPwOpen(!pwOpen)}
              className="w-full min-h-[44px] flex items-center justify-between text-left cursor-pointer rs-light-focus rounded-lg"
            >
              <span className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#2563EB]" />
                Change Password
              </span>
              <span className="text-xs font-semibold text-[#2563EB]">
                {pwOpen ? 'Close' : 'Update'}
              </span>
            </button>

            {pwOpen && (
              <form onSubmit={handleChangePassword} className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                {pwSuccess && (
                  <div role="status" className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
                    {pwSuccess}
                  </div>
                )}
                {pwError && (
                  <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                    {pwError}
                  </div>
                )}
                <input
                  type="password"
                  required
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
                />
                <input
                  type="password"
                  required
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
                />
                <input
                  type="password"
                  required
                  placeholder="Confirm new password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
                />
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="w-full rs-btn-primary py-2.5 text-sm cursor-pointer disabled:opacity-60"
                >
                  {pwSubmitting ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}
          </div>

          {/* Studio Transition CTA */}
          <div className="rounded-2xl bg-[#0F172A] text-white p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-mono text-sky-300">
              <Monitor className="w-4 h-4" />
              <span>3D SIMULATION ENVIRONMENT</span>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              Enter the dark/twilight 3D Cyber Towers X Road simulator while keeping your authenticated session active.
            </p>
            <button
              type="button"
              onClick={() => navigate('/live_experience')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>Open 3D Dark / Twilight Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
