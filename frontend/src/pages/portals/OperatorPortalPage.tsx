import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Activity, BarChart3, Navigation, Radio } from 'lucide-react';
import { PortalShell } from '../../components/PortalShell';
import { SharedProfilePanel } from '../../components/SharedProfilePanel';
import { LiveExperienceStudio } from '../../components/LiveExperienceStudio';
import { CameraIntelligencePanel } from '../../components/CameraIntelligencePanel';
import { useAuth } from '../../context/AuthContext';

interface OperatorPortalPageProps {
  section?: 'home' | 'studio' | 'junction' | 'analytics' | 'profile';
}

export const OperatorPortalPage: React.FC<OperatorPortalPageProps> = ({ section = 'home' }) => {
  const { user, accessToken } = useAuth();
  const [overview, setOverview] = useState<{
    active_junction: string;
    signal_mode: string;
    monitored_arms: string[];
    evp_ready: boolean;
  } | null>(null);
  const [evpEvents, setEvpEvents] = useState<
    {
      id: string;
      ambulance_plate: string;
      approach_arm: string;
      destination: string;
      preemption_status: string;
      created_at: string;
    }[]
  >([]);

  useEffect(() => {
    if (!accessToken) return;
    fetch('/api/operator/overview', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setOverview(d))
      .catch(() => {});

    fetch('/api/operator/emergency-events', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setEvpEvents(list))
      .catch(() => {});
  }, [accessToken, section]);

  if (!user) return null;

  return (
    <PortalShell>
      <div className="space-y-6">
        {section === 'home' && (
          <>
            <div className="rs-light-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  Traffic Operations
                </span>
                <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0F172A] tracking-tight">
                  Traffic Operations Dashboard
                </h1>
                <p className="text-sm text-[#475569]">
                  Operator {user.full_name} &bull; Live junction monitoring, PCU adaptive signals, and 108 EVP preemption.
                </p>
              </div>
              <Link
                to="/operator/studio"
                className="rs-btn-primary px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Navigation className="w-4 h-4" />
                <span>Open Cyber Towers 4-Way Studio</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Active Junction</span>
                <div className="text-sm font-bold text-[#0F172A]">
                  {overview?.active_junction || user.preferred_junction}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Signal Brain</span>
                <div className="text-sm font-bold text-blue-700 font-mono">
                  {overview?.signal_mode || 'AI_ADAPTIVE'}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Monitored Arms</span>
                <div className="text-xl font-bold text-[#0F172A] font-mono tabular-nums">
                  {overview ? overview.monitored_arms.length : 4}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">108 EVP Readiness</span>
                <div className="text-sm font-bold text-emerald-700">
                  {overview?.evp_ready !== false ? 'Armed & Ready' : 'Standby'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link to="/operator/studio" className="rs-light-card p-5 hover:border-[#2563EB] transition-all space-y-2">
                <div className="flex items-center gap-2 text-[#2563EB] font-semibold text-sm"><Radio className="w-4 h-4" /> Cyber Towers 4-Way Studio</div>
                <p className="text-sm text-[#475569]">Control AI Adaptive vs Fixed Timer phasing and Ambulance preemption.</p>
              </Link>
              <Link to="/operator/junction" className="rs-light-card p-5 hover:border-[#2563EB] transition-all space-y-2">
                <div className="flex items-center gap-2 text-[#2563EB] font-semibold text-sm"><Activity className="w-4 h-4" /> Live Junction Monitoring</div>
                <p className="text-sm text-[#475569]">Monitor real-time PCU queue lengths across North, South, East, and West arms.</p>
              </Link>
              <Link to="/operator/analytics" className="rs-light-card p-5 hover:border-[#2563EB] transition-all space-y-2">
                <div className="flex items-center gap-2 text-[#2563EB] font-semibold text-sm"><BarChart3 className="w-4 h-4" /> Traffic Flow Analytics</div>
                <p className="text-sm text-[#475569]">Review congestion metrics and wait-time reductions.</p>
              </Link>
            </div>

            <div className="rs-light-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  108 Ambulance Green Corridor Events ({evpEvents.length})
                </h2>
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                  EVP AUDIT FEED
                </span>
              </div>
              {evpEvents.length === 0 ? (
                <p className="text-xs text-[#475569]">
                  No emergency ambulance corridor events logged yet. Triggering Dispatch 108 Ambulance in the driving game logs here live.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {evpEvents.slice(0, 6).map((e) => (
                    <div key={e.id} className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-[#0F172A]">{e.ambulance_plate} ({e.approach_arm})</div>
                        <div className="text-[#475569]">{e.destination}</div>
                      </div>
                      <span className="font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {e.preemption_status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <CameraIntelligencePanel canApproveSignals />
          </>
        )}

        {(section === 'studio' || section === 'junction') && (
          <div className="space-y-4">
            <div className="rs-light-card p-5 flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-[#0F172A]">
                  {section === 'studio' ? 'Cyber Towers 4-Way Studio' : 'Live Junction Monitoring'}
                </h1>
                <p className="text-sm text-[#475569]">Operator-authorized adaptive signal controls &amp; 3D digital twin.</p>
              </div>
              <Link to="/operator" className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] inline-flex items-center">
                Back to Operations
              </Link>
            </div>
            <LiveExperienceStudio isEmbedded />
          </div>
        )}

        {section === 'analytics' && (
          <div className="rs-light-card p-6 space-y-4">
            <h1 className="text-2xl font-bold text-[#0F172A]">Traffic Flow &amp; Congestion Analytics</h1>
            <p className="text-sm text-[#475569]">
              PCU-weighted adaptive signal efficiency across Cyber Towers X Road and Jubilee Hills Check Post.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-xs text-[#475569] block">Saturation Flow (N/S)</span>
                <span className="text-lg font-bold font-mono text-[#0F172A]">3,600 PCU/hr</span>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-xs text-[#475569] block">Saturation Flow (E/W)</span>
                <span className="text-lg font-bold font-mono text-[#0F172A]">3,400 PCU/hr</span>
              </div>
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-xs text-[#475569] block">Controller Mode</span>
                <span className="text-lg font-bold font-mono text-emerald-700">AI_ADAPTIVE</span>
              </div>
            </div>
          </div>
        )}

        {section === 'profile' && <SharedProfilePanel />}
      </div>
    </PortalShell>
  );
};
