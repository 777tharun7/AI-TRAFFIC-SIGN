import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Car, FileText, MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { PortalShell } from '../../components/PortalShell';
import { SharedProfilePanel } from '../../components/SharedProfilePanel';
import { LiveExperienceStudio } from '../../components/LiveExperienceStudio';
import { CitizenVehicle, CitizenVehicleManager } from '../../components/CitizenVehicleManager';
import { useAuth } from '../../context/AuthContext';

interface CitizenPortalPageProps {
  section?: 'home' | 'driving' | 'corridor' | 'records' | 'challans' | 'profile';
}

interface DrivingSessionRow {
  id: string;
  vehicle_plate: string;
  vehicle_category: string;
  mode: string;
  distance_m: number;
  signals_followed: number;
  violations_count: number;
  ambulances_yielded: number;
  safety_score: number;
  xp_earned: number;
  created_at: string;
}

interface SimChallanRow {
  id: string;
  vehicle_plate: string;
  vehicle_category: string;
  violation_type: string;
  mv_act_section: string;
  fine_inr: number;
  junction_name: string;
  speed_kmh: number;
  speed_limit_kmh: number;
  signal_state: string;
  evidence_note: string;
  status: string;
  review_status?: string;
  appeal_deadline_at?: string;
  appeal_reason?: string;
  appeal_proof?: string;
  appeal_submitted_at?: string;
  ci_reviewer_name?: string;
  ci_remarks?: string;
  created_at: string;
}

export const CitizenPortalPage: React.FC<CitizenPortalPageProps> = ({ section = 'home' }) => {
  const { user, accessToken } = useAuth();
  const [vehicles, setVehicles] = useState<CitizenVehicle[]>([]);
  const [gameSessions, setGameSessions] = useState<DrivingSessionRow[]>([]);
  const [simChallans, setSimChallans] = useState<SimChallanRow[]>([]);
  const [appealTargetId, setAppealTargetId] = useState<string | null>(null);
  const [appealReason, setAppealReason] = useState('');
  const [appealProof, setAppealProof] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [emailPreviewChallan, setEmailPreviewChallan] = useState<SimChallanRow | null>(null);
  const [noticeChannel, setNoticeChannel] = useState<'EMAIL' | 'SMS' | 'WHATSAPP'>('EMAIL');
  const [summary, setSummary] = useState<{
    preferred_junction: string;
    vehicle_plate: string;
    advisory_status: string;
    pending_challans: number;
  } | null>(null);

  const loadVehicles = useCallback(async () => {
    if (!accessToken) return;
    try {
      const r = await fetch('/api/vehicles/my', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (r.ok) {
        const list = await r.json();
        if (Array.isArray(list)) setVehicles(list);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [accessToken]);

  const loadGameData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [sRes, cRes] = await Promise.all([
        fetch('/api/game/sessions/my', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        fetch('/api/game/challans/my', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);
      if (sRes.ok) setGameSessions(await sRes.json());
      if (cRes.ok) setSimChallans(await cRes.json());
    } catch {
      // Ignore
    }
  }, [accessToken]);

  const handlePaySimulated = async (challanId: string) => {
    if (!accessToken) return;
    const res = await fetch(`/api/game/challans/${challanId}/pay`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) {
      await loadGameData();
    }
  };

  const handleSubmitAppeal = async (challanId: string) => {
    if (!accessToken || appealReason.trim().length < 5) return;
    setAppealSubmitting(true);
    try {
      const res = await fetch(`/api/game/challans/${challanId}/appeal`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ reason: appealReason, proof: appealProof }),
      });
      if (res.ok) {
        setAppealTargetId(null);
        setAppealReason('');
        setAppealProof('');
        await loadGameData();
      }
    } finally {
      setAppealSubmitting(false);
    }
  };

  useEffect(() => {
    if (!accessToken) return;
    loadVehicles();
    loadGameData();
    fetch('/api/citizen/summary', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setSummary(d))
      .catch(() => {});
  }, [accessToken, loadVehicles, loadGameData, section]);

  const primaryVehicle = useMemo(
    () => vehicles.find((v) => v.is_primary) || vehicles[0] || null,
    [vehicles]
  );
  const activeDrivingVehicle = useMemo(
    () =>
      primaryVehicle || {
        id: 'starter-car',
        category: 'Car',
        manufacturer: 'RoadSense',
        model: 'EV Starter',
        color: 'Blue',
        registration_number: user?.badge_or_vehicle || 'TS 09 EV 4412',
        fuel_type: 'Electric',
      },
    [primaryVehicle, user?.badge_or_vehicle]
  );

  if (!user) return null;
  const firstName = user.full_name.split(' ')[0] || user.full_name;

  return (
    <PortalShell>
      <div className="space-y-6">
        {section === 'home' && (
          <>
            <div className="rs-light-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Citizen Driver
                </span>
                <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0F172A] tracking-tight">
                  Welcome back, {firstName}
                </h1>
                <p className="text-sm text-[#475569]">
                  Personal RoadSense AI services, personalized 3D vehicle simulation, and your e-Challan records.
                </p>
              </div>
              <Link
                to="/citizen/driving-simulation"
                className="rs-btn-primary px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Car className="w-4 h-4" />
                <span>Play 3D Driving Game</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Preferred Junction</span>
                <div className="text-sm font-bold text-[#0F172A]">
                  {user.preferred_junction === 'hyd-jubilee-checkpost' ? 'Jubilee Hills Check Post' : 'Cyber Towers X Road'}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Active Vehicle</span>
                <div className="text-sm font-bold text-[#0F172A] font-mono">
                  {primaryVehicle?.registration_number || summary?.vehicle_plate || user.badge_or_vehicle || 'Not configured'}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Green-Wave Status</span>
                <div className="text-sm font-bold text-emerald-700">
                  {summary?.advisory_status || 'Green-Wave Active'}
                </div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Pending e-Challans</span>
                <div className="text-xl font-bold text-[#0F172A] font-mono tabular-nums">
                  {summary ? summary.pending_challans : 0}
                </div>
              </div>
            </div>

            {/* Citizen Vehicle Onboarding & Garage */}
            <CitizenVehicleManager vehicles={vehicles} onRefresh={loadVehicles} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { title: 'Cyber Towers 4-Way — Public View', desc: 'Drive your registered vehicle in 2-Way and 4-Way 3D simulations.', to: '/citizen/corridor', icon: MapPin },
                { title: 'My Traffic Records', desc: 'Inspect your personal corridor trips and speed compliance history.', to: '/citizen/records', icon: Car },
                { title: 'e-Challan Records', desc: 'View Telangana MV Act notices and zero-fee citizen receipts.', to: '/citizen/challans', icon: FileText },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <Link key={card.to} to={card.to} className="rs-light-card p-5 hover:border-[#2563EB] transition-all flex items-start justify-between gap-3 rs-light-focus">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700"><Icon className="w-4 h-4" /></div>
                        <h3 className="text-[15px] font-semibold text-[#0F172A]">{card.title}</h3>
                      </div>
                      <p className="text-sm text-[#475569]">{card.desc}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#475569] shrink-0 mt-1" />
                  </Link>
                );
              })}
            </div>

            <SharedProfilePanel />
          </>
        )}

        {(section === 'corridor' || section === 'driving') && (
          <div className="space-y-4">
            <div className="rs-light-card p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 mb-1">
                  Citizen Live Driving Simulation
                </span>
                <h1 className="text-2xl font-bold text-[#0F172A]">
                  {primaryVehicle
                    ? `Live Driving Simulation — ${primaryVehicle.manufacturer} ${primaryVehicle.model} (${primaryVehicle.registration_number})`
                    : 'Live Driving Simulation — Register Your Vehicle First'}
                </h1>
                <p className="text-sm text-[#475569]">
                  {primaryVehicle
                    ? `Active vehicle: ${primaryVehicle.category} • ${primaryVehicle.color} • ${primaryVehicle.fuel_type}. Uses the original RoadSense AI driving simulator.`
                    : 'Register and select your primary vehicle in your Citizen Garage to unlock the driving simulation.'}
                </p>
              </div>
              <Link to="/citizen" className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] inline-flex items-center">
                {primaryVehicle ? 'Change Vehicle' : 'Back to Citizen Home'}
              </Link>
            </div>
            {primaryVehicle ? (
              <LiveExperienceStudio isEmbedded />
            ) : (
              <div className="rs-light-card p-8 text-center space-y-4">
                <p className="text-sm text-[#475569]">
                  No primary vehicle is currently registered for your account. Add your vehicle in the Citizen Garage to launch the live simulation.
                </p>
                <Link
                  to="/citizen"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
                >
                  Register / Select My Vehicle
                </Link>
              </div>
            )}
          </div>
        )}

        {section === 'records' && (
          <div className="rs-light-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-bold text-[#0F172A]">My Driving History</h1>
                <p className="text-sm text-[#475569]">
                  Persisted 3D driving sessions, safety scores, signals followed, and XP earned.
                </p>
              </div>
              <Link to="/citizen/driving-simulation" className="rs-btn-primary px-4 py-2 text-sm inline-flex items-center gap-2">
                <Car className="w-4 h-4" /> New Driving Session
              </Link>
            </div>
            {gameSessions.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-[#475569] flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>No driving sessions completed yet. Start a 3D Driving Game session to record your score!</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[#475569] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="py-2 pr-3">Mode</th>
                      <th className="py-2 pr-3">Vehicle</th>
                      <th className="py-2 pr-3">Distance</th>
                      <th className="py-2 pr-3">Signals</th>
                      <th className="py-2 pr-3">Violations</th>
                      <th className="py-2 pr-3">Score</th>
                      <th className="py-2">XP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {gameSessions.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3 font-medium text-[#0F172A]">{s.mode}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs">{s.vehicle_plate}</td>
                        <td className="py-2.5 pr-3 font-mono">{(s.distance_m / 1000).toFixed(2)} km</td>
                        <td className="py-2.5 pr-3 font-mono">{s.signals_followed}</td>
                        <td className="py-2.5 pr-3 font-mono text-red-700">{s.violations_count}</td>
                        <td className="py-2.5 pr-3 font-mono font-bold text-emerald-700">{s.safety_score}/100</td>
                        <td className="py-2.5 font-mono text-blue-700">+{s.xp_earned}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {section === 'challans' && (
          <div className="rs-light-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h1 className="text-2xl font-bold text-[#0F172A]">e-Challan Notices &amp; 24-Hour Appeals</h1>
                <p className="text-sm text-[#475569]">
                  Every highway/city notice waits for Circle Inspector verification. If a violation happened due to an emergency, submit your explanation &amp; proof within 24 hours to place it ON HOLD.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                CI VERIFICATION WORKFLOW
              </span>
            </div>

            {simChallans.length >= 2 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
                <strong>Multiple Challans Case File:</strong> {simChallans.length} notices are linked to your vehicle(s) and grouped together for Circle Inspector review.
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong className="text-[#0F172A]">Alert Contact:</strong>{' '}
                <span className="font-mono">{user.email}</span> &bull;{' '}
                <span className="font-mono">{user.phone || 'Add phone in Profile'}</span>
              </div>
              <div>
                <strong className="text-[#0F172A]">Support Helpline (Toll-Free):</strong>{' '}
                <span className="font-mono font-semibold text-[#2563EB]">1800-425-0108</span> &bull;{' '}
                <span className="font-mono">support@roadsense-ai.local</span>
              </div>
            </div>

            {simChallans.length === 0 ? (
              <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
                No e-Challan notices on record for your vehicle.
              </div>
            ) : (
              <div className="space-y-3">
                {simChallans.map((c) => {
                  const rStatus = c.review_status || 'PENDING_CI_REVIEW';
                  const reviewBadge =
                    rStatus === 'WAIVED_BY_CI'
                      ? { label: 'Waived — Emergency Accepted', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                      : rStatus === 'APPROVED_ISSUED'
                      ? { label: 'Approved & Issued by CI', cls: 'bg-red-50 text-red-700 border-red-200' }
                      : rStatus === 'APPEAL_ON_HOLD'
                      ? { label: 'Appeal On Hold (Under CI Review)', cls: 'bg-blue-50 text-blue-700 border-blue-200' }
                      : { label: 'Waiting for CI Approval', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
                  return (
                    <div key={c.id} className="p-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0F172A]">{c.id}</span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                              {c.violation_type}
                            </span>
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${reviewBadge.cls}`}>
                              {reviewBadge.label}
                            </span>
                          </div>
                          <div className="text-xs text-[#475569] font-mono">
                            {c.vehicle_plate} ({c.vehicle_category}) &bull; {c.junction_name} &bull; {c.mv_act_section}
                          </div>
                          <div className="text-xs text-[#475569]">{c.evidence_note}</div>
                          {c.appeal_deadline_at && rStatus === 'PENDING_CI_REVIEW' && (
                            <div className="text-[11px] font-medium text-blue-700">
                              24h Explanation Window expires: {new Date(c.appeal_deadline_at).toLocaleString('en-IN')}
                            </div>
                          )}
                          {c.appeal_reason && (
                            <div className="text-xs bg-blue-50/70 border border-blue-200 rounded-lg p-2 text-blue-900">
                              <strong>Your Explanation:</strong> {c.appeal_reason}
                              {c.appeal_proof && <span className="block font-mono text-[11px] mt-0.5">Proof: {c.appeal_proof}</span>}
                            </div>
                          )}
                          {c.ci_remarks && (
                            <div className="text-xs bg-white border border-[#CBD5E1] rounded-lg p-2 text-[#0F172A]">
                              <strong>Circle Inspector Remarks ({c.ci_reviewer_name || 'CI'}):</strong> {c.ci_remarks}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col sm:items-end gap-2 shrink-0">
                          <span className="font-mono font-extrabold text-lg text-[#0F172A]">
                            {rStatus === 'WAIVED_BY_CI' ? '₹0 (Waived)' : `₹${c.fine_inr}`}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setNoticeChannel('EMAIL');
                                setEmailPreviewChallan(c);
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-semibold cursor-pointer"
                            >
                              Email / SMS / WhatsApp
                            </button>
                            {rStatus === 'PENDING_CI_REVIEW' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAppealTargetId(appealTargetId === c.id ? null : c.id);
                                  setAppealReason('');
                                  setAppealProof('');
                                }}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                24h Emergency Appeal
                              </button>
                            )}
                            {rStatus === 'APPROVED_ISSUED' && c.status !== 'SIMULATED_PAID' && (
                              <button
                                type="button"
                                onClick={() => handlePaySimulated(c.id)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                              >
                                Pay Challan
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {appealTargetId === c.id && (
                        <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5 bg-white p-3.5 rounded-xl">
                          <div className="text-xs font-semibold text-[#0F172A]">
                            Submit 24-Hour Explanation Application (Places Challan ON HOLD for Circle Inspector Review)
                          </div>
                          <textarea
                            rows={2}
                            value={appealReason}
                            onChange={(e) => setAppealReason(e.target.value)}
                            placeholder="Explain the emergency situation (e.g., medical emergency, yielding for ambulance, signal fault)..."
                            className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A]"
                          />
                          <input
                            type="text"
                            value={appealProof}
                            onChange={(e) => setAppealProof(e.target.value)}
                            placeholder="Proof reference / hospital receipt / dashcam link (optional)"
                            className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={appealSubmitting || appealReason.trim().length < 5}
                              onClick={() => handleSubmitAppeal(c.id)}
                              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {appealSubmitting ? 'Submitting...' : 'Submit & Hold Challan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setAppealTargetId(null)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#475569] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {emailPreviewChallan && (() => {
              const driverPhone = user.phone?.trim() || '+91 98765 43210';
              const waDigits = driverPhone.replace(/[^\d]/g, '');
              const smsText = `RoadSense AI Traffic Notice (${emailPreviewChallan.id}): Vehicle ${emailPreviewChallan.vehicle_plate} flagged for ${emailPreviewChallan.violation_type} at ${emailPreviewChallan.junction_name}. Fine: Rs.${emailPreviewChallan.fine_inr}. If emergency, submit explanation + proof within 24 hrs in Citizen Portal to HOLD for CI review. Toll-Free: 1800-425-0108 | support@roadsense-ai.local`;
              return (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 border border-[#E2E8F0] shadow-2xl">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
                      <div>
                        <span className="text-xs font-mono font-bold text-[#2563EB] block">
                          MULTI-CHANNEL CHALLAN ALERT PREVIEW
                        </span>
                        <span className="text-[11px] text-[#475569]">
                          Simulated local preview &bull; sent to driver&apos;s Email, SMS &amp; WhatsApp
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEmailPreviewChallan(null)}
                        className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer px-2 py-1"
                      >
                        Close
                      </button>
                    </div>

                    {/* Channel Tabs */}
                    <div className="grid grid-cols-3 gap-2">
                      {(['EMAIL', 'SMS', 'WHATSAPP'] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => setNoticeChannel(ch)}
                          className={`min-h-[38px] rounded-xl text-xs font-semibold border cursor-pointer ${
                            noticeChannel === ch
                              ? 'bg-[#0F172A] text-white border-[#0F172A]'
                              : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
                          }`}
                        >
                          {ch === 'EMAIL' ? 'Email Notice' : ch === 'SMS' ? 'SMS Alert' : 'WhatsApp Alert'}
                        </button>
                      ))}
                    </div>

                    {noticeChannel === 'EMAIL' && (
                      <div className="text-xs space-y-2 text-[#0F172A]">
                        <div><strong>From:</strong> support@roadsense-ai.local</div>
                        <div><strong>To:</strong> {user.email}</div>
                        <div><strong>Subject:</strong> Traffic Notice {emailPreviewChallan.id} — {emailPreviewChallan.vehicle_plate}</div>
                        <div className="text-[#475569] leading-relaxed bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0] space-y-2">
                          <p>Dear {user.full_name},</p>
                          <p>
                            A traffic enforcement notice (<strong>{emailPreviewChallan.id}</strong>) has been logged for vehicle{' '}
                            <strong>{emailPreviewChallan.vehicle_plate}</strong> ({emailPreviewChallan.vehicle_category}) for{' '}
                            <strong>{emailPreviewChallan.violation_type}</strong> at {emailPreviewChallan.junction_name}.
                          </p>
                          <p>
                            If this occurred due to an emergency, please submit your explanation application with proof within{' '}
                            <strong>24 hours</strong> from your Citizen Portal. During Circle Inspector verification, the challan is placed{' '}
                            <strong>ON HOLD</strong>.
                          </p>
                          <p className="pt-2 border-t border-[#E2E8F0] font-mono text-[11px] text-[#0F172A]">
                            Toll-Free Helpline: <strong>1800-425-0108</strong> (Demo)<br />
                            Support Email: <strong>support@roadsense-ai.local</strong>
                          </p>
                        </div>
                      </div>
                    )}

                    {noticeChannel === 'SMS' && (
                      <div className="space-y-2 text-xs">
                        <div className="text-[#475569]">
                          <strong>Driver Mobile:</strong> <span className="font-mono text-[#0F172A]">{driverPhone}</span>
                        </div>
                        <div className="bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed p-4 rounded-2xl">
                          <div className="text-emerald-400 font-bold mb-1">SMS • ROADSENSE-AI</div>
                          {smsText}
                        </div>
                      </div>
                    )}

                    {noticeChannel === 'WHATSAPP' && (
                      <div className="space-y-3 text-xs">
                        <div className="text-[#475569]">
                          <strong>Driver WhatsApp:</strong> <span className="font-mono text-[#0F172A]">{driverPhone}</span>
                        </div>
                        <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 p-4 rounded-2xl leading-relaxed space-y-2">
                          <div className="font-bold text-emerald-800">RoadSense AI • Official Notice Alert</div>
                          <p>{smsText}</p>
                        </div>
                        <a
                          href={`https://wa.me/${waDigits}?text=${encodeURIComponent(smsText)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center"
                        >
                          Open Message in WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {section === 'profile' && <SharedProfilePanel />}
      </div>
    </PortalShell>
  );
};
