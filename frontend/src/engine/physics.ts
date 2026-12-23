/**
 * Shared Vehicle Kinematics, Stopping Distance Physics, Green-Wave Optimizer & e-Challan Rule Evaluator.
 * Single Source of Truth shared across 3D Simulator, Cockpit HMI, and Vision Studio.
 */

export type RoadSurfaceCondition = 'dry' | 'wet' | 'night';

export interface SurfacePhysicsProfile {
  condition: RoadSurfaceCondition;
  label: string;
  mu: number;
  reactionTimeSec: number;
}

export const SURFACE_PROFILES: Record<RoadSurfaceCondition, SurfacePhysicsProfile> = {
  dry: {
    condition: 'dry',
    label: 'Dry Asphalt',
    mu: 0.78,
    reactionTimeSec: 0.85,
  },
  wet: {
    condition: 'wet',
    label: 'Wet / Monsoon',
    mu: 0.45,
    reactionTimeSec: 1.0,
  },
  night: {
    condition: 'night',
    label: 'Night / Low Visibility',
    mu: 0.62,
    reactionTimeSec: 1.2,
  },
};

const GRAVITY_MS2 = 9.81;

/**
 * Computes total safe stopping distance in meters:
 * d_stop = v * t_react + v^2 / (2 * mu * g)
 */
export function computeStoppingDistance(
  speedKmh: number,
  condition: RoadSurfaceCondition = 'dry'
): {
  totalMeters: number;
  reactionMeters: number;
  brakingMeters: number;
  mu: number;
  reactionTimeSec: number;
} {
  const profile = SURFACE_PROFILES[condition] || SURFACE_PROFILES.dry;
  const vMs = Math.max(0, speedKmh) / 3.6;
  const reactionMeters = vMs * profile.reactionTimeSec;
  const brakingMeters = (vMs * vMs) / (2 * profile.mu * GRAVITY_MS2);
  const totalMeters = reactionMeters + brakingMeters;

  return {
    totalMeters: Number(totalMeters.toFixed(1)),
    reactionMeters: Number(reactionMeters.toFixed(1)),
    brakingMeters: Number(brakingMeters.toFixed(1)),
    mu: profile.mu,
    reactionTimeSec: profile.reactionTimeSec,
  };
}

/**
 * Green-Wave Speed Optimizer: v_opt = d / t_remaining (converted to km/h),
 * clamped within safe corridor limits.
 */
export function computeGreenWaveSpeed(
  distanceM: number,
  timeRemainingSec: number,
  speedLimitKmh: number,
  minCruiseKmh: number = 18
): number {
  if (distanceM <= 2) return Math.min(speedLimitKmh, 40);
  if (timeRemainingSec <= 0.5) return speedLimitKmh;
  const rawKmh = (distanceM / timeRemainingSec) * 3.6;
  return Math.round(Math.max(minCruiseKmh, Math.min(speedLimitKmh, rawKmh)));
}

export type ChallanViolationType = 'OVERSPEED' | 'SIGNAL_JUMP' | 'AMBULANCE_BLOCK';

export interface ChallanEvent {
  challanId: string;
  violationType: ChallanViolationType;
  label: string;
  fineInr: number;
  detail: string;
  timestamp: number;
  vehicleId: string;
  locationName: string;
}

let challanSeq = 1042;

/** Evaluates whether current vehicle telemetry triggers an automated e-Challan violation. */
export function evaluateChallanViolation(params: {
  vehicleId: string;
  speedKmh: number;
  speedLimitKmh: number;
  signalPhase?: 'GREEN' | 'AMBER' | 'RED';
  crossedStopLine?: boolean;
  blockingAmbulance?: boolean;
  locationName: string;
}): ChallanEvent | null {
  const {
    vehicleId,
    speedKmh,
    speedLimitKmh,
    signalPhase,
    crossedStopLine,
    blockingAmbulance,
    locationName,
  } = params;

  if (blockingAmbulance) {
    challanSeq += 1;
    return {
      challanId: `TS-HYD-2026-${challanSeq}`,
      violationType: 'AMBULANCE_BLOCK',
      label: 'EVP CORRIDOR OBSTRUCTION',
      fineInr: 10000,
      detail: 'Failed to yield lane to 108 Emergency Ambulance',
      timestamp: Date.now(),
      vehicleId,
      locationName,
    };
  }

  if (crossedStopLine && signalPhase === 'RED') {
    challanSeq += 1;
    return {
      challanId: `TS-HYD-2026-${challanSeq}`,
      violationType: 'SIGNAL_JUMP',
      label: 'RED SIGNAL JUMP',
      fineInr: 1000,
      detail: `Crossed stop line during RED phase at ${Math.round(speedKmh)} km/h`,
      timestamp: Date.now(),
      vehicleId,
      locationName,
    };
  }

  const excess = Math.round(speedKmh - speedLimitKmh);
  if (excess >= 8) {
    challanSeq += 1;
    return {
      challanId: `TS-HYD-2026-${challanSeq}`,
      violationType: 'OVERSPEED',
      label: `OVERSPEED +${excess} KM/H`,
      fineInr: excess >= 20 ? 2000 : 1000,
      detail: `Recorded ${Math.round(speedKmh)} km/h in ${speedLimitKmh} km/h zone`,
      timestamp: Date.now(),
      vehicleId,
      locationName,
    };
  }

  return null;
}

/**
 * Generates plain-English actionable driver advisory text from ego speed and sign telemetry.
 */
export function generateDriverAdvisoryText(params: {
  signName: string;
  signCode: string;
  targetSpeedKmh: number | null;
  egoSpeedKmh: number;
  condition?: RoadSurfaceCondition;
}): string {
  const { signName, signCode, targetSpeedKmh, egoSpeedKmh, condition = 'dry' } = params;
  const profile = SURFACE_PROFILES[condition] || SURFACE_PROFILES.dry;
  const stopInfo = computeStoppingDistance(egoSpeedKmh, condition);

  if (signCode.includes('STOP')) {
    return `Mandatory full stop detected (${signName}). Begin smooth braking immediately; required safe stopping distance is ${stopInfo.totalMeters} m on ${profile.label.toLowerCase()}. Hold for 3 seconds at stop line.`;
  }

  if (signCode.includes('TRAFFIC_SIGNAL')) {
    return `Traffic signal control ahead. Prepare to decelerate smoothly; required safe stopping distance at ${Math.round(egoSpeedKmh)} km/h is ${stopInfo.totalMeters} m on ${profile.label.toLowerCase()}.`;
  }

  if (targetSpeedKmh !== null && targetSpeedKmh > 0) {
    const excess = Math.round(egoSpeedKmh - targetSpeedKmh);
    if (excess > 0) {
      return `Current speed ${Math.round(egoSpeedKmh)} km/h exceeds detected ${targetSpeedKmh} km/h limit by +${excess} km/h. Begin smooth deceleration now; required safe stopping distance is ${stopInfo.totalMeters} m on ${profile.label.toLowerCase()}.`;
    }
    return `Current speed ${Math.round(egoSpeedKmh)} km/h is compliant with the detected ${targetSpeedKmh} km/h limit (${signName}). Maintain steady cruise; safe stopping distance is ${stopInfo.totalMeters} m.`;
  }

  return `${signName} detected ahead. Maintain situational awareness and keep ${stopInfo.totalMeters} m safe braking clearance on ${profile.label.toLowerCase()}.`;
}
