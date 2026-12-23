import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getPersonaMeta, ProfileActivity } from '../types/auth';
import { ROLE_PORTAL_THEME } from '../config/rbac';

export const SharedProfilePanel: React.FC = () => {
  const { user, updateProfile, getActivity, changePassword } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [badgeOrVehicle, setBadgeOrVehicle] = useState(user?.badge_or_vehicle || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredJunction, setPreferredJunction] = useState(user?.preferred_junction || 'hyd-cyber-towers');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [activity, setActivity] = useState<ProfileActivity | null>(null);
  const [actLoading, setActLoading] = useState(true);
  const [actErr, setActErr] = useState<string | null>(null);

  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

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
      setActLoading(true);
      setActErr(null);
      try {
        const res = await getActivity();
        if (active) setActivity(res);
      } catch (err) {
        if (active) setActErr(err instanceof Error ? err.message : 'Unable to load activity');
      } finally {
        if (active) setActLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [getActivity]);

  if (!user) return null;

  const persona = getPersonaMeta(user.role);
  const theme = ROLE_PORTAL_THEME[user.role];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    setProfileErr(null);
    if (fullName.trim().length < 2) {
      setProfileErr('Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        organization: organization.trim(),
        badge_or_vehicle: badgeOrVehicle.trim(),
        phone: phone.trim(),
        preferred_junction: preferredJunction,
      });
      setToast('Profile saved to database.');
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Profile update failed');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwSuccess(null);
    if (newPassword.length < 8) {
      setPwErr('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPw) {
      setPwErr('New passwords do not match.');
      return;
    }
    setPwSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPwSuccess('Password updated and other sessions revoked.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPw('');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Password update failed');
    } finally {
      setPwSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Editable Profile Form */}
      <div className="xl:col-span-7 rs-light-card p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <div>
            <h2 className="text-[20px] font-semibold text-[#0F172A]">Account Profile</h2>
            <p className="text-sm text-[#475569]">Manage your personal details and preferred Hyderabad junction.</p>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${theme.pillClass}`}>
            {persona.displayName}
          </span>
        </div>

        {toast && (
          <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        {profileErr && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{profileErr}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="sp-name" className="text-sm font-medium text-[#0F172A] block">Full name</label>
            <input
              id="sp-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sp-org" className="text-sm font-medium text-[#0F172A] block">Organization</label>
            <input
              id="sp-org"
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sp-badge" className="text-sm font-medium text-[#0F172A] block">Badge or vehicle plate</label>
            <input
              id="sp-badge"
              type="text"
              value={badgeOrVehicle}
              onChange={(e) => setBadgeOrVehicle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] font-mono rs-light-focus"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sp-phone" className="text-sm font-medium text-[#0F172A] block">Phone</label>
            <input
              id="sp-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] font-mono rs-light-focus"
            />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="sp-junction" className="text-sm font-medium text-[#0F172A] block">Preferred junction</label>
            <select
              id="sp-junction"
              value={preferredJunction}
              onChange={(e) => setPreferredJunction(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] bg-white rs-light-focus"
            >
              <option value="hyd-cyber-towers">Cyber Towers X Road (HITEC City)</option>
              <option value="hyd-jubilee-checkpost">Jubilee Hills Check Post (Work Zone)</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end pt-1">
            <button type="submit" disabled={saving} className="rs-btn-primary px-6 py-2.5 text-sm cursor-pointer disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Security & Activity */}
      <div className="xl:col-span-5 space-y-6">
        <div className="rs-light-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <h3 className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2563EB]" />
              Recent Session Activity
            </h3>
            {activity && (
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                {activity.active_session_count} active
              </span>
            )}
          </div>
          {actLoading ? (
            <p className="text-xs text-[#475569]">Loading session log...</p>
          ) : actErr ? (
            <p className="text-xs text-red-700">{actErr}</p>
          ) : !activity || activity.sessions.length === 0 ? (
            <p className="text-xs text-[#475569]">No sessions recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {activity.sessions.slice(0, 5).map((s) => (
                <div key={s.jti} className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#0F172A]">Session {s.jti}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${s.revoked ? 'bg-slate-100 text-slate-700' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                      {s.revoked ? 'Rotated / Revoked' : 'Active'}
                    </span>
                  </div>
                  <p className="text-[#475569] truncate">{s.user_agent}</p>
                  <p className="text-[#475569] font-mono text-[11px]">{new Date(s.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>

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
            <span className="text-xs font-semibold text-[#2563EB]">{pwOpen ? 'Close' : 'Update'}</span>
          </button>
          {pwOpen && (
            <form onSubmit={handlePasswordSubmit} className="space-y-3 pt-2 border-t border-[#E2E8F0]">
              {pwSuccess && <div role="status" className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{pwSuccess}</div>}
              {pwErr && <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{pwErr}</div>}
              <input type="password" required placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full min-h-[44px] px-3 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus" />
              <input type="password" required placeholder="New password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full min-h-[44px] px-3 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus" />
              <input type="password" required placeholder="Confirm new password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className="w-full min-h-[44px] px-3 py-2 border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] rs-light-focus" />
              <button type="submit" disabled={pwSubmitting} className="w-full rs-btn-primary py-2.5 text-sm cursor-pointer disabled:opacity-60">
                {pwSubmitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
