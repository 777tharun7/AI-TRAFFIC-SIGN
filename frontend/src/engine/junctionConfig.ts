/**
 * Hyderabad 4-Way AI Junction Digital Twin Configuration
 * Flagship: Cyber Towers X Road (HITEC City, Madhapur, 500081)
 * Secondary: Jubilee Hills Check Post (Construction Advisory Mode)
 */

export type JunctionArmId = 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';

export type VehicleCategory = 'TWO_WHEELER' | 'CAR' | 'AUTO' | 'TRUCK' | 'BUS';

export interface JunctionArmConfig {
  id: JunctionArmId;
  name: string;
  approachLabel: string;
  incomingHeadingDeg: number; // 180=N->S, 0=S->N, 270=E->W, 90=W->E
  speedLimitKmh: number;
  serviceLaneLimitKmh: number;
  sideConnectorLimitKmh: number;
  ircSignLabel: string;
  saturationFlowPcuPerHr: number;
}

export interface TelanganaChallanRule {
  code: 'OVERSPEED' | 'WRONG_SIDE' | 'TRIPLE_RIDING' | 'MOBILE_DRIVING' | 'DANGEROUS_DRIVING' | 'STOP_LINE' | 'NO_HELMET';
  label: string;
  fineInr: number;
  mvActSection: string;
}

export interface JunctionPresetConfig {
  id: 'hyd-cyber-towers' | 'hyd-jubilee-checkpost';
  name: string;
  locality: string;
  pincode: string;
  center: { lat: number; lng: number };
  constructionMode: boolean;
  advisoryNote: string;
  arms: Record<JunctionArmId, JunctionArmConfig>;
  vehicleSpawnWeights: Record<VehicleCategory, number>;
  platePool: string[];
}

export const TELANGANA_CHALLAN_RULES: Record<TelanganaChallanRule['code'], TelanganaChallanRule> = {
  OVERSPEED: {
    code: 'OVERSPEED',
    label: 'Over-Speeding',
    fineInr: 1400,
    mvActSection: 'M.V. Act 183, 184',
  },
  WRONG_SIDE: {
    code: 'WRONG_SIDE',
    label: 'Wrong-Side Driving',
    fineInr: 1100,
    mvActSection: 'M.V. Act 119/177',
  },
  TRIPLE_RIDING: {
    code: 'TRIPLE_RIDING',
    label: 'Triple Riding',
    fineInr: 1200,
    mvActSection: 'M.V. Act 128/177, 184',
  },
  MOBILE_DRIVING: {
    code: 'MOBILE_DRIVING',
    label: 'Mobile While Driving',
    fineInr: 1000,
    mvActSection: 'M.V. Act 184(a)',
  },
  DANGEROUS_DRIVING: {
    code: 'DANGEROUS_DRIVING',
    label: 'Dangerous / Rash Driving',
    fineInr: 1000,
    mvActSection: 'M.V. Act 184(b)',
  },
  STOP_LINE: {
    code: 'STOP_LINE',
    label: 'Stop-Line / Lane Violation',
    fineInr: 200,
    mvActSection: 'Sec 177 M.V. Act',
  },
  NO_HELMET: {
    code: 'NO_HELMET',
    label: 'No Helmet',
    fineInr: 200,
    mvActSection: 'M.V. Act 129/177',
  },
};

export const PCU_WEIGHTS: Record<VehicleCategory, number> = {
  TWO_WHEELER: 0.5,
  AUTO: 0.8,
  CAR: 1.0,
  BUS: 3.0,
  TRUCK: 3.0,
};

export const JUNCTION_PRESETS: Record<JunctionPresetConfig['id'], JunctionPresetConfig> = {
  'hyd-cyber-towers': {
    id: 'hyd-cyber-towers',
    name: 'Cyber Towers X Road',
    locality: 'HITEC City, Madhapur, Hyderabad',
    pincode: '500081',
    center: { lat: 17.44887, lng: 78.38103 },
    constructionMode: false,
    advisoryNote: 'Telangana GO No. 27 (2022): 60 km/h arterial, 50 km/h connector, 30 km/h service turn-in.',
    arms: {
      NORTH: {
        id: 'NORTH',
        name: 'Kukatpally Approach',
        approachLabel: 'North (Kukatpally)',
        incomingHeadingDeg: 180,
        speedLimitKmh: 60,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 50,
        ircSignLabel: 'Speed Limit 60 km/h (IRC-67)',
        saturationFlowPcuPerHr: 3600,
      },
      SOUTH: {
        id: 'SOUTH',
        name: 'Raheja Mindspace Approach',
        approachLabel: 'South (Mindspace)',
        incomingHeadingDeg: 0,
        speedLimitKmh: 60,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 50,
        ircSignLabel: 'Pedestrian Crossing & 60 km/h',
        saturationFlowPcuPerHr: 3600,
      },
      EAST: {
        id: 'EAST',
        name: 'Madhapur Approach',
        approachLabel: 'East (Madhapur)',
        incomingHeadingDeg: 270,
        speedLimitKmh: 60,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 50,
        ircSignLabel: 'No U-Turn / Signal Ahead',
        saturationFlowPcuPerHr: 3400,
      },
      WEST: {
        id: 'WEST',
        name: 'Kondapur Approach',
        approachLabel: 'West (Kondapur)',
        incomingHeadingDeg: 90,
        speedLimitKmh: 60,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 50,
        ircSignLabel: 'Compulsory Left Slip / 60 km/h',
        saturationFlowPcuPerHr: 3400,
      },
    },
    // Cyberabad Q3 2026 mixed-vehicle spawn weights
    vehicleSpawnWeights: {
      TWO_WHEELER: 0.43,
      CAR: 0.33,
      AUTO: 0.13,
      TRUCK: 0.03,
      BUS: 0.02,
    },
    // ~80% current TG07/TG09/TG13 + ~20% legacy TS07/TS09
    platePool: [
      'TG09EA4412', 'TG09FB8821', 'TG07CH1094', 'TG07DK5520',
      'TG13AB3319', 'TG09GH7741', 'TG07JK2048', 'TG13CD9102',
      'TS09EV4412', 'TS07UA6183',
    ],
  },
  'hyd-jubilee-checkpost': {
    id: 'hyd-jubilee-checkpost',
    name: 'Jubilee Hills Check Post',
    locality: 'Jubilee Hills, Hyderabad',
    pincode: '500033',
    center: { lat: 17.4274, lng: 78.4137 },
    constructionMode: true,
    advisoryNote: 'Active Metro/Flyover Construction Zone: 30–40 km/h advisory speed enforced across all 4 arms.',
    arms: {
      NORTH: {
        id: 'NORTH',
        name: 'Yousufguda Approach',
        approachLabel: 'North (Yousufguda)',
        incomingHeadingDeg: 180,
        speedLimitKmh: 35,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 35,
        ircSignLabel: 'Road Work Ahead • 35 km/h',
        saturationFlowPcuPerHr: 2800,
      },
      SOUTH: {
        id: 'SOUTH',
        name: 'Road No. 45 Approach',
        approachLabel: 'South (Road No. 45)',
        incomingHeadingDeg: 0,
        speedLimitKmh: 40,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 40,
        ircSignLabel: 'Men at Work • 40 km/h',
        saturationFlowPcuPerHr: 2900,
      },
      EAST: {
        id: 'EAST',
        name: 'KBR Park Entrance',
        approachLabel: 'East (KBR Park)',
        incomingHeadingDeg: 270,
        speedLimitKmh: 30,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 30,
        ircSignLabel: 'Pedestrian / Jogger Zone • 30 km/h',
        saturationFlowPcuPerHr: 2600,
      },
      WEST: {
        id: 'WEST',
        name: 'Road No. 36 Approach',
        approachLabel: 'West (Road No. 36)',
        incomingHeadingDeg: 90,
        speedLimitKmh: 40,
        serviceLaneLimitKmh: 30,
        sideConnectorLimitKmh: 40,
        ircSignLabel: 'Speed Limit 40 km/h (Work Zone)',
        saturationFlowPcuPerHr: 2800,
      },
    },
    vehicleSpawnWeights: {
      TWO_WHEELER: 0.40,
      CAR: 0.38,
      AUTO: 0.14,
      TRUCK: 0.04,
      BUS: 0.04,
    },
    platePool: [
      'TG09AB1120', 'TG09CD4509', 'TG13EF7821', 'TG07GH3301',
      'TS09EX9912', 'TS07FK2245',
    ],
  },
};

export function pickRandomPlate(preset: JunctionPresetConfig): string {
  const idx = Math.floor(Math.random() * preset.platePool.length);
  return preset.platePool[idx] || 'TG09EA4412';
}

export function pickWeightedVehicleCategory(weights: Record<VehicleCategory, number>): VehicleCategory {
  const entries = Object.entries(weights) as [VehicleCategory, number][];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [cat, w] of entries) {
    r -= w;
    if (r <= 0) return cat;
  }
  return 'CAR';
}
