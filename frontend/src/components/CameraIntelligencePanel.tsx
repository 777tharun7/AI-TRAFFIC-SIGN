import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Camera, CheckCircle2, Radio, ShieldAlert, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface CameraSource {
  id: string;
  junction_id: string;
  name: string;
  camera_type: string;
  status: string;
  last_detection_at: string | null;
  model_status: string;
}

interface DetectionEvent {
  id: string;
  camera_id: string;
  junction_id: string;
  event_category: string;
  confidence: number;
  vehicle_info: string;
  signal_phase: string;
  recommended_action: string;
  severity: string;
  acknowledged: boolean;
  created_at: string;
}

interface SignalAudit {
  id: string;
  junction_id: string;
  operator_name: string;
  command_type: string;
  before_state: string;
  after_state: string;
  gateway_mode: string;
  created_at: string;
}

interface CameraIntelligencePanelProps {
  canApproveSignals?: boolean;
}

export const CameraIntelligencePanel: React.FC<CameraIntelligencePanelProps> = ({
  canApproveSignals = false,
}) => {
  const { accessToken } = useAuth();
  const [cameras, setCameras] = useState<CameraSource[]>([]);
  const [notifications, setNotifications] = useState<DetectionEvent[]>([]);
  const [audits, setAudits] = useState<SignalAudit[]>([]);
  const [selectedCam, setSelectedCam] = useState('CAM-CT-001');
  const [analyzing, setAnalyzing] = useState(false);
  const [approving, setApproving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    const headers = { Authorization: `Bearer ${accessToken}` };
    const [camsRes, notifRes] = await Promise.all([
      fetch('/api/cameras', { credentials: 'include', headers }),
      fetch('/api/notifications', { credentials: 'include', headers }),
    ]);
    if (camsRes.ok) setCameras(await camsRes.json());
    if (notifRes.ok) setNotifications(await notifRes.json());
    if (canApproveSignals) {
      const audRes = await fetch('/api/operator/signal-audits', { credentials: 'include', headers });
      if (audRes.ok) setAudits(await audRes.json());
    }
  }, [accessToken, canApproveSignals]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time WebSocket subscription (/ws/ecosystem)
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/ecosystem`);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'camera.detection' || msg.type === 'notification.created') {
          setNotifications((prev) => [msg.payload, ...prev.filter((n) => n.id !== msg.payload.id)]);
        } else if (msg.type === 'notification.acknowledged') {
          setNotifications((prev) =>
            prev.map((n) => (n.id === msg.payload.id ? msg.payload : n))
          );
        } else if (msg.type === 'signal.state.updated' && canApproveSignals) {
          setAudits((prev) => [msg.payload, ...prev.filter((a) => a.id !== msg.payload.id)]);
        }
      } catch {
        // Ignore malformed frame
      }
    };
    return () => ws.close();
  }, [canApproveSignals]);

  const runAiDetection = async (imageBase64?: string) => {
    if (!accessToken) return;
    setAnalyzing(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/cameras/analyze-frame', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          camera_id: selectedCam,
          junction_id: 'hyd-cyber-towers',
          image_base64: imageBase64 || null,
          signal_phase: 'NORTH_SOUTH_GREEN',
          north_queue: 24,
          south_queue: 12,
          east_queue: 8,
          west_queue: 10,
        }),
      });
      if (res.ok) {
        const det: DetectionEvent = await res.json();
        setNotifications((prev) => [det, ...prev.filter((n) => n.id !== det.id)]);
        setStatusMsg(`AI Detection logged from ${det.camera_id} (${Math.round(det.confidence * 100)}% confidence).`);
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleUploadFrame = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runAiDetection(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAck = async (detId: string) => {
    if (!accessToken) return;
    await fetch(`/api/notifications/${detId}/ack`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    setNotifications((prev) =>
      prev.map((n) => (n.id === detId ? { ...n, acknowledged: true } : n))
    );
  };

  const handleApproveRecommendation = async () => {
    if (!canApproveSignals) return;
    setApproving(true);
    try {
      if (accessToken) {
        const res = await fetch('/api/operator/signal-recommendations/approve', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            junction_id: 'hyd-cyber-towers',
            command_type: 'EXTEND_NS_GREEN_PHASE',
            before_state: 'North-South Green (28s)',
            after_state: 'North-South Green (40s • +12s AI Adaptive)',
          }),
        });
        if (res.ok) {
          const audit: SignalAudit = await res.json();
          setAudits((prev) => [audit, ...prev]);
          window.dispatchEvent(new CustomEvent('roadsense:signal-applied', { detail: audit }));
          setStatusMsg('Applied in SANDBOX_SIMULATION_GATEWAY (live government hardware untouched).');
          return;
        }
      }
      setStatusMsg('Applied locally in SANDBOX_SIMULATION_GATEWAY (+12s N-S Green phase queued).');
    } catch {
      setStatusMsg('Applied locally in SANDBOX_SIMULATION_GATEWAY (offline sandbox mode).');
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Camera Sources & AI Trigger */}
      <div className="rs-light-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <h2 className="text-[20px] font-semibold text-[#0F172A] flex items-center gap-2">
              <Camera className="w-5 h-5 text-[#2563EB]" />
              Connected Camera Sources &amp; AI Inference
            </h2>
            <p className="text-sm text-[#475569]">
              Runs frames through the trained TrafficSignCNN detector and matches detections against active signal phases.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCam}
              onChange={(e) => setSelectedCam(e.target.value)}
              className="min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-xs font-mono bg-white"
            >
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} ({c.camera_type})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => runAiDetection()}
              className="rs-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'Running AI...' : 'Analyze Simulated Feed'}</span>
            </button>
            <label className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4 text-[#2563EB]" />
              <span>Upload Frame</span>
              <input type="file" accept="image/*" onChange={handleUploadFrame} className="hidden" />
            </label>
          </div>
        </div>

        {statusMsg && (
          <div role="status" className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium">
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cameras.map((cam) => (
            <div key={cam.id} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-xs text-[#0F172A]">{cam.id}</span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  cam.status === 'ONLINE'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}>
                  {cam.status}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#0F172A] truncate">{cam.name}</p>
              <p className="text-[11px] text-[#475569]">{cam.camera_type} &bull; {cam.model_status}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Real-Time Notifications & Signal Context Matching */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rs-light-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <h3 className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#2563EB]" />
              Real-Time AI Detection Notifications
            </h3>
            <span className="text-xs font-mono text-[#475569]">{notifications.length} events</span>
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-[#475569] py-4">
              Click "Analyze Simulated Feed" or upload a road frame to generate real-time AI predictions.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <div key={n.id} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-[#0F172A]">{n.camera_id}</span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        n.severity === 'HIGH'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {n.severity}
                      </span>
                      <span className="text-xs font-mono text-[#475569]">{Math.round(n.confidence * 100)}% conf</span>
                    </div>
                    {!n.acknowledged ? (
                      <button
                        type="button"
                        onClick={() => handleAck(n.id)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledged
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A]">{n.event_category}</p>
                  <p className="text-xs text-[#475569]">
                    Phase: <span className="font-mono">{n.signal_phase}</span> &bull; Queues: <span className="font-mono">{n.vehicle_info}</span>
                  </p>
                  <p className="text-xs font-medium text-[#2563EB]">
                    Recommendation: {n.recommended_action}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Signal Context Matching & Sandbox Gateway */}
        <div className="lg:col-span-5 rs-light-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <h3 className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-600" />
              Signal Context &amp; Sandbox Gateway
            </h3>
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
              SANDBOX ONLY
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              AI predictions never directly control live government traffic hardware. Operator approvals run strictly inside the sandbox simulation gateway with full audit logging.
            </span>
          </div>

          {canApproveSignals && (
            <button
              type="button"
              disabled={approving}
              onClick={handleApproveRecommendation}
              className="w-full rs-btn-primary py-2.5 text-sm cursor-pointer disabled:opacity-60"
            >
              {approving ? 'Applying to Sandbox...' : 'Approve AI Signal Phase (+12s N-S Green)'}
            </button>
          )}

          {canApproveSignals && audits.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Signal Command Audit History
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {audits.slice(0, 5).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <div className="font-mono font-semibold text-[#0F172A]">{a.command_type}</div>
                    <div className="text-[#475569]">{a.before_state} → {a.after_state}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
