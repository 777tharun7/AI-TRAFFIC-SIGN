import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Clock, MapPin, Shield, Users } from 'lucide-react';
import { PortalShell } from '../../components/PortalShell';
import { SharedProfilePanel } from '../../components/SharedProfilePanel';
import {
  getStaticDemoUsersList,
  getStaticLoginHistory,
  isStaticGitHubPages,
  StaticLoginEvent,
  updateStaticDemoUserRole,
  useAuth,
} from '../../context/AuthContext';
import { User, UserRole } from '../../types/auth';

interface AdminPortalPageProps {
  section?: 'home' | 'users' | 'system' | 'audit' | 'profile';
}

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({ section = 'home' }) => {
  const { user, accessToken } = useAuth();
  const [usersList, setUsersList] = useState<User[]>([]);
  const [loginHistory, setLoginHistory] = useState<StaticLoginEvent[]>([]);
  const [audit, setAudit] = useState<{
    total_users: number;
    active_sessions: number;
    environment: string;
    jwt_issuer: string;
  } | null>(null);
  const [roleMsg, setRoleMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isStaticGitHubPages()) {
      const staticUsers = getStaticDemoUsersList();
      const history = getStaticLoginHistory();
      setUsersList(staticUsers);
      setLoginHistory(history);
      setAudit({
        total_users: staticUsers.length,
        active_sessions: Math.max(1, history.filter((h) => h.event === 'LOGIN' || h.event === 'REGISTER').length),
        environment: 'github-pages-demo',
        jwt_issuer: 'roadsense-ai',
      });
      return;
    }

    if (!accessToken) return;
    fetch('/api/admin/users', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (Array.isArray(d)) {
          setUsersList(d);
          // Build login history view from persisted last_login_at timestamps
          const derived: StaticLoginEvent[] = d
            .filter((u: User) => Boolean(u.last_login_at))
            .map((u: User) => ({
              id: `srv-${u.id}`,
              user_id: u.id,
              full_name: u.full_name,
              email: u.email,
              role: u.role,
              event: 'LOGIN' as const,
              timestamp: u.last_login_at || u.created_at,
              user_agent: u.organization || 'RoadSense Web',
            }))
            .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
          setLoginHistory(derived);
        }
      })
      .catch(() => {});

    fetch('/api/admin/audit', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setAudit(d))
      .catch(() => {});
  }, [accessToken, section]);

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    setRoleMsg(null);
    if (isStaticGitHubPages()) {
      const updated = updateStaticDemoUserRole(userId, newRole);
      if (updated) {
        setUsersList(getStaticDemoUsersList());
        setLoginHistory(getStaticLoginHistory());
        setRoleMsg(`Updated ${updated.email} to role "${updated.role}".`);
      }
      return;
    }

    if (!accessToken) return;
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

  const portalCounts = useMemo(() => {
    const counts: Record<UserRole, number> = { citizen: 0, operator: 0, officer: 0, admin: 0 };
    for (const u of usersList) {
      counts[u.role] = (counts[u.role] || 0) + 1;
    }
    return counts;
  }, [usersList]);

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
                  Enrolled users, portal distribution, login &amp; security audit history, and multi-junction traffic configuration.
                </p>
              </div>
              {isStaticGitHubPages() && (
                <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                  GITHUB PAGES STORE
                </span>
              )}
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Enrolled Users</span>
                <div className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
                  {audit?.total_users ?? usersList.length}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Active Sessions</span>
                <div className="text-2xl font-bold text-indigo-700 font-mono tabular-nums">
                  {audit?.active_sessions ?? 1}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Login History Logs</span>
                <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                  {loginHistory.length}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Environment</span>
                <div className="text-sm font-bold text-[#0F172A] font-mono uppercase">
                  {audit?.environment || 'development'}
                </div>
                <div className="text-[11px] font-mono text-[#475569]">Issuer: {audit?.jwt_issuer || 'roadsense-ai'}</div>
              </div>
            </div>

            {/* Enrolled Users Across All 4 Portals */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Citizen Portal', count: portalCounts.citizen, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
                { label: 'Operator Portal', count: portalCounts.operator, cls: 'bg-blue-50 border-blue-200 text-blue-800' },
                { label: 'Inspector Portal', count: portalCounts.officer, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
                { label: 'Admin Portal', count: portalCounts.admin, cls: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
              ].map((p) => (
                <div key={p.label} className={`rounded-2xl border p-4 ${p.cls}`}>
                  <div className="text-xs font-semibold uppercase tracking-wider">{p.label}</div>
                  <div className="text-xl font-mono font-extrabold tabular-nums mt-1">{p.count} users</div>
                </div>
              ))}
            </div>
          </>
        )}

        {(section === 'home' || section === 'users') && (
          <div className="rs-light-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-[20px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600" />
                User &amp; Role Management ({usersList.length})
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
                    <th className="py-2.5 pr-4">Phone</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Last Login</th>
                    <th className="py-2.5">Change Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4 font-semibold text-[#0F172A]">{u.full_name}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#475569]">{u.email}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#475569]">{u.phone || '—'}</td>
                      <td className="py-3 pr-4">
                        <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-[#475569]">
                        {u.last_login_at ? new Date(u.last_login_at).toLocaleString('en-IN') : 'Never'}
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                          className="min-h-[40px] px-2.5 py-1 border border-[#CBD5E1] rounded-lg text-xs font-medium bg-white"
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

        {(section === 'home' || section === 'audit') && (
          <div className="rs-light-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-[20px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Activity className="w-5 h-5 text-indigo-600" />
                Audit &amp; Login Session History
              </h2>
            </div>
            {loginHistory.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-[#475569]">
                No login events recorded yet. Every login, registration, and role update will appear here automatically.
              </div>
            ) : (
              <div className="space-y-2">
                {loginHistory.slice(0, 20).map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0F172A]">{ev.full_name}</span>
                        <span className="font-mono text-[#475569]">({ev.email})</span>
                        <span className="font-mono font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {ev.role}
                        </span>
                        <span className="font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {ev.event}
                        </span>
                      </div>
                      <div className="text-[#475569] font-mono text-[11px]">{ev.user_agent}</div>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[#475569]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{new Date(ev.timestamp).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'system' && (
          <div className="space-y-5">
            <div className="rs-light-card p-6 space-y-4">
              <h1 className="text-2xl font-bold text-[#0F172A] flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" />
                Junction &amp; Traffic System Configuration
              </h1>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-[#0F172A]">
                    <MapPin className="w-4 h-4 text-indigo-600" /> Cyber Towers X Road (Primary)
                  </div>
                  <div className="font-mono text-xs text-[#475569]">ID: hyd-cyber-towers &bull; 17.44887°N, 78.38103°E</div>
                  <div className="text-xs text-[#475569]">Arms: North, South, East, West &bull; Speed Limit: 60 km/h &bull; AI Adaptive PCU Controller</div>
                </div>
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-[#0F172A]">
                    <MapPin className="w-4 h-4 text-amber-600" /> Jubilee Hills Check Post (Workzone)
                  </div>
                  <div className="font-mono text-xs text-[#475569]">ID: hyd-jubilee-checkpost &bull; 17.4274°N, 78.4137°E</div>
                  <div className="text-xs text-[#475569]">Construction Advisory: 30–40 km/h &bull; 108 Ambulance EVP Enabled</div>
                </div>
              </div>
            </div>

            <div className="rs-light-card p-6 space-y-3">
              <h2 className="text-lg font-semibold text-[#0F172A]">Enforcement &amp; Alert Policy</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="font-semibold text-[#0F172A]">24h Emergency Appeal Window</div>
                  <div className="text-[#475569] mt-1">Citizens have 24 hours to submit proof &amp; place notices ON HOLD for CI review.</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="font-semibold text-[#0F172A]">Alert Support &amp; Helpline</div>
                  <div className="font-mono text-[#2563EB] mt-1">1800-425-0108 &bull; support@roadsense-ai.local</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="font-semibold text-[#0F172A]">Safety Gateway Mode</div>
                  <div className="font-mono text-amber-700 mt-1">SANDBOX_SIMULATION_GATEWAY</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'profile' && <SharedProfilePanel />}
      </div>
    </PortalShell>
  );
};
