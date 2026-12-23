/**
 * 5-State Road Event Engine:
 * DISCOVERED -> APPROACHING -> ACTIVE -> PASSED -> COMPLETED
 * Uses signed along-track distance and heading alignment.
 */

import { calculateAlongTrackDistance, isHeadingAligned } from './geospatial';

export type RoadEventLifecycleState =
  | 'DISCOVERED'
  | 'APPROACHING'
  | 'ACTIVE'
  | 'PASSED'
  | 'COMPLETED';

export interface SpatialRoadEvent {
  eventId: string;
  eventType: string;
  name: string;
  value: number | null;
  unit: string | null;
  latitude: number;
  longitude: number;
  heading: number;
  activationDistanceM: number;
  triggerDistanceM: number;
  expiryDistanceM: number;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  confidence: number;
  source: 'SIMULATED_RIU' | 'CAMERA_CV' | 'FUSED_V2X';
}

export interface TrackedRoadEvent extends SpatialRoadEvent {
  state: RoadEventLifecycleState;
  alongTrackM: number;
  directDistM: number;
}

/**
 * Evaluates a single spatial event relative to ego vehicle position & heading.
 */
export function evaluateRoadEventState(
  event: SpatialRoadEvent,
  vehLat: number,
  vehLon: number,
  vehHeading: number,
  previousState?: RoadEventLifecycleState,
  headingToleranceDeg: number = 30.0
): TrackedRoadEvent | null {
  if (!isHeadingAligned(vehHeading, event.heading, headingToleranceDeg)) {
    return null;
  }

  const { alongTrackM, directDistM } = calculateAlongTrackDistance(
    vehLat,
    vehLon,
    vehHeading,
    event.latitude,
    event.longitude
  );

  let state: RoadEventLifecycleState = previousState || 'DISCOVERED';

  if (alongTrackM > event.activationDistanceM) {
    state = 'DISCOVERED';
  } else if (alongTrackM > event.triggerDistanceM) {
    state = 'APPROACHING';
  } else if (alongTrackM >= -5.0) {
    state = 'ACTIVE';
  } else if (alongTrackM >= -event.expiryDistanceM) {
    state = 'PASSED';
  } else {
    state = 'COMPLETED';
  }

  return {
    ...event,
    state,
    alongTrackM: Number(alongTrackM.toFixed(1)),
    directDistM: Number(directDistM.toFixed(1)),
  };
}

/**
 * Evaluates a 1D corridor distance-based sign state (used in 3D Driving Simulator).
 * deltaM = signDistanceM - vehicleDistanceM (positive = ahead, negative = passed).
 */
export function evaluateCorridorSignState(
  deltaM: number,
  activationDistanceM: number = 220,
  triggerDistanceM: number = 45,
  expiryDistanceM: number = 50
): RoadEventLifecycleState {
  if (deltaM > activationDistanceM) return 'DISCOVERED';
  if (deltaM > triggerDistanceM) return 'APPROACHING';
  if (deltaM >= -5) return 'ACTIVE';
  if (deltaM >= -expiryDistanceM) return 'PASSED';
  return 'COMPLETED';
}
