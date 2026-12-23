import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { evaluateCorridorSignState } from '../engine/roadEventEngine';
import { AdaptiveJunctionSnapshot } from '../engine/adaptiveSignalEngine';
import { JunctionArmId, JunctionPresetConfig } from '../engine/junctionConfig';
import { VehicleModel3D, PersonalizedVehicleSpec } from './VehicleModels3D';

export interface SimTrafficCar {
  id: string;
  dist: number;
  lane: number;
  visualLane: number;
  speed: number;
  color: string;
  type: string;
}

export interface Corridor3DSimState {
  isRunning: boolean;
  simTime: number;
  carDist: number;
  carSpeed: number;
  carVisualX: number;
  steeringAngle: number;
  isBraking: boolean;
  ambulanceActive: boolean;
  ambDist: number;
  ambLane: number;
  traffic: SimTrafficCar[];
}

export interface Corridor3DSignal {
  dist: number;
  cycle: number;
  greenSec: number;
  name: string;
}

export interface Corridor3DZone {
  start: number;
  end: number;
  limit: number;
  name: string;
}

export interface Corridor3DChallan {
  id: string;
  type: string;
  fine: number;
  plate?: string;
  mvAct?: string;
}

export type JunctionCameraPreset =
  | 'OVERVIEW_45'
  | 'TOP_DOWN'
  | 'COCKPIT_APPROACH'
  | 'ANPR_GANTRY'
  | 'AMBULANCE_EVP';

interface Corridor3DSceneProps {
  layout?: '2WAY_ROAD' | '4WAY_JUNCTION' | 'LINEAR_CORRIDOR';
  cameraPreset?: JunctionCameraPreset;
  junctionPreset?: JunctionPresetConfig;
  junctionSnapshot?: AdaptiveJunctionSnapshot;
  personalizedVehicle?: PersonalizedVehicleSpec | null;
  simRef: React.MutableRefObject<Corridor3DSimState>;
  signals: Corridor3DSignal[];
  zones: Corridor3DZone[];
  weather: 'clear' | 'night' | 'rain';
  cameraPerspective: '3d_chase' | 'top_down';
  activeChallan: Corridor3DChallan | null;
  ambulanceIncoming: boolean;
}

const LANE_WIDTH = 3.6;
const laneToX = (lane: number) => (lane - 1) * LANE_WIDTH;

/** 3D Roadside Traffic Sign Pole with V2X Geofence Ring */
const TrafficSignPole3D: React.FC<{
  dist: number;
  label: string;
  kind: 'speed' | 'stop' | 'warning';
  simRef: React.MutableRefObject<Corridor3DSimState>;
}> = ({ dist, label, kind, simRef }) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ringMeshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const zRel = -(dist - simRef.current.carDist);
    groupRef.current.position.z = zRel;
    groupRef.current.visible = zRel > -160 && zRel < 45;

    const deltaM = dist - simRef.current.carDist;
    const state = evaluateCorridorSignState(deltaM);
    if (ringMatRef.current) {
      if (state === 'DISCOVERED') ringMatRef.current.color.set('#38bdf8');
      else if (state === 'APPROACHING') ringMatRef.current.color.set('#f59e0b');
      else if (state === 'ACTIVE') ringMatRef.current.color.set(kind === 'stop' ? '#ef4444' : '#10b981');
      else ringMatRef.current.color.set('#64748b');
    }
    if (ringMeshRef.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 4) * 0.08;
      ringMeshRef.current.scale.set(s, s, 1);
    }
  });

  const signColor = kind === 'stop' ? '#dc2626' : kind === 'warning' ? '#f59e0b' : '#f8fafc';

  return (
    <group ref={groupRef} position={[6.4, 0, -dist]}>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.1, 4.4, 12]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
      </mesh>
      {kind === 'stop' ? (
        <mesh position={[0, 4.1, 0]} rotation={[0, 0, Math.PI / 8]}>
          <cylinderGeometry args={[0.75, 0.75, 0.08, 8]} />
          <meshStandardMaterial color="#dc2626" roughness={0.35} />
        </mesh>
      ) : kind === 'warning' ? (
        <mesh position={[0, 4.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.78, 0.78, 0.08, 3]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.35} />
        </mesh>
      ) : (
        <group position={[0, 4.1, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.72, 0.72, 0.08, 24]} />
            <meshStandardMaterial color="#dc2626" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.54, 0.54, 0.08, 24]} />
            <meshStandardMaterial color={signColor} roughness={0.2} />
          </mesh>
        </group>
      )}
      <mesh ref={ringMeshRef} position={[-6.4, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.6, 5.1, 40]} />
        <meshBasicMaterial ref={ringMatRef} color="#38bdf8" transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
      <Html position={[0, 5.2, 0]} center distanceFactor={28}>
        <div className="px-2 py-0.5 rounded bg-slate-900/90 text-white text-[10px] font-mono font-bold whitespace-nowrap border border-white/20 shadow">
          {label}
        </div>
      </Html>
    </group>
  );
};

/** Corner RSU / V2X Smart Mast + Cantilever Traffic Signal + ANPR Pod */
const CornerSmartMast3D: React.FC<{
  armId: JunctionArmId;
  position: [number, number, number];
  rotationY: number;
  aspect: 'GREEN' | 'AMBER' | 'RED' | 'ALL_RED' | 'EVP_GREEN';
  countdownSec: number;
  ircSignLabel: string;
}> = ({ armId, position, rotationY, aspect, countdownSec, ircSignLabel }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ringRef.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 3.5) * 0.14;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
  });

  const isGreen = aspect === 'GREEN' || aspect === 'EVP_GREEN';
  const isAmber = aspect === 'AMBER';
  const isRed = aspect === 'RED' || aspect === 'ALL_RED';
  const ringColor = aspect === 'EVP_GREEN' ? '#38bdf8' : isGreen ? '#10b981' : isAmber ? '#f59e0b' : '#ef4444';

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Vertical Smart Mast */}
      <mesh position={[0, 3.4, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.18, 6.8, 12]} />
        <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Cantilever Arm */}
      <mesh position={[3.2, 6.2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.12, 6.6, 10]} />
        <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Signal Head */}
      <mesh position={[4.6, 5.7, 0]}>
        <boxGeometry args={[0.65, 1.7, 0.45]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} />
      </mesh>
      <mesh position={[4.6, 6.2, 0.24]}>
        <sphereGeometry args={[0.18, 14, 14]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={isRed ? 3.0 : 0.08} />
      </mesh>
      <mesh position={[4.6, 5.7, 0.24]}>
        <sphereGeometry args={[0.18, 14, 14]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={isAmber ? 3.0 : 0.08} />
      </mesh>
      <mesh position={[4.6, 5.2, 0.24]}>
        <sphereGeometry args={[0.18, 14, 14]} />
        <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={isGreen ? 3.0 : 0.08} />
      </mesh>

      {/* ANPR Enforcement Camera Pod */}
      <mesh position={[2.2, 6.45, 0.25]}>
        <boxGeometry args={[0.42, 0.3, 0.65]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.25} />
      </mesh>

      {/* Pulsing V2X RSU Ground Ring */}
      <mesh ref={ringRef} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.2, 2.55, 32]} />
        <meshBasicMaterial color={ringColor} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>

      {/* Countdown & IRC Sign Badge */}
      <Html position={[4.6, 7.2, 0]} center distanceFactor={36} zIndexRange={[1, 8]}>
        <div className="px-2 py-1 rounded-lg bg-slate-950/90 text-white text-[10px] font-mono font-bold whitespace-nowrap border border-white/20 shadow-lg flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              aspect === 'EVP_GREEN'
                ? 'bg-sky-400 animate-ping'
                : isGreen
                ? 'bg-emerald-400'
                : isAmber
                ? 'bg-amber-400'
                : 'bg-red-500'
            }`}
          />
          <span>{armId}</span>
          <span className="text-slate-300 tabular-nums">{countdownSec}s</span>
        </div>
      </Html>

      {/* IRC-67 Roadside Sign Plaque */}
      <group position={[-1.4, 0, 6.5]}>
        <mesh position={[0, 1.8, 0]}>
          <cylinderGeometry args={[0.06, 0.07, 3.6, 10]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} />
        </mesh>
        <mesh position={[0, 3.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.55, 0.55, 0.07, 20]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
        <mesh position={[0, 3.3, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.42, 0.42, 0.07, 20]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <Html position={[0, 4.2, 0]} center distanceFactor={40}>
          <div className="px-1.5 py-0.5 rounded bg-slate-900/85 text-slate-100 text-[9px] font-mono whitespace-nowrap border border-slate-700">
            {ircSignLabel}
          </div>
        </Html>
      </group>
    </group>
  );
};

/** 4-Way Hyderabad Cyber Towers X Road Intersection World */
const FourWayJunctionWorld: React.FC<{
  cameraPreset: JunctionCameraPreset;
  junctionPreset?: JunctionPresetConfig;
  junctionSnapshot?: AdaptiveJunctionSnapshot;
  personalizedVehicle?: PersonalizedVehicleSpec | null;
  simRef: React.MutableRefObject<Corridor3DSimState>;
  weather: 'clear' | 'night' | 'rain';
  activeChallan: Corridor3DChallan | null;
}> = ({
  cameraPreset,
  junctionPreset,
  junctionSnapshot,
  personalizedVehicle,
  simRef,
  weather,
  activeChallan,
}) => {
  const camRef = useRef<THREE.PerspectiveCamera>(null);
  const chevronsRef = useRef<THREE.Group>(null);
  const fleetRef = useRef<THREE.Group>(null);
  const personalRef = useRef<THREE.Group>(null);
  const ambRef = useRef<THREE.Group>(null);
  const sirenLeftRef = useRef<THREE.MeshStandardMaterial>(null);
  const sirenRightRef = useRef<THREE.MeshStandardMaterial>(null);
  const challanTagRef = useRef<THREE.Group>(null);

  const activeArm = junctionSnapshot?.activeArm || 'NORTH';
  const evpActive = Boolean(junctionSnapshot?.evpActive);
  const evpArm = junctionSnapshot?.evpArm || null;

  const chevronShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.9);
    s.lineTo(0.85, 0);
    s.lineTo(0.45, 0);
    s.lineTo(0, 0.45);
    s.lineTo(-0.45, 0);
    s.lineTo(-0.85, 0);
    s.closePath();
    return s;
  }, []);

  // Mixed Hyderabad vehicle fleet (43% 2W, 33% Car, 13% Auto, 5% Bus/Truck)
  const fleetSpec = useMemo(
    () => [
      { id: 'v1', arm: 'NORTH' as JunctionArmId, kind: 'TWO_WHEELER', laneOffset: -2.4, phaseOffset: 2, color: '#38bdf8' },
      { id: 'v2', arm: 'NORTH' as JunctionArmId, kind: 'CAR', laneOffset: -4.8, phaseOffset: 10, color: '#e2e8f0' },
      { id: 'v3', arm: 'NORTH' as JunctionArmId, kind: 'AUTO', laneOffset: -7.2, phaseOffset: 18, color: '#facc15' },
      { id: 'v4', arm: 'SOUTH' as JunctionArmId, kind: 'CAR', laneOffset: 2.6, phaseOffset: 5, color: '#94a3b8' },
      { id: 'v5', arm: 'SOUTH' as JunctionArmId, kind: 'BUS', laneOffset: 5.4, phaseOffset: 16, color: '#ef4444' },
      { id: 'v6', arm: 'SOUTH' as JunctionArmId, kind: 'TWO_WHEELER', laneOffset: 7.5, phaseOffset: 24, color: '#22d3ee' },
      { id: 'v7', arm: 'EAST' as JunctionArmId, kind: 'AUTO', laneOffset: -2.6, phaseOffset: 4, color: '#22c55e' },
      { id: 'v8', arm: 'EAST' as JunctionArmId, kind: 'CAR', laneOffset: -5.2, phaseOffset: 13, color: '#60a5fa' },
      { id: 'v9', arm: 'WEST' as JunctionArmId, kind: 'TWO_WHEELER', laneOffset: 2.6, phaseOffset: 8, color: '#f472b6' },
      { id: 'v10', arm: 'WEST' as JunctionArmId, kind: 'CAR', laneOffset: 5.2, phaseOffset: 19, color: '#cbd5e1' },
    ],
    []
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const running = simRef.current.isRunning;

    const s = simRef.current;
    const egoX = 2.2 + (s.carVisualX ?? 1) * 2.3;
    const egoZ = 42 - (((s.carDist || 0) * 0.85) % 84);

    // 1. Camera Preset Lerp
    if (camRef.current) {
      let targetPos = new THREE.Vector3(32, 26, 34);
      let lookTarget = new THREE.Vector3(0, 1, 0);

      if (cameraPreset === 'TOP_DOWN') {
        targetPos = new THREE.Vector3(0, 62, 0.1);
        lookTarget = new THREE.Vector3(0, 0, 0);
      } else if (cameraPreset === 'COCKPIT_APPROACH') {
        targetPos = new THREE.Vector3(egoX, 4.2, egoZ + 12);
        lookTarget = new THREE.Vector3(egoX, 1.2, egoZ - 22);
      } else if (cameraPreset === 'ANPR_GANTRY') {
        targetPos = new THREE.Vector3(-12, 11, 20);
        lookTarget = new THREE.Vector3(0, 1.5, 0);
      } else if (cameraPreset === 'AMBULANCE_EVP') {
        const ambPos = ambRef.current?.position || new THREE.Vector3(-4, 0, 22);
        targetPos = new THREE.Vector3(ambPos.x + 12, 10, ambPos.z + 18);
        lookTarget = new THREE.Vector3(ambPos.x, 1.5, ambPos.z);
      }

      camRef.current.position.lerp(targetPos, 0.08);
      camRef.current.lookAt(lookTarget);
    }

    // 2. Animate 3D Floating Directional Chevrons along Active Arm
    if (chevronsRef.current) {
      const targetArm = evpActive && evpArm ? evpArm : activeArm;
      let rotY = 0;
      if (targetArm === 'NORTH') rotY = Math.PI;
      else if (targetArm === 'SOUTH') rotY = 0;
      else if (targetArm === 'EAST') rotY = -Math.PI / 2;
      else if (targetArm === 'WEST') rotY = Math.PI / 2;
      chevronsRef.current.rotation.y = rotY;

      chevronsRef.current.children.forEach((child, idx) => {
        const flow = ((t * (running ? 16 : 6) + idx * 9) % 45);
        child.position.z = 26 - flow;
        child.position.x = -3.8; // Left-hand Indian inbound lane
        child.position.y = 1.1 + Math.sin(t * 4 + idx) * 0.1;
        child.rotation.z = evpActive ? 0.35 : 0;
      });
    }

    // 3. Animate Mixed Vehicle Fleet across 4 Arms
    if (fleetRef.current) {
      fleetSpec.forEach((v, idx) => {
        const mesh = fleetRef.current?.children[idx];
        if (!mesh) return;
        const armAspect = junctionSnapshot?.arms[v.arm]?.aspect || 'RED';
        const isArmGreen = armAspect === 'GREEN' || armAspect === 'EVP_GREEN';
        const moveFactor = running && isArmGreen ? (t * 14 + v.phaseOffset * 3) % 76 : (v.phaseOffset * 1.45) % 24;
        const distFromCenter = isArmGreen ? 38 - moveFactor : 16 + (moveFactor % 22);

        if (v.arm === 'NORTH') {
          mesh.position.set(v.laneOffset, 0, -distFromCenter);
          mesh.rotation.y = Math.PI;
        } else if (v.arm === 'SOUTH') {
          mesh.position.set(v.laneOffset, 0, distFromCenter);
          mesh.rotation.y = 0;
        } else if (v.arm === 'EAST') {
          mesh.position.set(distFromCenter, 0, v.laneOffset);
          mesh.rotation.y = -Math.PI / 2;
        } else {
          mesh.position.set(-distFromCenter, 0, v.laneOffset);
          mesh.rotation.y = Math.PI / 2;
        }
      });
    }

    // 4. 108 Ambulance EVP Animation
    if (ambRef.current) {
      const targetArm = evpArm || 'SOUTH';
      const travel = evpActive ? ((t * 18) % 72) : 0;
      const d = evpActive ? 38 - travel : 28;
      if (targetArm === 'NORTH') {
        ambRef.current.position.set(-3.6, 0, -d);
        ambRef.current.rotation.y = Math.PI;
      } else if (targetArm === 'SOUTH') {
        ambRef.current.position.set(3.6, 0, d);
        ambRef.current.rotation.y = 0;
      } else if (targetArm === 'EAST') {
        ambRef.current.position.set(d, 0, -3.6);
        ambRef.current.rotation.y = -Math.PI / 2;
      } else {
        ambRef.current.position.set(-d, 0, 3.6);
        ambRef.current.rotation.y = Math.PI / 2;
      }
      ambRef.current.visible = evpActive || cameraPreset === 'AMBULANCE_EVP';

      const flash = Math.floor(t * 8) % 2 === 0;
      if (sirenLeftRef.current) sirenLeftRef.current.emissiveIntensity = flash ? 3.5 : 0.1;
      if (sirenRightRef.current) sirenRightRef.current.emissiveIntensity = flash ? 0.1 : 3.5;
    }

    // 5. Floating Bobbing e-Challan Tag
    if (challanTagRef.current) {
      challanTagRef.current.position.y = 4.2 + Math.sin(t * 4) * 0.25;
    }

    // 6. Player-Controlled Vehicle along South-to-North Approach
    if (personalRef.current) {
      personalRef.current.position.set(egoX, 0, egoZ);
      personalRef.current.rotation.y = THREE.MathUtils.lerp(
        personalRef.current.rotation.y,
        -(s.steeringAngle || 0) * 0.015,
        0.2
      );
    }
  });

  const skyColor = weather === 'night' ? '#070b16' : weather === 'rain' ? '#1e293b' : '#dbeafe';
  const fogColor = weather === 'night' ? '#070b16' : weather === 'rain' ? '#1e293b' : '#cbd5e1';
  const roadColor = weather === 'rain' ? '#1e293b' : '#334155';

  const armSpecs = junctionPreset?.arms;

  return (
    <>
      <color attach="background" args={[skyColor]} />
      <fog attach="fog" args={[fogColor, 55, 190]} />
      <PerspectiveCamera ref={camRef} makeDefault position={[32, 26, 34]} fov={48} />

      <ambientLight intensity={weather === 'night' ? 0.5 : 0.9} />
      <directionalLight position={[25, 42, 22]} intensity={weather === 'night' ? 0.55 : 1.25} castShadow />

      {/* Ground Base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color={weather === 'night' ? '#0f172a' : '#cbd5e1'} />
      </mesh>

      {/* North-South Divided Carriageway (20m wide) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 140]} />
        <meshStandardMaterial color={roadColor} roughness={weather === 'rain' ? 0.25 : 0.85} />
      </mesh>
      {/* East-West Divided Carriageway (20m wide) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
        <planeGeometry args={[140, 20]} />
        <meshStandardMaterial color={roadColor} roughness={weather === 'rain' ? 0.25 : 0.85} />
      </mesh>

      {/* Raised Medians (4 arms) */}
      <mesh position={[0, 0.12, -40]}>
        <boxGeometry args={[0.9, 0.24, 52]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      <mesh position={[0, 0.12, 40]}>
        <boxGeometry args={[0.9, 0.24, 52]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      <mesh position={[-40, 0.12, 0]}>
        <boxGeometry args={[52, 0.24, 0.9]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      <mesh position={[40, 0.12, 0]}>
        <boxGeometry args={[52, 0.24, 0.9]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>

      {/* Stop Lines & Zebra Crossings on all 4 arms */}
      {[
        { pos: [0, 0.02, -13.5] as [number, number, number], rot: 0 },
        { pos: [0, 0.02, 13.5] as [number, number, number], rot: 0 },
        { pos: [-13.5, 0.02, 0] as [number, number, number], rot: Math.PI / 2 },
        { pos: [13.5, 0.02, 0] as [number, number, number], rot: Math.PI / 2 },
      ].map((st, idx) => (
        <group key={`stop-${idx}`} position={st.pos} rotation={[0, st.rot, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[18, 0.45]} />
            <meshBasicMaterial color="#ffffff" opacity={0.9} transparent />
          </mesh>
          {[-7.5, -5, -2.5, 0, 2.5, 5, 7.5].map((zx, zi) => (
            <mesh key={zi} position={[zx, 0.01, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1.1, 2.2]} />
              <meshBasicMaterial color="#f8fafc" opacity={0.75} transparent />
            </mesh>
          ))}
        </group>
      ))}

      {/* Stylized Cyber Towers Quadrant Landmark (NE Corner) */}
      <group position={[26, 0, -26]}>
        <mesh position={[0, 7, 0]}>
          <cylinderGeometry args={[6.5, 7.2, 14, 24, 1, false, 0, Math.PI * 1.4]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.3} roughness={0.4} />
        </mesh>
        <mesh position={[0, 14.5, 0]}>
          <cylinderGeometry args={[7.4, 7.4, 1.2, 24]} />
          <meshStandardMaterial color="#0284c7" metalness={0.6} roughness={0.2} />
        </mesh>
        <Html position={[0, 17, 0]} center distanceFactor={55}>
          <div className="px-2.5 py-1 rounded-lg bg-slate-900/90 text-sky-300 text-[10px] font-mono font-bold border border-sky-500/40 whitespace-nowrap shadow">
            {junctionPreset?.name || 'Cyber Towers X Road'}
          </div>
        </Html>
      </group>

      {/* Elevated Hyderabad Metro Blue Line Viaduct (High clearance y=12.5m) */}
      <group position={[-18, 12.5, 0]}>
        <mesh>
          <boxGeometry args={[6.5, 1.4, 130]} />
          <meshStandardMaterial color="#cbd5e1" transparent opacity={0.65} roughness={0.5} />
        </mesh>
        {/* Viaduct Pillars */}
        {[-36, 0, 36].map((pz, i) => (
          <mesh key={i} position={[0, -6.25, pz]}>
            <cylinderGeometry args={[0.9, 1.0, 12.5, 16]} />
            <meshStandardMaterial color="#94a3b8" transparent opacity={0.75} />
          </mesh>
        ))}
      </group>

      {/* 4 Corner RSU / V2X Smart Masts */}
      <CornerSmartMast3D
        armId="NORTH"
        position={[-11.5, 0, -14.5]}
        rotationY={0}
        aspect={junctionSnapshot?.arms.NORTH.aspect || 'GREEN'}
        countdownSec={junctionSnapshot?.arms.NORTH.countdownSec ?? 22}
        ircSignLabel={armSpecs?.NORTH.ircSignLabel || '60 km/h'}
      />
      <CornerSmartMast3D
        armId="SOUTH"
        position={[11.5, 0, 14.5]}
        rotationY={Math.PI}
        aspect={junctionSnapshot?.arms.SOUTH.aspect || 'RED'}
        countdownSec={junctionSnapshot?.arms.SOUTH.countdownSec ?? 18}
        ircSignLabel={armSpecs?.SOUTH.ircSignLabel || '60 km/h'}
      />
      <CornerSmartMast3D
        armId="EAST"
        position={[14.5, 0, -11.5]}
        rotationY={-Math.PI / 2}
        aspect={junctionSnapshot?.arms.EAST.aspect || 'RED'}
        countdownSec={junctionSnapshot?.arms.EAST.countdownSec ?? 14}
        ircSignLabel={armSpecs?.EAST.ircSignLabel || 'No U-Turn'}
      />
      <CornerSmartMast3D
        armId="WEST"
        position={[-14.5, 0, 11.5]}
        rotationY={Math.PI / 2}
        aspect={junctionSnapshot?.arms.WEST.aspect || 'RED'}
        countdownSec={junctionSnapshot?.arms.WEST.countdownSec ?? 19}
        ircSignLabel={armSpecs?.WEST.ircSignLabel || '60 km/h'}
      />

      {/* Animated 3D Floating Directional Chevrons */}
      <group ref={chevronsRef}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]}>
            <extrudeGeometry args={[chevronShape, { depth: 0.08, bevelEnabled: false }]} />
            <meshStandardMaterial
              color={evpActive ? '#38bdf8' : '#10b981'}
              emissive={evpActive ? '#38bdf8' : '#10b981'}
              emissiveIntensity={1.6}
              transparent
              opacity={0.8}
            />
          </mesh>
        ))}
      </group>

      {/* Mixed Hyderabad Vehicle Fleet (Procedural 3D Silhouettes) */}
      <group ref={fleetRef}>
        {fleetSpec.map((v) => (
          <group key={v.id}>
            <VehicleModel3D category={v.kind} color={v.color} />
          </group>
        ))}
      </group>

      {/* Player-Controlled Vehicle with Readable Number Plate & Highlight Ring */}
      <group ref={personalRef} position={[4.5, 0, 22]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
          <ringGeometry args={[1.6, 2.0, 28]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.85} />
        </mesh>
        <VehicleModel3D
          category={personalizedVehicle?.category || 'Car'}
          color={personalizedVehicle?.color || 'Blue'}
          plate={personalizedVehicle?.registration_number || 'YOU · TG09EA'}
          showPlate
        />
      </group>

      {/* 108 Emergency Ambulance */}
      <group ref={ambRef} position={[3.6, 0, 28]}>
        <mesh position={[0, 0.9, 0]} castShadow>
          <boxGeometry args={[2.1, 1.6, 5.2]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.7, 0]}>
          <boxGeometry args={[2.14, 0.35, 5.22]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
        <mesh position={[-0.45, 1.82, -1.6]}>
          <boxGeometry args={[0.6, 0.18, 0.35]} />
          <meshStandardMaterial ref={sirenLeftRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={3} />
        </mesh>
        <mesh position={[0.45, 1.82, -1.6]}>
          <boxGeometry args={[0.6, 0.18, 0.35]} />
          <meshStandardMaterial ref={sirenRightRef} color="#3b82f6" emissive="#3b82f6" emissiveIntensity={3} />
        </mesh>
      </group>

      {/* Floating Holographic e-Challan Tag */}
      {activeChallan && (
        <group ref={challanTagRef} position={[-3.5, 4.2, -10]}>
          <Html center distanceFactor={26}>
            <div className="px-3 py-2 rounded-xl bg-red-600/95 text-white border-2 border-white shadow-2xl text-center pointer-events-none whitespace-nowrap">
              <div className="text-[10px] font-mono font-bold tracking-wider uppercase">
                {activeChallan.type} · ₹{activeChallan.fine} · {activeChallan.plate || 'TG09EA4412'}
              </div>
              <div className="text-[11px] font-extrabold font-mono tabular-nums">
                {activeChallan.id} {activeChallan.mvAct ? `(${activeChallan.mvAct})` : ''}
              </div>
            </div>
          </Html>
        </group>
      )}
    </>
  );
};

/** Legacy Linear Corridor World */
const LinearCorridorWorld: React.FC<Corridor3DSceneProps> = ({
  simRef,
  zones,
  weather,
  cameraPerspective,
  activeChallan,
  ambulanceIncoming,
}) => {
  const egoRef = useRef<THREE.Group>(null);
  const camRef = useRef<THREE.PerspectiveCamera>(null);
  const laneStripesRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const s = simRef.current;
    if (egoRef.current) {
      egoRef.current.position.x = laneToX(s.carVisualX);
      egoRef.current.rotation.y = (-s.steeringAngle * Math.PI) / 180;
    }
    if (camRef.current) {
      if (cameraPerspective === 'top_down') {
        camRef.current.position.lerp(new THREE.Vector3(0, 34, 8), 0.1);
        camRef.current.lookAt(0, 0, -18);
      } else {
        const targetX = laneToX(s.carVisualX) * 0.6;
        camRef.current.position.lerp(new THREE.Vector3(targetX, 5.2, 11.5), 0.12);
        camRef.current.lookAt(targetX * 0.4, 1.4, -24);
      }
    }
    if (laneStripesRef.current) {
      laneStripesRef.current.position.z = s.carDist % 12;
    }
  });

  const skyColor = weather === 'night' ? '#070b16' : weather === 'rain' ? '#1e293b' : '#dbeafe';

  return (
    <>
      <color attach="background" args={[skyColor]} />
      <PerspectiveCamera ref={camRef} makeDefault position={[0, 5.2, 11.5]} fov={55} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[15, 28, 12]} intensity={1.1} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -70]}>
        <planeGeometry args={[12.4, 240]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <group ref={laneStripesRef}>
        {Array.from({ length: 16 }).map((_, i) => (
          <mesh key={i} position={[0, 0.02, 18 - i * 12]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.16, 4.5]} />
            <meshBasicMaterial color="#e2e8f0" />
          </mesh>
        ))}
      </group>
      {zones.map((z, idx) => (
        <TrafficSignPole3D key={idx} dist={z.start + 60} label={`${z.limit} km/h`} kind="speed" simRef={simRef} />
      ))}
      <group ref={egoRef}>
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[1.9, 0.75, 4.2]} />
          <meshStandardMaterial color={ambulanceIncoming ? '#0ea5e9' : '#0f172a'} />
        </mesh>
      </group>
      {activeChallan && (
        <Html position={[0, 3.2, 0]} center distanceFactor={16}>
          <div className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-mono font-bold whitespace-nowrap">
            {activeChallan.type} · ₹{activeChallan.fine}
          </div>
        </Html>
      )}
    </>
  );
};

/** Two-Way Divided Road World with User-Controlled Vehicle, Same-Direction & Opposing Traffic */
const TwoWayRoadWorld: React.FC<{
  cameraPreset: JunctionCameraPreset;
  junctionSnapshot?: AdaptiveJunctionSnapshot;
  personalizedVehicle?: PersonalizedVehicleSpec | null;
  simRef: React.MutableRefObject<Corridor3DSimState>;
  signals: Corridor3DSignal[];
  zones: Corridor3DZone[];
  weather: 'clear' | 'night' | 'rain';
  activeChallan: Corridor3DChallan | null;
}> = ({ cameraPreset, junctionSnapshot, personalizedVehicle, simRef, signals, zones, weather, activeChallan }) => {
  const camRef = useRef<THREE.PerspectiveCamera>(null);
  const egoRef = useRef<THREE.Group>(null);
  const dashesRef = useRef<THREE.Group>(null);
  const outboundRef = useRef<THREE.Group>(null);
  const inboundAiRef = useRef<THREE.Group>(null);
  const gantryRef = useRef<THREE.Group>(null);
  const ambRef = useRef<THREE.Group>(null);
  const redLightRef = useRef<THREE.MeshStandardMaterial>(null);
  const amberLightRef = useRef<THREE.MeshStandardMaterial>(null);
  const greenLightRef = useRef<THREE.MeshStandardMaterial>(null);
  const challanHoloRef = useRef<THREE.Group>(null);

  // Map lane index (0, 1, 2) onto the 3-lane inbound carriageway (left side of divided 2-way road)
  const mapInboundLaneX = (laneVal: number) => -5.8 + laneVal * 2.0;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const s = simRef.current;
    const egoX = mapInboundLaneX(s.carVisualX);

    if (egoRef.current) {
      egoRef.current.position.set(egoX, 0, 0);
      egoRef.current.rotation.y = THREE.MathUtils.lerp(
        egoRef.current.rotation.y,
        -(s.steeringAngle || 0) * 0.015,
        0.2
      );
    }

    if (challanHoloRef.current) {
      challanHoloRef.current.position.set(egoX, 3.2 + Math.sin(t * 5) * 0.2, 0);
    }

    if (camRef.current) {
      let targetPos = new THREE.Vector3(egoX + 2.8, 6.2, 13.5);
      let lookTarget = new THREE.Vector3(egoX, 1.0, -18);
      if (cameraPreset === 'TOP_DOWN') {
        targetPos = new THREE.Vector3(0, 42, 4);
        lookTarget = new THREE.Vector3(0, 0, -6);
      } else if (cameraPreset === 'COCKPIT_APPROACH') {
        targetPos = new THREE.Vector3(egoX, 2.1, -0.6);
        lookTarget = new THREE.Vector3(egoX, 1.4, -36);
      } else if (cameraPreset === 'ANPR_GANTRY') {
        targetPos = new THREE.Vector3(-8, 9, -22);
        lookTarget = new THREE.Vector3(egoX, 0.8, 0);
      } else if (cameraPreset === 'AMBULANCE_EVP') {
        targetPos = new THREE.Vector3(egoX - 4.5, 5.5, 16);
        lookTarget = new THREE.Vector3(egoX, 1.0, -8);
      }
      camRef.current.position.lerp(targetPos, 0.1);
      camRef.current.lookAt(lookTarget);
    }

    // Scroll road dashes & synchronize signal gantry with exact upcoming physics signal
    const dist = s.carDist || 0;
    if (dashesRef.current) {
      dashesRef.current.position.z = dist % 16;
    }

    const upcoming = signals.find((sig) => sig.dist > dist - 12) || signals[0];
    if (gantryRef.current && upcoming) {
      const relSignalZ = -(upcoming.dist - dist);
      gantryRef.current.position.z = relSignalZ;
      const cyclePhase = (s.simTime + upcoming.dist * 0.05) % upcoming.cycle;
      const isG = cyclePhase < upcoming.greenSec;
      const isA = !isG && cyclePhase < upcoming.greenSec + 4;
      const isR = !isG && !isA;
      if (redLightRef.current) redLightRef.current.emissiveIntensity = isR ? 3.5 : 0.1;
      if (amberLightRef.current) amberLightRef.current.emissiveIntensity = isA ? 3.5 : 0.1;
      if (greenLightRef.current) greenLightRef.current.emissiveIntensity = isG ? 3.5 : 0.1;
    } else if (junctionSnapshot) {
      const aspect = junctionSnapshot.arms.NORTH.aspect;
      const isG = aspect === 'GREEN' || aspect === 'EVP_GREEN';
      const isA = aspect === 'AMBER';
      const isR = !isG && !isA;
      if (redLightRef.current) redLightRef.current.emissiveIntensity = isR ? 3.5 : 0.1;
      if (amberLightRef.current) amberLightRef.current.emissiveIntensity = isA ? 3.5 : 0.1;
      if (greenLightRef.current) greenLightRef.current.emissiveIntensity = isG ? 3.5 : 0.1;
    }

    // Same-direction AI traffic from simRef.current.traffic
    if (inboundAiRef.current && s.traffic) {
      inboundAiRef.current.children.forEach((child, idx) => {
        const ai = s.traffic[idx];
        if (!ai) {
          child.visible = false;
          return;
        }
        const relZ = -(ai.dist - dist);
        if (relZ < -95 || relZ > 45) {
          child.visible = false;
        } else {
          child.visible = true;
          child.position.set(mapInboundLaneX(ai.visualLane), 0, relZ);
        }
      });
    }

    // Opposing outbound traffic on right carriageway (+X)
    if (outboundRef.current) {
      const oppFlow = s.isRunning ? t * 14 + dist * 0.65 : t * 0;
      outboundRef.current.children.forEach((child, idx) => {
        const laneX = idx % 2 === 0 ? 2.4 : 5.2;
        const z = -90 + ((oppFlow + idx * 32) % 160);
        child.position.set(laneX, 0, z);
      });
    }

    // 108 Ambulance on inbound carriageway when active
    if (ambRef.current) {
      if (s.ambulanceActive) {
        ambRef.current.visible = true;
        const relAmbZ = -(s.ambDist - dist);
        ambRef.current.position.set(mapInboundLaneX(s.ambLane ?? 1), 0, relAmbZ);
      } else {
        ambRef.current.visible = false;
      }
    }
  });

  const skyColor = weather === 'night' ? '#070b16' : weather === 'rain' ? '#1e293b' : '#dbeafe';

  return (
    <>
      <color attach="background" args={[skyColor]} />
      <PerspectiveCamera ref={camRef} makeDefault position={[2.8, 6.2, 13.5]} fov={52} />
      <ambientLight intensity={weather === 'night' ? 0.55 : 0.95} />
      <directionalLight position={[18, 30, 15]} intensity={1.2} />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -30]}>
        <planeGeometry args={[180, 260]} />
        <meshStandardMaterial color={weather === 'night' ? '#0f172a' : '#cbd5e1'} />
      </mesh>
      {/* 2-Way Divided Asphalt Road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -30]}>
        <planeGeometry args={[16, 260]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {/* Center Median */}
      <mesh position={[0, 0.14, -30]}>
        <boxGeometry args={[0.7, 0.28, 260]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>

      {/* Scrolling Dashed Lane Markings */}
      <group ref={dashesRef}>
        {Array.from({ length: 16 }).map((_, i) => {
          const z = 40 - i * 16;
          return (
            <group key={i}>
              {/* Inbound lane dividers */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4.8, 0.02, z]}>
                <planeGeometry args={[0.14, 5.5]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.8, 0.02, z]}>
                <planeGeometry args={[0.14, 5.5]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
              {/* Outbound lane divider */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.8, 0.02, z]}>
                <planeGeometry args={[0.14, 5.5]} />
                <meshBasicMaterial color="#e2e8f0" />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Repeating Signal Mast & Zebra Crossing */}
      <group ref={gantryRef} position={[0, 0, -50]}>
        {[-5.5, -3.5, -1.5, 1.5, 3.5, 5.5].map((zx, i) => (
          <mesh key={i} position={[zx, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.0, 3.2]} />
            <meshBasicMaterial color="#f8fafc" opacity={0.85} transparent />
          </mesh>
        ))}
        <group position={[-9, 0, -4]}>
          <mesh position={[0, 3.2, 0]}>
            <cylinderGeometry args={[0.14, 0.16, 6.4, 12]} />
            <meshStandardMaterial color="#475569" metalness={0.7} />
          </mesh>
          <mesh position={[3, 6.0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 6, 10]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} />
          </mesh>
          <mesh position={[5.2, 5.5, 0]}>
            <boxGeometry args={[0.6, 1.6, 0.4]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[5.2, 6.0, 0.22]}>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial ref={redLightRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={0.1} />
          </mesh>
          <mesh position={[5.2, 5.5, 0.22]}>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial ref={amberLightRef} color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.1} />
          </mesh>
          <mesh position={[5.2, 5.0, 0.22]}>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial ref={greenLightRef} color="#10b981" emissive="#10b981" emissiveIntensity={3.0} />
          </mesh>
        </group>
        {/* Speed Limit Sign Pole */}
        <group position={[-8.6, 0, 8]}>
          <mesh position={[0, 1.7, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 3.4, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.6} />
          </mesh>
          <mesh position={[0, 3.2, 0]}>
            <cylinderGeometry args={[0.55, 0.55, 0.08, 24]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
          <Html position={[0, 4.1, 0]} center distanceFactor={28} zIndexRange={[1, 8]}>
            <div className="px-2 py-0.5 rounded bg-slate-900/90 text-white text-[10px] font-bold border border-red-400 whitespace-nowrap">
              Speed Limit {zones[0]?.limit || 60} km/h
            </div>
          </Html>
        </group>
      </group>

      {/* User-Controlled Personalized Vehicle */}
      <group ref={egoRef} position={[-3.8, 0, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
          <ringGeometry args={[1.6, 2.0, 28]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.85} />
        </mesh>
        <VehicleModel3D
          category={personalizedVehicle?.category || 'Car'}
          color={personalizedVehicle?.color || 'Blue'}
          plate={personalizedVehicle?.registration_number || 'YOU · TG09EA'}
          showPlate
          isBraking={simRef.current.isBraking}
        />
      </group>

      {/* Floating 3D Holographic e-Challan Tag when a fine is issued */}
      {activeChallan && (
        <group ref={challanHoloRef} position={[-3.8, 3.2, 0]}>
          <Html center distanceFactor={22} zIndexRange={[2, 9]}>
            <div className="px-3 py-1.5 rounded-xl bg-red-600 text-white border-2 border-white shadow-2xl text-center whitespace-nowrap animate-bounce">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider">
                e-CHALLAN ISSUED · {activeChallan.id}
              </div>
              <div className="text-xs font-extrabold">
                {activeChallan.type} · ₹{activeChallan.fine}
              </div>
            </div>
          </Html>
        </group>
      )}

      {/* Same-Direction AI Traffic */}
      <group ref={inboundAiRef}>
        {Array.from({ length: 6 }).map((_, idx) => (
          <group key={idx} visible={false}>
            <VehicleModel3D
              category={idx % 3 === 0 ? 'Auto Rickshaw' : idx % 3 === 1 ? 'Car' : 'Motorcycle'}
              color={idx % 2 === 0 ? 'Yellow' : 'Silver'}
            />
          </group>
        ))}
      </group>

      {/* 108 Ambulance */}
      <group ref={ambRef} visible={false}>
        <VehicleModel3D category="Ambulance" color="White" plate="108 EVP" showPlate />
      </group>

      {/* Opposing Outbound Traffic */}
      <group ref={outboundRef}>
        <group rotation={[0, Math.PI, 0]}>
          <VehicleModel3D category="Bus" color="Red" />
        </group>
        <group rotation={[0, Math.PI, 0]}>
          <VehicleModel3D category="Auto Rickshaw" color="Green" />
        </group>
        <group rotation={[0, Math.PI, 0]}>
          <VehicleModel3D category="Motorcycle" color="Black" />
        </group>
        <group rotation={[0, Math.PI, 0]}>
          <VehicleModel3D category="Car" color="White" />
        </group>
        <group rotation={[0, Math.PI, 0]}>
          <VehicleModel3D category="Truck" color="Orange" />
        </group>
      </group>
    </>
  );
};

export const Corridor3DScene: React.FC<Corridor3DSceneProps> = ({
  layout = '4WAY_JUNCTION',
  cameraPreset = 'OVERVIEW_45',
  ...props
}) => {
  return (
    <div className="w-full h-full">
      <Canvas shadows dpr={[1, 2]}>
        {layout === '2WAY_ROAD' ? (
          <TwoWayRoadWorld
            cameraPreset={cameraPreset}
            junctionSnapshot={props.junctionSnapshot}
            personalizedVehicle={props.personalizedVehicle}
            simRef={props.simRef}
            signals={props.signals}
            zones={props.zones}
            weather={props.weather}
            activeChallan={props.activeChallan}
          />
        ) : layout === '4WAY_JUNCTION' ? (
          <FourWayJunctionWorld
            cameraPreset={cameraPreset}
            junctionPreset={props.junctionPreset}
            junctionSnapshot={props.junctionSnapshot}
            personalizedVehicle={props.personalizedVehicle}
            simRef={props.simRef}
            weather={props.weather}
            activeChallan={props.activeChallan}
          />
        ) : (
          <LinearCorridorWorld {...props} />
        )}
      </Canvas>
    </div>
  );
};
