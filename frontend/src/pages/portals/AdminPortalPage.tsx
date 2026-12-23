import React, { useEffect, useState } from 'react';
import { Shield, Users } from 'lucide-react';
import { PortalShell } from '../../components/PortalShell';
import { SharedProfilePanel } from '../../components/SharedProfilePanel';
import { useAuth } from '../../context/AuthContext';
import { User, UserRole } from '../../types/auth';

interface AdminPortalPageProps {
  section?: 'home' | 'users' | 'system' | 'audit' | 'profile';
}

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({ section = 'home' }) => {
  const { user, accessToken } = useAuth();
  const [usersList, setUsersList] = useState<User[]>([]);
  const [audit, setAudit] = useState<{
    total_users: number;
    active_sessions: number;
    environment: string;
    jwt_issuer: string;
  } | null>(null);
  const [roleMsg, setRoleMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    fetch('/api/admin/users', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => Array.isArray(d) && setUsersList(d))
      .catch(() => {});

    fetch('/api/admin/audit', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setAudit(d))
      .catch(() => {});
  }, [accessToken]);

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    if (!accessToken) return;
    setRoleMsg(null);
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) {
      const updated: User = await res.json();
      setUsersList((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      setRoleMsg(`Updated ${updated.email} to role "${updated.role}".`);
    }
  };

  if (!user) return null;

  return (
    <PortalShell>
      <div className="space-y-6">
        {(section === 'home' || section === 'audit') && (
          <>
            <div className="rs-light-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  System Administrator
                </span>
                <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0F172A] tracking-tight">
                  Administration &amp; Governance Portal
                </h1>
                <p className="text-sm text-[#475569]">
                  RBAC user management, security session audit, and multi-junction configuration.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Registered Users</span>
                <div className="text-xl font-bold text-[#0F172A] font-mono tabular-nums">
                  {audit?.total_users ?? usersList.length}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Active Refresh Sessions</span>
                <div className="text-xl font-bold text-indigo-700 font-mono tabular-nums">
                  {audit?.active_sessions ?? '—'}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Environment</span>
                <div className="text-sm font-bold text-[#0F172A] font-mono uppercase">
                  {audit?.environment || 'development'}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">JWT Issuer</span>
                <div className="text-sm font-bold text-[#0F172A] font-mono">
                  {audit?.jwt_issuer || 'roadsense-ai'}
                </div>
              </div>
            </div>
          </>
        )}

        {(section === 'home' || section === 'users') && (
          <div className="rs-light-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-[20px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600" />
                User &amp; Role Management
              </h2>
            </div>
            {roleMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
                {roleMsg}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] text-xs uppercase text-[#475569]">
                  <tr>
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5">Change Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4 font-semibold text-[#0F172A]">{u.full_name}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#475569]">{u.email}</td>
                      <td className="py-3 pr-4">
                        <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                          className="min-h-[44px] px-2.5 py-1 border border-[#CBD5E1] rounded-lg text-xs font-medium bg-white"
                        >
                          <option value="citizen">citizen</option>
                          <option value="operator">operator</option>
                          <option value="officer">officer</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'system' && (
          <div className="rs-light-card p-6 space-y-3">
            <h1 className="text-2xl font-bold text-[#0F172A] flex items-center gap-2">
              <Shield className="w-5 h-5 text-indigo-600" />
              Junction &amp; Traffic System Configuration
            </h1>
            <p className="text-sm text-[#475569]">
              Active flagship junction: <span className="font-mono font-semibold text-[#0F172A]">hyd-cyber-towers</span> (17.44887, 78.38103).
              Secondary work-zone preset: <span className="font-mono font-semibold text-[#0F172A]">hyd-jubilee-checkpost</span>.
            </p>
          </div>
        )}

        {section === 'profile' && <SharedProfilePanel />}
      </div>
    </PortalShell>
  );
};
