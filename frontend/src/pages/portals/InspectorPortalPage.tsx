import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Camera, FileText, Search, ShieldAlert } from 'lucide-react';
import { PortalShell } from '../../components/PortalShell';
import { SharedProfilePanel } from '../../components/SharedProfilePanel';
import { CameraSignCaptureTracker } from '../../components/CameraSignCaptureTracker';
import { CameraIntelligencePanel } from '../../components/CameraIntelligencePanel';
import { useAuth } from '../../context/AuthContext';

interface InspectorPortalPageProps {
  section?: 'home' | 'violations' | 'camera' | 'vehicles' | 'challans' | 'profile';
}

export const InspectorPortalPage: React.FC<InspectorPortalPageProps> = ({ section = 'home' }) => {
  const { user, accessToken } = useAuth();
  const [data, setData] = useState<{
    jurisdiction: string;
    badge: string;
    enforcement_queue_count: number;
    anpr_cameras_online: number;
  } | null>(null);
  const [gameChallans, setGameChallans] = useState<
    {
      id: string;
      vehicle_plate: string;
      vehicle_category: string;
      violation_type: string;
      mv_act_section: string;
      fine_inr: number;
      junction_name: string;
      status: string;
      review_status?: string;
      appeal_reason?: string;
      appeal_proof?: string;
      ci_remarks?: string;
      ci_reviewer_name?: string;
      evidence_note: string;
      source: string;
      created_at: string;
    }[]
  >([]);
  const [ciStats, setCiStats] = useState<{
    total_challans: number;
    pending_ci_review: number;
    appeals_on_hold: number;
    approved_issued: number;
    waived_by_ci: number;
    multiple_challan_vehicles: number;
  } | null>(null);
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'PENDING' | 'HOLD' | 'MULTIPLE' | 'APPROVED' | 'WAIVED'>('PENDING');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadInspectorQueue = useCallback(async () => {
    if (!accessToken) return;
    fetch('/api/inspector/violations', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => {});

    fetch('/api/inspector/game-challans', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => Array.isArray(list) && setGameChallans(list))
      .catch(() => {});

    fetch('/api/inspector/challans/stats', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => s && setCiStats(s))
      .catch(() => {});
  }, [accessToken]);

  useEffect(() => {
    loadInspectorQueue();
  }, [loadInspectorQueue, section]);

  const handleCiDecision = async (challanId: string, decision: 'APPROVE' | 'HOLD' | 'WAIVE') => {
    if (!accessToken) return;
    setReviewingId(challanId);
    try {
      const res = await fetch(`/api/inspector/challans/${challanId}/review`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ decision, remarks: remarksMap[challanId] || '' }),
      });
      if (res.ok) {
        await loadInspectorQueue();
      }
    } finally {
      setReviewingId(null);
    }
  };

  // Group challans by vehicle plate to identify Multiple Challans Case Files
  const groupedByVehicle = useMemo(() => {
    const map: Record<string, typeof gameChallans> = {};
    for (const c of gameChallans) {
      map[c.vehicle_plate] = map[c.vehicle_plate] || [];
      map[c.vehicle_plate].push(c);
    }
    return map;
  }, [gameChallans]);

  const filteredChallans = useMemo(() => {
    return gameChallans.filter((c) => {
      const rs = c.review_status || 'PENDING_CI_REVIEW';
      if (queueFilter === 'PENDING') return rs === 'PENDING_CI_REVIEW';
      if (queueFilter === 'HOLD') return rs === 'APPEAL_ON_HOLD';
      if (queueFilter === 'APPROVED') return rs === 'APPROVED_ISSUED';
      if (queueFilter === 'WAIVED') return rs === 'WAIVED_BY_CI';
      return true;
    });
  }, [gameChallans, queueFilter]);

  if (!user) return null;

  return (
    <PortalShell>
      <div className="space-y-6">
        {section === 'home' && (
          <>
            <div className="rs-light-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  Traffic Enforcement
                </span>
                <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0F172A] tracking-tight">
                  Inspector Enforcement Dashboard
                </h1>
                <p className="text-sm text-[#475569]">
                  {user.full_name} &bull; Badge <span className="font-mono font-semibold text-[#0F172A]">{data?.badge || user.badge_or_vehicle || 'TPS-VERIFIED'}</span>
                </p>
              </div>
              <Link
                to="/inspector/camera"
                className="rs-btn-primary px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera &amp; OCR</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Jurisdiction</span>
                <div className="text-sm font-bold text-[#0F172A]">{data?.jurisdiction || user.organization || 'Cyberabad Traffic Police'}</div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Pending Violations</span>
                <div className="text-xl font-bold text-amber-700 font-mono tabular-nums">{data?.enforcement_queue_count ?? 9}</div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">ANPR Cameras Online</span>
                <div className="text-xl font-bold text-emerald-700 font-mono tabular-nums">{data?.anpr_cameras_online ?? 12}</div>
              </div>
              <div className="rs-light-card p-4 space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Statute Reference</span>
                <div className="text-sm font-bold text-[#0F172A] font-mono">Telangana MV Act</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link to="/inspector/camera" className="rs-light-card p-5 hover:border-[#2563EB] transition-all space-y-2">
                <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm"><Camera className="w-4 h-4" /> Camera &amp; OCR Studio</div>
                <p className="text-sm text-[#475569]">Verify sign detections, speed-limit OCR, and export stamped evidence PNGs.</p>
              </Link>
              <Link to="/inspector/violations" className="rs-light-card p-5 hover:border-[#2563EB] transition-all space-y-2">
                <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm"><ShieldAlert className="w-4 h-4" /> Traffic Violations</div>
                <p className="text-sm text-[#475569]">Adjudicate overspeeding, wrong-side, and stop-line violations.</p>
              </Link>
              <Link to="/inspector/challans" className="rs-light-card p-5 hover:border-[#2563EB] transition-all space-y-2">
                <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm"><FileText className="w-4 h-4" /> e-Challan Management</div>
                <p className="text-sm text-[#475569]">Issue and review official Telangana e-Challan records.</p>
              </Link>
            </div>
          </>
        )}

        {section === 'camera' && (
          <div className="space-y-4">
            <CameraSignCaptureTracker />
          </div>
        )}

        {(section === 'violations' || section === 'vehicles' || section === 'challans') && (
          <div className="rs-light-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h1 className="text-2xl font-bold text-[#0F172A] flex items-center gap-2">
                <Search className="w-5 h-5 text-amber-600" />
                {section === 'violations'
                  ? 'Traffic Violations Queue'
                  : section === 'vehicles'
                  ? 'Vehicle Identification (ANPR)'
                  : 'e-Challan Management'}
              </h1>
              <Link to="/inspector" className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] inline-flex items-center">
                Back to Inspector Home
              </Link>
            </div>
            <div className="space-y-4">
              {/* CI Summary KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] font-semibold text-[#475569]">Total Challans</div>
                  <div className="text-xl font-mono font-bold text-[#0F172A]">{ciStats?.total_challans ?? gameChallans.length}</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] font-semibold text-amber-800">Waiting Approval</div>
                  <div className="text-xl font-mono font-bold text-amber-700">{ciStats?.pending_ci_review ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] font-semibold text-blue-800">Appeals On Hold</div>
                  <div className="text-xl font-mono font-bold text-blue-700">{ciStats?.appeals_on_hold ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                  <div className="text-[11px] font-semibold text-purple-800">Multiple Challans</div>
                  <div className="text-xl font-mono font-bold text-purple-700">{ciStats?.multiple_challan_vehicles ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                  <div className="text-[11px] font-semibold text-red-800">Approved &amp; Issued</div>
                  <div className="text-xl font-mono font-bold text-red-700">{ciStats?.approved_issued ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] font-semibold text-emerald-800">Waived (Emergency)</div>
                  <div className="text-xl font-mono font-bold text-emerald-700">{ciStats?.waived_by_ci ?? 0}</div>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['PENDING', 'Waiting for Approval'],
                    ['HOLD', 'Appeals On Hold (24h)'],
                    ['MULTIPLE', 'Multiple Challans (By Vehicle)'],
                    ['APPROVED', 'Approved & Issued'],
                    ['WAIVED', 'Waived'],
                    ['ALL', 'All Challans'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQueueFilter(key)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      queueFilter === key
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {queueFilter === 'MULTIPLE' ? (
                <div className="space-y-3">
                  {Object.entries(groupedByVehicle).filter(([, items]) => items.length >= 2).length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569]">
                      No vehicles currently have multiple challans under one case file.
                    </div>
                  ) : (
                    Object.entries(groupedByVehicle)
                      .filter(([, items]) => items.length >= 2)
                      .map(([plate, items]) => {
                        const totalFine = items.reduce((sum, x) => sum + (x.review_status === 'WAIVED_BY_CI' ? 0 : x.fine_inr), 0);
                        return (
                          <div key={plate} className="p-4 rounded-2xl border-2 border-purple-200 bg-purple-50/30 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-extrabold text-[#0F172A]">{plate}</span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-300">
                                  Multiple Challans ({items.length})
                                </span>
                              </div>
                              <span className="font-mono font-bold text-red-700 text-sm">Combined Fine: ₹{totalFine}</span>
                            </div>
                            <div className="space-y-2">
                              {items.map((item) => (
                                <div key={item.id} className="p-3 rounded-xl bg-white border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div>
                                    <span className="font-mono font-bold text-[#0F172A]">{item.id}</span> &bull;{' '}
                                    <span className="font-semibold text-red-700">{item.violation_type}</span> &bull; {item.junction_name}
                                    {item.appeal_reason && (
                                      <div className="text-blue-800 mt-0.5">Appeal: {item.appeal_reason}</div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold">₹{item.fine_inr}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleCiDecision(item.id, 'APPROVE')}
                                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCiDecision(item.id, 'WAIVE')}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                                    >
                                      Waive
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              ) : filteredChallans.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569]">
                  No challans in this queue right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredChallans.map((item) => {
                    const countForPlate = groupedByVehicle[item.vehicle_plate]?.length || 1;
                    const rs = item.review_status || 'PENDING_CI_REVIEW';
                    return (
                      <div key={item.id} className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-[#0F172A]">
                                {item.vehicle_plate} ({item.vehicle_category})
                              </span>
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                                {item.violation_type}
                              </span>
                              {countForPlate >= 2 && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                                  Multiple Challans ({countForPlate})
                                </span>
                              )}
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#CBD5E1] text-[#475569]">
                                {rs}
                              </span>
                            </div>
                            <div className="text-xs text-[#475569]">
                              {item.id} &bull; {item.junction_name} &bull; {item.mv_act_section}
                            </div>
                            {item.appeal_reason && (
                              <div className="text-xs bg-blue-50 border border-blue-200 text-blue-900 rounded-lg p-2.5">
                                <strong>Citizen 24h Emergency Explanation:</strong> {item.appeal_reason}
                                {item.appeal_proof && <div className="font-mono text-[11px] mt-0.5">Proof: {item.appeal_proof}</div>}
                              </div>
                            )}
                          </div>
                          <span className="font-mono font-extrabold text-lg text-red-700 shrink-0">₹{item.fine_inr}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                          <input
                            type="text"
                            value={remarksMap[item.id] || ''}
                            onChange={(e) => setRemarksMap((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            placeholder="Circle Inspector remarks (optional)..."
                            className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A]"
                          />
                          <button
                            type="button"
                            disabled={reviewingId === item.id}
                            onClick={() => handleCiDecision(item.id, 'APPROVE')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Approve &amp; Issue
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === item.id}
                            onClick={() => handleCiDecision(item.id, 'HOLD')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Hold (24h)
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === item.id}
                            onClick={() => handleCiDecision(item.id, 'WAIVE')}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Waive (Emergency)
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <CameraIntelligencePanel canApproveSignals={false} />
          </div>
        )}

        {section === 'profile' && <SharedProfilePanel />}
      </div>
    </PortalShell>
  );
};
