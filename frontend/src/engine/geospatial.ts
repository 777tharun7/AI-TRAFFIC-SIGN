/**
 * Geospatial Mathematics & Map Matching Engine for RoadSense AI.
 * Exact TypeScript mirror of backend/services/geospatial.py.
 */

const EARTH_RADIUS_METERS = 6371000.0;

const toRadians = (deg: number) => (deg * Math.PI) / 180.0;
const toDegrees = (rad: number) => (rad * 180.0) / Math.PI;

/** Calculates great-circle distance between two GPS coordinates in meters. */
export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const deltaPhi = toRadians(lat2 - lat1);
  const deltaLambda = toRadians(lon2 - lon1);

  const a =
    Math.sin(deltaPhi / 2.0) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2.0) ** 2;
  const c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
  return EARTH_RADIUS_METERS * c;
}

/** Calculates forward bearing from point 1 to point 2 in degrees [0, 360). */
export function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const deltaLambda = toRadians(lon2 - lon1);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const bearingRad = Math.atan2(y, x);
  return (toDegrees(bearingRad) + 360.0) % 360.0;
}

/** Returns absolute minimal difference between two angles in degrees [0, 180]. */
export function angularDifference(angle1: number, angle2: number): number {
  const diff = Math.abs(angle1 - angle2) % 360.0;
  return diff > 180.0 ? 360.0 - diff : diff;
}

/** Validates whether the vehicle is traveling in the applicable direction of the event. */
export function isHeadingAligned(
  vehicleHeading: number,
  eventDirection: number,
  tolerance: number = 30.0
): boolean {
  return angularDifference(vehicleHeading, eventDirection) <= tolerance;
}

/**
 * Calculates signed along-track distance and direct distance in meters.
 * alongTrackM > 0: Target is ahead of vehicle in travel trajectory.
 * alongTrackM < 0: Vehicle has passed the trigger line of target.
 */
export function calculateAlongTrackDistance(
  vehLat: number,
  vehLon: number,
  vehHeading: number,
  targetLat: number,
  targetLon: number
): { alongTrackM: number; directDistM: number } {
  const directDistM = haversineDistance(vehLat, vehLon, targetLat, targetLon);
  if (directDistM < 0.5) {
    return { alongTrackM: 0.0, directDistM };
  }

  const bearingToTarget = calculateBearing(vehLat, vehLon, targetLat, targetLon);
  const relAngle = toRadians(bearingToTarget - vehHeading);
  const alongTrackM = directDistM * Math.cos(relAngle);
  return { alongTrackM, directDistM };
}
