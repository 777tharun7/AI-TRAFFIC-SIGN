import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Camera,
  Flag,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Siren,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PersonalizedVehicleSpec, VehicleModel3D } from './VehicleModels3D';
import { useAuth } from '../context/AuthContext';

export type DrivingGameMode =
  | 'LEARN_TO_DRIVE'
  | 'CITY_TRAFFIC'
  | 'AMBULANCE_CORRIDOR'
  | 'AI_TRAFFIC'
  | 'FOUR_WAY_JUNCTION';

export type DrivingCameraMode = 'CHASE' | 'DRIVER_POV' | 'TOP_DOWN' | 'CINEMATIC';

interface SimulatedChallan {
  id: string;
  violation_type: string;
  mv_act_section: string;
  fine_inr: number;
  vehicle_plate: string;
  junction_name: string;
  speed_kmh: number;
  speed_limit_kmh: number;
  signal_state: string;
  status: string;
  created_at: string;
}

interface GameSimState {
  running: boolean;
  simTime: number;
  dist: number; // meters forward
  x: number; // lateral position (-6.2 left shoulder .. +5.8 opposing lane)
  heading: number; // slight yaw for steering feel
  roll: number; // lean angle for motorcycles/scooters
  speed: number; // km/h (negative = reverse)
  throttle: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  handbrake: boolean;
  // Signal state (repeats every 140m)
  signalState: 'GREEN' | 'AMBER' | 'RED' | 'ALL_RED_CLEAR' | 'EVP_GREEN';
  signalCountdown: number;
  signalDistAhead: number;
  crossroadCleared: Set<number>;
  // Ambulance Emergency Priority State
  evpPhase: 'IDLE' | 'ALL_RED_CLEAR' | 'ACTIVE' | 'CLEARED';
  evpTimer: number;
  ambRelZ: number; // relative to player (positive = behind, negative = ahead)
  ambX: number;
  ambYielded: boolean;
  // Stats
  signalsFollowed: number;
  violations: number;
  challansCount: number;
  ambulancesYielded: number;
  safetyScore: number;
  lastViolationAt: Record<string, number>;
  speedSamples: number[];
  // AI Vehicles
  inboundCars: { id: number; x: number; baseX: number; z: number; speed: number; category: string; color: string }[];
  outboundCars: { id: number; x: number; z: number; speed: number; category: string; color: string }[];
}

const MODE_INFO: Record<
  DrivingGameMode,
  { title: string; badge: string; desc: string; speedLimit: number; finesEnabled: boolean; isFourWay: boolean }
> = {
  LEARN_TO_DRIVE: {
    title: 'Learn to Drive',
    badge: 'No Fines',
    desc: 'Practice steering, braking, lane discipline, and signal stops with guided tips.',
    speedLimit: 50,
    finesEnabled: false,
    isFourWay: false,
  },
  CITY_TRAFFIC: {
    title: 'City Traffic',
    badge: '2-Way Road',
    desc: 'Drive two-way divided city traffic with live red-light, speed, and wrong-side e-Challans.',
    speedLimit: 60,
    finesEnabled: true,
    isFourWay: false,
  },
  AMBULANCE_CORRIDOR: {
    title: 'Ambulance EVP',
    badge: 'Green Corridor',
    desc: '108 Ambulance triggers safe signal preemption. Yield your lane to clear the emergency corridor!',
    speedLimit: 60,
    finesEnabled: true,
    isFourWay: false,
  },
  AI_TRAFFIC: {
    title: 'AI Traffic Challenge',
    badge: 'Adaptive Signals',
    desc: 'High-density traffic with AI adaptive signal timing and GLOSA green-wave pace guidance.',
    speedLimit: 50,
    finesEnabled: true,
    isFourWay: false,
  },
  FOUR_WAY_JUNCTION: {
    title: '4-Way Junction',
    badge: 'Cyber Towers X Rd',
    desc: 'Navigate N/S/E/W approaches at Cyber Towers X Road with stop-line enforcement & EVP.',
    speedLimit: 60,
    finesEnabled: true,
    isFourWay: true,
  },
};

function createInitialSim(): GameSimState {
  return {
    running: true,
    simTime: 0,
    dist: 0,
    x: -3.6,
    heading: 0,
    roll: 0,
    speed: 0,
    throttle: false,
    brake: false,
    steerLeft: false,
    steerRight: false,
    handbrake: false,
    signalState: 'GREEN',
    signalCountdown: 12,
    signalDistAhead: 90,
    crossroadCleared: new Set(),
    evpPhase: 'IDLE',
    evpTimer: 0,
    ambRelZ: 45,
    ambX: -3.6,
    ambYielded: false,
    signalsFollowed: 0,
    violations: 0,
    challansCount: 0,
    ambulancesYielded: 0,
    safetyScore: 100,
    lastViolationAt: {},
    speedSamples: [],
    inboundCars: [
      { id: 1, x: -5.8, baseX: -5.8, z: -28, speed: 34, category: 'Auto Rickshaw', color: 'Green' },
      { id: 2, x: -1.8, baseX: -1.8, z: -56, speed: 42, category: 'Car', color: 'Silver' },
      { id: 3, x: -5.8, baseX: -5.8, z: -88, speed: 30, category: 'Motorcycle', color: 'Red' },
      { id: 4, x: -3.6, baseX: -3.6, z: -120, speed: 38, category: 'Bus', color: 'Red' },
    ],
    outboundCars: [
      { id: 1, x: 2.2, z: -30, speed: 40, category: 'Car', color: 'White' },
      { id: 2, x: 5.0, z: -72, speed: 36, category: 'Truck', color: 'Orange' },
      { id: 3, x: 2.2, z: -112, speed: 38, category: 'Auto Rickshaw', color: 'Yellow' },
      { id: 4, x: 5.0, z: -148, speed: 44, category: 'Motorcycle', color: 'Black' },
    ],
  };
}

interface WorldProps {
  simRef: React.MutableRefObject<GameSimState>;
  vehicle: PersonalizedVehicleSpec;
  mode: DrivingGameMode;
  cameraMode: DrivingCameraMode;
  activeChallan: SimulatedChallan | null;
  onViolation: (type: string, signalState: string, note: string) => void;
  onEmergencyCleared: () => void;
}

const DrivingWorld3D: React.FC<WorldProps> = ({
  simRef,
  vehicle,
  mode,
  cameraMode,
  activeChallan,
  onViolation,
  onEmergencyCleared,
}) => {
  const modeCfg = MODE_INFO[mode];
  const isTwoWheeler = /motorcycle|scooter|bike/i.test(vehicle.category);
  const isHeavy = /bus|truck/i.test(vehicle.category);

  const camRef = useRef<THREE.PerspectiveCamera>(null);
  const playerRef = useRef<THREE.Group>(null);
  const dashesRef = useRef<THREE.Group>(null);
  const buildingsRef = useRef<THREE.Group>(null);
  const junctionRef = useRef<THREE.Group>(null);
  const inboundGroupRef = useRef<THREE.Group>(null);
  const outboundGroupRef = useRef<THREE.Group>(null);
  const ambRef = useRef<THREE.Group>(null);
  const sirenLeftRef = useRef<THREE.MeshStandardMaterial>(null);
  const sirenRightRef = useRef<THREE.MeshStandardMaterial>(null);
  const redMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const amberMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const greenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const corridorRef = useRef<THREE.Group>(null);
  const holoRef = useRef<THREE.Group>(null);

  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;
  const onEmergencyClearedRef = useRef(onEmergencyCleared);
  onEmergencyClearedRef.current = onEmergencyCleared;

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.elapsedTime;
    const s = simRef.current;

    if (s.running) {
      s.simTime += dt;

      // 1. Vehicle-Specific Physics
      const maxSpeed = isHeavy ? 80 : isTwoWheeler ? 115 : 105;
      const accel = isHeavy ? 14 : isTwoWheeler ? 28 : 22;
      const brakeForce = isHeavy ? 28 : 42;

      if (s.handbrake) {
        s.speed = Math.abs(s.speed) < 2 ? 0 : s.speed - Math.sign(s.speed) * brakeForce * 1.6 * dt;
      } else if (s.throttle) {
        s.speed = Math.min(maxSpeed, s.speed + accel * dt);
      } else if (s.brake) {
        s.speed = Math.max(-22, s.speed - brakeForce * dt);
      } else {
        // Gentle rolling drag
        s.speed = Math.abs(s.speed) < 0.8 ? 0 : s.speed - Math.sign(s.speed) * 6 * dt;
      }

      const speedMs = (s.speed * 1000) / 3600;
      s.dist = Math.max(0, s.dist + speedMs * dt);
      if (Math.abs(s.speed) > 1 && Math.floor(s.simTime * 2) !== Math.floor((s.simTime - dt) * 2)) {
        s.speedSamples.push(Math.abs(s.speed));
      }

      // 2. Smooth Steering & Lean Physics
      const steerInput = (s.steerLeft ? -1 : 0) + (s.steerRight ? 1 : 0);
      const steerSpeed = isTwoWheeler ? 7.8 : isHeavy ? 4.4 : 6.2;
      const speedFactor = Math.min(1, Math.abs(s.speed) / 14 + 0.3);
      s.x = THREE.MathUtils.clamp(s.x + steerInput * steerSpeed * speedFactor * dt, -7.0, 5.8);
      const targetYaw = -steerInput * (isTwoWheeler ? 0.16 : 0.11);
      s.heading = THREE.MathUtils.lerp(s.heading, targetYaw, 0.15);
      const targetRoll = isTwoWheeler ? -steerInput * 0.22 * speedFactor : -steerInput * 0.03 * speedFactor;
      s.roll = THREE.MathUtils.lerp(s.roll, targetRoll, 0.15);

      // 3. Emergency Signal Preemption State Machine (Safe ALL-RED -> EVP GREEN)
      if (s.evpPhase === 'ALL_RED_CLEAR') {
        s.evpTimer -= dt;
        s.signalState = 'ALL_RED_CLEAR';
        s.signalCountdown = Math.max(1, Math.ceil(s.evpTimer));
        if (s.evpTimer <= 0) {
          s.evpPhase = 'ACTIVE';
          s.evpTimer = 14;
          s.ambRelZ = 48;
          s.ambX = -3.6;
          s.ambYielded = false;
        }
      } else if (s.evpPhase === 'ACTIVE') {
        s.evpTimer -= dt;
        s.signalState = 'EVP_GREEN';
        s.signalCountdown = Math.max(1, Math.ceil(s.evpTimer));
        // Ambulance approaches from behind and surges through the corridor
        const ambSpeedMs = ((s.speed > 45 ? s.speed + 24 : 68) * 1000) / 3600;
        s.ambRelZ -= (ambSpeedMs - speedMs) * dt;

        // Check if player yielded out of center corridor (-3.6 ± 1.3)
        const inAmbulanceLane = Math.abs(s.x - s.ambX) < 1.35;
        if (s.ambRelZ < 14 && s.ambRelZ > -2 && !inAmbulanceLane && !s.ambYielded) {
          s.ambYielded = true;
          s.ambulancesYielded += 1;
          s.safetyScore = Math.min(100, s.safetyScore + 4);
        }
        // If ambulance is forced right past the player still blocking its lane
        if (modeCfg.finesEnabled && s.ambRelZ < 2 && s.ambRelZ > -6 && inAmbulanceLane && !s.ambYielded) {
          const last = s.lastViolationAt['Failure to Yield to Ambulance'] ?? -99;
          if (s.simTime - last > 8) {
            s.lastViolationAt['Failure to Yield to Ambulance'] = s.simTime;
            onViolationRef.current(
              'Failure to Yield to Ambulance',
              'EVP_GREEN',
              `Blocked TS 09 EM 108 in emergency green corridor at x=${s.x.toFixed(1)}m`
            );
          }
        }
        if (s.ambRelZ < -75 || s.evpTimer <= 0) {
          s.evpPhase = 'IDLE';
          onEmergencyClearedRef.current();
        }
      } else {
        // Normal Adaptive Signal Cycle (24s cycle)
        const cycleLen = mode === 'AI_TRAFFIC' ? 20 : 24;
        const greenLen = mode === 'AI_TRAFFIC' ? 12 : 11;
        const amberLen = 3;
        const phase = s.simTime % cycleLen;
        if (phase < greenLen) {
          s.signalState = 'GREEN';
          s.signalCountdown = Math.max(1, Math.ceil(greenLen - phase));
        } else if (phase < greenLen + amberLen) {
          s.signalState = 'AMBER';
          s.signalCountdown = Math.max(1, Math.ceil(greenLen + amberLen - phase));
        } else {
          s.signalState = 'RED';
          s.signalCountdown = Math.max(1, Math.ceil(cycleLen - phase));
        }
      }

      // 4. Signal Gantry Geometry (repeats every 140m)
      const blockIndex = Math.floor(s.dist / 140);
      const offsetInBlock = s.dist % 140;
      const stopLineAt = 110;
      const distToStop = stopLineAt - offsetInBlock;
      s.signalDistAhead = distToStop;

      if (junctionRef.current) {
        junctionRef.current.position.z = -distToStop;
      }

      // 5. Real-Time Traffic Rule Enforcement
      if (modeCfg.finesEnabled) {
        // (a) Overspeeding
        if (Math.abs(s.speed) > modeCfg.speedLimit + 6) {
          const last = s.lastViolationAt['Overspeeding'] ?? -99;
          if (s.simTime - last > 7) {
            s.lastViolationAt['Overspeeding'] = s.simTime;
            onViolationRef.current(
              'Overspeeding',
              s.signalState,
              `Recorded ${Math.round(Math.abs(s.speed))} km/h in a ${modeCfg.speedLimit} km/h zone`
            );
          }
        }
        // (b) Red Light Jumping (crossed stop line while RED)
        if (
          (s.signalState === 'RED' || s.signalState === 'ALL_RED_CLEAR') &&
          distToStop < 0 &&
          distToStop > -7 &&
          s.speed > 10 &&
          !s.crossroadCleared.has(blockIndex)
        ) {
          s.crossroadCleared.add(blockIndex);
          const last = s.lastViolationAt['Red Light Jumping'] ?? -99;
          if (s.simTime - last > 5) {
            s.lastViolationAt['Red Light Jumping'] = s.simTime;
            onViolationRef.current(
              'Red Light Jumping',
              s.signalState,
              `Crossed stop line on ${s.signalState} at ${Math.round(s.speed)} km/h`
            );
          }
        } else if (
          s.signalState === 'GREEN' &&
          distToStop < 0 &&
          distToStop > -7 &&
          !s.crossroadCleared.has(blockIndex)
        ) {
          s.crossroadCleared.add(blockIndex);
          s.signalsFollowed += 1;
        }
        // (c) Wrong-Side Driving (crossed center median into opposing +X carriageway)
        if (s.x > 0.35 && s.speed > 8) {
          const last = s.lastViolationAt['Wrong-Side Driving'] ?? -99;
          if (s.simTime - last > 8) {
            s.lastViolationAt['Wrong-Side Driving'] = s.simTime;
            onViolationRef.current(
              'Wrong-Side Driving',
              s.signalState,
              `Entered opposing traffic carriageway (x=${s.x.toFixed(1)}m)`
            );
          }
        }
      }

      // 6. Scroll Environment
      if (dashesRef.current) dashesRef.current.position.z = s.dist % 16;
      if (buildingsRef.current) buildingsRef.current.position.z = s.dist % 48;

      // 7. AI Traffic Movement + Ambulance Yielding Behaviour!
      if (inboundGroupRef.current) {
        s.inboundCars.forEach((car, idx) => {
          const mesh = inboundGroupRef.current?.children[idx];
          if (!mesh) return;
          const evpPullOver = s.evpPhase === 'ACTIVE' && Math.abs(car.z - s.ambRelZ) < 42;
          const targetX = evpPullOver ? -6.8 : car.baseX;
          car.x = THREE.MathUtils.lerp(car.x, targetX, 0.08);
          const aiSpeed = evpPullOver ? 8 : s.signalState === 'RED' && car.z > -distToStop && car.z < -distToStop + 14 ? 0 : car.speed;
          const aiSpeedMs = (aiSpeed * 1000) / 3600;
          car.z -= (aiSpeedMs - speedMs) * dt;
          if (car.z > 32) car.z = -125 - Math.random() * 25;
          if (car.z < -155) car.z = 22;
          mesh.position.set(car.x, 0, car.z);
        });
      }

      if (outboundGroupRef.current) {
        s.outboundCars.forEach((car, idx) => {
          const mesh = outboundGroupRef.current?.children[idx];
          if (!mesh) return;
          const oppSpeedMs = (car.speed * 1000) / 3600;
          car.z += (oppSpeedMs + speedMs) * dt;
          if (car.z > 35) car.z = -135 - Math.random() * 35;
          if (car.z < -165) car.z = 25;
          mesh.position.set(car.x, 0, car.z);
        });
      }
    }

    // 8. Update Visuals (always smooth)
    if (playerRef.current) {
      playerRef.current.position.set(s.x, 0, 0);
      playerRef.current.rotation.set(0, s.heading, s.roll);
    }
    if (holoRef.current) {
      holoRef.current.position.set(s.x, 3.0 + Math.sin(t * 5) * 0.18, 0);
    }
    if (ambRef.current) {
      const visible = s.evpPhase === 'ACTIVE';
      ambRef.current.visible = visible;
      ambRef.current.position.set(s.ambX, 0, s.ambRelZ);
      const flash = Math.floor(t * 9) % 2 === 0;
      if (sirenLeftRef.current) sirenLeftRef.current.emissiveIntensity = flash ? 4 : 0.1;
      if (sirenRightRef.current) sirenRightRef.current.emissiveIntensity = flash ? 0.1 : 4;
    }
    if (corridorRef.current) {
      corridorRef.current.visible = s.evpPhase === 'ACTIVE' || s.evpPhase === 'ALL_RED_CLEAR';
      corridorRef.current.position.z = (t * 22) % 12;
    }

    // Signal Light Lens Glow
    if (redMatRef.current) {
      redMatRef.current.emissiveIntensity =
        s.signalState === 'RED' || s.signalState === 'ALL_RED_CLEAR' ? 4.0 : 0.08;
    }
    if (amberMatRef.current) {
      amberMatRef.current.emissiveIntensity = s.signalState === 'AMBER' ? 4.0 : 0.08;
    }
    if (greenMatRef.current) {
      greenMatRef.current.emissiveIntensity =
        s.signalState === 'GREEN' || s.signalState === 'EVP_GREEN' ? 4.0 : 0.08;
    }

    // 9. Camera Perspectives
    if (camRef.current) {
      let target = new THREE.Vector3(s.x + 1.4, 5.2, 11.5);
      let look = new THREE.Vector3(s.x, 1.1, -24);
      if (cameraMode === 'DRIVER_POV') {
        target = new THREE.Vector3(s.x, isTwoWheeler ? 1.6 : 1.45, -0.5);
        look = new THREE.Vector3(s.x + steerPreview(s.heading), 1.25, -36);
      } else if (cameraMode === 'TOP_DOWN') {
        target = new THREE.Vector3(0, 38, 6);
        look = new THREE.Vector3(0, 0, -14);
      } else if (cameraMode === 'CINEMATIC') {
        target = new THREE.Vector3(Math.sin(t * 0.35) * 14 + s.x * 0.4, 10, 14 + Math.cos(t * 0.35) * 5);
        look = new THREE.Vector3(s.x, 1, -12);
      }
      camRef.current.position.lerp(target, 0.12);
      camRef.current.lookAt(look);
    }
  });

  function steerPreview(h: number) {
    return -h * 18;
  }

  return (
    <>
      <color attach="background" args={['#cfe4ff']} />
      <fog attach="fog" args={['#dbeafe', 65, 165]} />
      <PerspectiveCamera ref={camRef} makeDefault position={[-2.2, 5.2, 11.5]} fov={52} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[18, 36, 18]} intensity={1.2} castShadow />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -40]}>
        <planeGeometry args={[200, 320]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>

      {/* Main 2-Way Divided Asphalt Road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -40]}>
        <planeGeometry args={[16.6, 320]} />
        <meshStandardMaterial color="#334155" roughness={0.85} />
      </mesh>

      {/* Sidewalks */}
      <mesh position={[-9.8, 0.1, -40]}>
        <boxGeometry args={[3, 0.2, 320]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      <mesh position={[9.8, 0.1, -40]}>
        <boxGeometry args={[3, 0.2, 320]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>

      {/* Center Median Divider */}
      <mesh position={[0, 0.16, -40]}>
        <boxGeometry args={[0.55, 0.32, 320]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>

      {/* Scrolling Dashed Lane Markings */}
      <group ref={dashesRef}>
        {Array.from({ length: 18 }).map((_, i) => {
          const z = 32 - i * 16;
          return (
            <group key={i}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4.8, 0.02, z]}>
                <planeGeometry args={[0.14, 5.5]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.6, 0.02, z]}>
                <planeGeometry args={[0.14, 5.5]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.6, 0.02, z]}>
                <planeGeometry args={[0.14, 5.5]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Scrolling Urban Buildings & Streetlights */}
      <group ref={buildingsRef}>
        {Array.from({ length: 6 }).map((_, i) => {
          const z = 20 - i * 48;
          return (
            <group key={i}>
              <mesh position={[-17, 7 + (i % 3) * 3, z]}>
                <boxGeometry args={[10, 14 + (i % 3) * 6, 16]} />
                <meshStandardMaterial color={i % 2 === 0 ? '#64748b' : '#475569'} />
              </mesh>
              <mesh position={[17, 8 + ((i + 1) % 3) * 3.5, z - 12]}>
                <boxGeometry args={[10, 16 + ((i + 1) % 3) * 7, 16]} />
                <meshStandardMaterial color={i % 2 === 0 ? '#475569' : '#334155'} />
              </mesh>
              {/* Streetlight */}
              <mesh position={[-8.8, 3.2, z + 10]}>
                <cylinderGeometry args={[0.08, 0.1, 6.4, 8]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              <mesh position={[8.8, 3.2, z + 10]}>
                <cylinderGeometry args={[0.08, 0.1, 6.4, 8]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Repeating Signal Gantry, Stop Line, Zebra Crossing, Speed Sign & Pedestrians */}
      <group ref={junctionRef} position={[0, 0, -90]}>
        {/* Optional 4-Way Cross Road */}
        {modeCfg.isFourWay && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -9]}>
            <planeGeometry args={[120, 14]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        )}
        {/* White Stop Line on Inbound Side */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4.2, 0.03, 0]}>
          <planeGeometry args={[7.4, 0.45]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        {/* Zebra Crossing */}
        {[-6.2, -4.4, -2.6, -1.0, 1.4, 3.2, 5.0, 6.6].map((zx, i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[zx, 0.025, -2.6]}>
            <planeGeometry args={[0.9, 2.8]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.9} />
          </mesh>
        ))}
        {/* Waiting Pedestrians on Sidewalk */}
        <group position={[-9.2, 0, -2.6]}>
          <mesh position={[0, 0.8, 0]}>
            <capsuleGeometry args={[0.24, 0.8, 6, 10]} />
            <meshStandardMaterial color="#0ea5e9" />
          </mesh>
          <mesh position={[0, 1.5, 0]}>
            <sphereGeometry args={[0.18, 12, 12]} />
            <meshStandardMaterial color="#fed7aa" />
          </mesh>
        </group>

        {/* Overhead Signal Mast & Lenses */}
        <group position={[-9.0, 0, -1.0]}>
          <mesh position={[0, 3.5, 0]}>
            <cylinderGeometry args={[0.15, 0.18, 7.0, 12]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} />
          </mesh>
          <mesh position={[3.2, 6.6, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.11, 0.11, 6.4, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.7} />
          </mesh>
          <mesh position={[5.4, 5.8, 0]}>
            <boxGeometry args={[0.68, 1.9, 0.44]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[5.4, 6.4, 0.24]}>
            <sphereGeometry args={[0.19, 14, 14]} />
            <meshStandardMaterial ref={redMatRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={0.08} />
          </mesh>
          <mesh position={[5.4, 5.8, 0.24]}>
            <sphereGeometry args={[0.19, 14, 14]} />
            <meshStandardMaterial ref={amberMatRef} color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.08} />
          </mesh>
          <mesh position={[5.4, 5.2, 0.24]}>
            <sphereGeometry args={[0.19, 14, 14]} />
            <meshStandardMaterial ref={greenMatRef} color="#10b981" emissive="#10b981" emissiveIntensity={4.0} />
          </mesh>
        </group>

        {/* Speed Limit Sign */}
        <group position={[-9.0, 0, 14]}>
          <mesh position={[0, 1.8, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 3.6, 8]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
          <mesh position={[0, 3.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.62, 0.62, 0.08, 24]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
          <Html position={[0, 4.35, 0]} center distanceFactor={28} zIndexRange={[1, 6]}>
            <div className="px-2 py-0.5 rounded bg-white text-red-700 border-2 border-red-600 text-[10px] font-mono font-extrabold whitespace-nowrap shadow">
              {modeCfg.speedLimit} km/h
            </div>
          </Html>
        </group>
      </group>

      {/* Emergency Green Corridor Chevrons */}
      <group ref={corridorRef} visible={false}>
        {Array.from({ length: 12 }).map((_, i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-3.6, 0.05, 18 - i * 12]}>
            <planeGeometry args={[2.8, 1.4]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.55} />
          </mesh>
        ))}
      </group>

      {/* Player-Controlled Registered Vehicle */}
      <group ref={playerRef} position={[-3.6, 0, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[isTwoWheeler ? 1.0 : 1.7, isTwoWheeler ? 1.3 : 2.1, 28]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.85} />
        </mesh>
        <VehicleModel3D
          category={vehicle.category}
          color={vehicle.color}
          plate={vehicle.registration_number}
          showPlate
          isBraking={simRef.current.brake || simRef.current.handbrake}
        />
      </group>

      {/* Floating 3D Holographic e-Challan Tag */}
      {activeChallan && (
        <group ref={holoRef} position={[-3.6, 3.0, 0]}>
          <Html center distanceFactor={22} zIndexRange={[2, 9]}>
            <div className="px-3 py-1.5 rounded-xl bg-red-600 text-white border-2 border-white shadow-2xl text-center whitespace-nowrap">
              <div className="text-[10px] font-mono font-bold uppercase">
                SIMULATED e-CHALLAN · {activeChallan.id}
              </div>
              <div className="text-xs font-extrabold">
                {activeChallan.violation_type} · ₹{activeChallan.fine_inr}
              </div>
            </div>
          </Html>
        </group>
      )}

      {/* Same-Direction AI Vehicles (yield left during Ambulance EVP!) */}
      <group ref={inboundGroupRef}>
        {simRef.current.inboundCars.map((c) => (
          <group key={c.id} position={[c.x, 0, c.z]}>
            <VehicleModel3D category={c.category} color={c.color} />
          </group>
        ))}
      </group>

      {/* Opposing Traffic Vehicles */}
      <group ref={outboundGroupRef}>
        {simRef.current.outboundCars.map((c) => (
          <group key={c.id} position={[c.x, 0, c.z]} rotation={[0, Math.PI, 0]}>
            <VehicleModel3D category={c.category} color={c.color} />
          </group>
        ))}
      </group>

      {/* Emergency 108 Ambulance */}
      <group ref={ambRef} visible={false} position={[-3.6, 0, 48]}>
        <VehicleModel3D category="Bus" color="White" plate="TS 09 EM 108" showPlate />
        <mesh position={[-0.6, 2.7, -1.8]}>
          <boxGeometry args={[0.7, 0.25, 0.4]} />
          <meshStandardMaterial ref={sirenLeftRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={4} />
        </mesh>
        <mesh position={[0.6, 2.7, -1.8]}>
          <boxGeometry args={[0.7, 0.25, 0.4]} />
          <meshStandardMaterial ref={sirenRightRef} color="#3b82f6" emissive="#3b82f6" emissiveIntensity={4} />
        </mesh>
      </group>
    </>
  );
};

interface DrivingGame3DProps {
  vehicle: PersonalizedVehicleSpec;
  initialMode?: DrivingGameMode;
}

export const DrivingGame3D: React.FC<DrivingGame3DProps> = ({
  vehicle,
  initialMode = 'CITY_TRAFFIC',
}) => {
  const { accessToken } = useAuth();
  const [mode, setMode] = useState<DrivingGameMode>(initialMode);
  const [cameraMode, setCameraMode] = useState<DrivingCameraMode>('CHASE');
  const [soundOn, setSoundOn] = useState(true);
  const [aiVisionOn, setAiVisionOn] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeChallan, setActiveChallan] = useState<SimulatedChallan | null>(null);
  const [dossierChallan, setDossierChallan] = useState<SimulatedChallan | null>(null);
  const [evidenceImg, setEvidenceImg] = useState<string | null>(null);
  const [payingDossier, setPayingDossier] = useState(false);
  const [unackCount, setUnackCount] = useState(0);
  const [sessionChallans, setSessionChallans] = useState<SimulatedChallan[]>([]);
  const [flash, setFlash] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(true);

  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<GameSimState>(createInitialSim());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vehicleRef = useRef(vehicle);
  vehicleRef.current = vehicle;
  const vehicleId = vehicle.id;

  const [hud, setHud] = useState({
    speed: 0,
    dist: 0,
    signalState: 'GREEN' as GameSimState['signalState'],
    signalCountdown: 12,
    signalDistAhead: 90,
    evpPhase: 'IDLE' as GameSimState['evpPhase'],
    safetyScore: 100,
    violations: 0,
    signalsFollowed: 0,
    ambulancesYielded: 0,
    playerX: -3.6,
    ambRelZ: 45,
  });

  const playTone = useCallback(
    (freq: number, dur = 0.14, type: OscillatorType = 'sine') => {
      if (!soundOn) return;
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContext();
        }
        const ctx = audioCtxRef.current;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // Ignore audio autoplay restrictions
      }
    },
    [soundOn]
  );

  // Start backend driving session (keyed strictly on mode + vehicleId + accessToken so re-renders never reset sim!)
  const startSession = useCallback(
    async (selectedMode: DrivingGameMode) => {
      const v = vehicleRef.current;
      simRef.current = createInitialSim();
      setSessionChallans([]);
      setActiveChallan(null);
      setDossierChallan(null);
      setEvidenceImg(null);
      setUnackCount(0);
      setSummaryOpen(false);
      setIsRunning(true);
      if (!accessToken) return;
      try {
        const res = await fetch('/api/game/sessions', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            vehicle_id: v.id,
            vehicle_plate: v.registration_number,
            vehicle_category: v.category,
            mode: selectedMode,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setSessionId(data.id);
        }
      } catch {
        // Continue playable offline if backend unreachable
      }
    },
    [accessToken, vehicleId]
  );

  useEffect(() => {
    startSession(mode);
  }, [mode, startSession]);

  // Trigger Emergency Ambulance Corridor
  const triggerAmbulance = useCallback(async () => {
    const s = simRef.current;
    if (s.evpPhase !== 'IDLE') return;
    s.evpPhase = 'ALL_RED_CLEAR';
    s.evpTimer = 1.6;
    playTone(660, 0.25, 'sawtooth');
    if (accessToken) {
      fetch('/api/game/emergency/log', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          session_id: sessionId,
          ambulance_plate: 'TS 09 EM 108',
          approach_arm: 'SOUTH',
          destination: 'Apollo Hospital Jubilee Hills',
          preemption_status: 'CORRIDOR_ACTIVE',
        }),
      }).catch(() => {});
    }
  }, [accessToken, playTone, sessionId]);

  // Auto-trigger ambulance in AMBULANCE_CORRIDOR mode
  useEffect(() => {
    if (mode !== 'AMBULANCE_CORRIDOR') return;
    const t = setTimeout(() => {
      triggerAmbulance();
    }, 3000);
    return () => clearTimeout(t);
  }, [mode, triggerAmbulance]);

  const handleEmergencyCleared = useCallback(() => {
    if (!accessToken) return;
    fetch('/api/game/emergency/log', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        session_id: sessionId,
        ambulance_plate: 'TS 09 EM 108',
        approach_arm: 'SOUTH',
        destination: 'Apollo Hospital Jubilee Hills',
        preemption_status: 'CLEARED',
      }),
    }).catch(() => {});
  }, [accessToken, sessionId]);

  // Capture actual WebGL frame from the running 3D canvas as evidence PNG
  const captureEvidenceFrame = useCallback(() => {
    try {
      const c = canvasContainerRef.current?.querySelector('canvas');
      if (c) return c.toDataURL('image/png');
    } catch {
      // Ignore taint errors
    }
    return null;
  }, []);

  // Report Violation -> Server-Authoritative Deduplicated Simulated e-Challan + Pause & Dossier Modal
  const handleViolation = useCallback(
    async (violationType: string, signalState: string, note: string) => {
      const v = vehicleRef.current;
      const s = simRef.current;
      // Pause game immediately while violation dossier modal is shown
      s.running = false;
      s.throttle = false;
      s.brake = false;
      setIsRunning(false);
      s.violations += 1;
      s.challansCount += 1;
      s.safetyScore = Math.max(0, s.safetyScore - (violationType.includes('Ambulance') ? 20 : 10));
      setFlash(true);
      setTimeout(() => setFlash(false), 260);
      playTone(210, 0.28, 'square');
      const snap = captureEvidenceFrame();
      setEvidenceImg(snap);

      const dedupKey = `${sessionId || 'local'}:${violationType}:${Math.floor(s.simTime / 6)}`;
      const fallback: SimulatedChallan = {
        id: `SIM-${Math.floor(1000 + Math.random() * 9000)}`,
        violation_type: violationType,
        mv_act_section: violationType.includes('Ambulance')
          ? 'Section 194E MVA 2019'
          : violationType === 'Overspeeding'
          ? 'Section 183 MVA 2019'
          : 'Section 184 / 177 MVA 2019',
        fine_inr: violationType.includes('Ambulance') ? 10000 : violationType === 'Overspeeding' ? 1400 : 1000,
        vehicle_plate: v.registration_number,
        junction_name: MODE_INFO[mode].isFourWay ? 'Cyber Towers X Road' : 'HITEC City 2-Way Corridor',
        speed_kmh: Math.round(Math.abs(s.speed)),
        speed_limit_kmh: MODE_INFO[mode].speedLimit,
        signal_state: signalState,
        status: 'SIMULATED_ISSUED',
        created_at: new Date().toISOString(),
      };

      if (accessToken && sessionId) {
        try {
          const res = await fetch('/api/game/violations/report', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              session_id: sessionId,
              vehicle_id: v.id,
              vehicle_plate: v.registration_number,
              vehicle_category: v.category,
              violation_type: violationType,
              junction_name: fallback.junction_name,
              speed_kmh: fallback.speed_kmh,
              speed_limit_kmh: fallback.speed_limit_kmh,
              signal_state: signalState,
              evidence_note: note,
              dedup_key: dedupKey,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const ch: SimulatedChallan = data.challan;
            setActiveChallan(ch);
            setDossierChallan(ch);
            setSessionChallans((prev) => (data.deduplicated ? prev : [ch, ...prev]));
            return;
          }
        } catch {
          // Fall back to local simulated display
        }
      }

      setActiveChallan(fallback);
      setDossierChallan(fallback);
      setSessionChallans((prev) => [fallback, ...prev]);
    },
    [accessToken, captureEvidenceFrame, mode, playTone, sessionId]
  );

  const handleAcknowledgeResume = () => {
    setDossierChallan(null);
    setActiveChallan(null);
    simRef.current.running = true;
    setIsRunning(true);
  };

  const handleCloseDossierKeepUnack = () => {
    setDossierChallan(null);
    setUnackCount((c) => c + 1);
    simRef.current.running = true;
    setIsRunning(true);
  };

  const handlePayFromDossier = async () => {
    if (!dossierChallan) return;
    setPayingDossier(true);
    try {
      if (accessToken && !dossierChallan.id.startsWith('SIM-')) {
        const res = await fetch(`/api/game/challans/${dossierChallan.id}/pay`, {
          method: 'POST',
          credentials: 'include',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          const updated: SimulatedChallan = await res.json();
          setDossierChallan(updated);
          setSessionChallans((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
          return;
        }
      }
      const localPaid = { ...dossierChallan, status: 'SIMULATED_PAID' };
      setDossierChallan(localPaid);
      setSessionChallans((prev) => prev.map((c) => (c.id === localPaid.id ? localPaid : c)));
    } finally {
      setPayingDossier(false);
    }
  };

  // Sync HUD at 10 Hz
  useEffect(() => {
    const id = setInterval(() => {
      const s = simRef.current;
      setHud({
        speed: Math.round(Math.abs(s.speed)),
        dist: s.dist,
        signalState: s.signalState,
        signalCountdown: s.signalCountdown,
        signalDistAhead: Math.max(0, Math.round(s.signalDistAhead)),
        evpPhase: s.evpPhase,
        safetyScore: s.safetyScore,
        violations: s.violations,
        signalsFollowed: s.signalsFollowed,
        ambulancesYielded: s.ambulancesYielded,
        playerX: s.x,
        ambRelZ: s.ambRelZ,
      });
    }, 100);
    return () => clearInterval(id);
  }, []);

  // Keyboard Controls
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      const s = simRef.current;
      if (k === 'w' || k === 'arrowup') s.throttle = true;
      if (k === 's' || k === 'arrowdown') s.brake = true;
      if (k === 'a' || k === 'arrowleft') s.steerLeft = true;
      if (k === 'd' || k === 'arrowright') s.steerRight = true;
      if (k === ' ') s.handbrake = true;
      if (k === 'h') playTone(440, 0.22, 'sawtooth');
      if (k === 'e') triggerAmbulance();
      if (k === 'r') {
        s.x = -3.6;
        s.speed = 0;
        s.heading = 0;
      }
      if (k === 'c') {
        setCameraMode((prev) =>
          prev === 'CHASE' ? 'DRIVER_POV' : prev === 'DRIVER_POV' ? 'TOP_DOWN' : prev === 'TOP_DOWN' ? 'CINEMATIC' : 'CHASE'
        );
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const s = simRef.current;
      if (k === 'w' || k === 'arrowup') s.throttle = false;
      if (k === 's' || k === 'arrowdown') s.brake = false;
      if (k === 'a' || k === 'arrowleft') s.steerLeft = false;
      if (k === 'd' || k === 'arrowright') s.steerRight = false;
      if (k === ' ') s.handbrake = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [playTone, triggerAmbulance]);

  const finishSession = async () => {
    const s = simRef.current;
    s.running = false;
    setIsRunning(false);
    setSummaryOpen(true);
    const avgSpeed = s.speedSamples.length
      ? s.speedSamples.reduce((a, b) => a + b, 0) / s.speedSamples.length
      : Math.abs(s.speed);
    const xp = Math.max(20, Math.round(s.dist * 0.2 + s.signalsFollowed * 25 + s.ambulancesYielded * 40 - s.violations * 15));
    if (accessToken && sessionId) {
      fetch(`/api/game/sessions/${sessionId}/complete`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          distance_m: s.dist,
          avg_speed_kmh: avgSpeed,
          signals_followed: s.signalsFollowed,
          violations_count: s.violations,
          challans_count: s.challansCount,
          ambulances_yielded: s.ambulancesYielded,
          safety_score: s.safetyScore,
          xp_earned: xp,
          duration_sec: Math.round(s.simTime),
        }),
      }).catch(() => {});
    }
  };

  const gear =
    simRef.current.speed < -0.5 ? 'R' : hud.speed === 0 ? 'N' : `D${Math.min(5, Math.ceil(hud.speed / 22))}`;

  return (
    <div className="space-y-4">
      {/* Phase 6.4 Top Control Panel */}
      <div className="rs-light-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(MODE_INFO) as DrivingGameMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  mode === m
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:bg-slate-100'
                }`}
              >
                {MODE_INFO[m].title}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setCameraMode((prev) =>
                  prev === 'CHASE' ? 'DRIVER_POV' : prev === 'DRIVER_POV' ? 'TOP_DOWN' : prev === 'TOP_DOWN' ? 'CINEMATIC' : 'CHASE'
                )
              }
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-xs font-semibold cursor-pointer"
            >
              3D {cameraMode === 'CHASE' ? 'Chase Cam' : cameraMode}
            </button>
            <button
              type="button"
              onClick={() => setAiVisionOn((v) => !v)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                aiVisionOn ? 'bg-blue-600 text-white border-blue-700' : 'bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              AI Vision: {aiVisionOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold cursor-pointer"
            >
              Sound {soundOn ? 'ON' : 'OFF'}
            </button>
            <span className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold inline-flex items-center">
              Manual Driving
            </span>
            <button
              type="button"
              onClick={triggerAmbulance}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Siren className="w-4 h-4" />
              <span>Dispatch 108 Ambulance</span>
            </button>
            <button
              type="button"
              onClick={() => startSession(mode)}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Reset Simulation
            </button>
            <button
              type="button"
              onClick={finishSession}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              <span>End &amp; Score</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6 Live Top Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="rs-light-card p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">Speed</div>
          <div className="text-lg font-mono font-extrabold text-[#0F172A] tabular-nums">{hud.speed} km/h</div>
          <div className="text-[11px] text-[#475569]">Limit {MODE_INFO[mode].speedLimit} km/h</div>
        </div>
        <div className="rs-light-card p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">GLOSA Green Wave</div>
          <div className="text-lg font-mono font-extrabold text-emerald-700 tabular-nums">
            {Math.min(MODE_INFO[mode].speedLimit - 8, 42)} km/h
          </div>
          <div className="text-[11px] text-[#475569]">Next sig {hud.signalDistAhead}m</div>
        </div>
        <div className="rs-light-card p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">Traffic Signal</div>
          <div
            className={`text-lg font-mono font-extrabold ${
              hud.signalState === 'RED' || hud.signalState === 'ALL_RED_CLEAR'
                ? 'text-red-700'
                : hud.signalState === 'AMBER'
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {hud.signalState}
          </div>
          <div className="text-[11px] text-[#475569]">{hud.signalCountdown}s remaining</div>
        </div>
        <div className="rs-light-card p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">108 Ambulance</div>
          <div className="text-lg font-mono font-extrabold text-[#0F172A] tabular-nums">
            {hud.evpPhase === 'ACTIVE' ? `${Math.round(Math.abs(hud.ambRelZ))}m` : 'Standby'}
          </div>
          <div className="text-[11px] text-[#475569]">{hud.evpPhase === 'IDLE' ? 'Ready' : hud.evpPhase}</div>
        </div>
        <div className="rs-light-card p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">Safety Score</div>
          <div className="text-lg font-mono font-extrabold text-emerald-700 tabular-nums">
            {hud.safetyScore}/100
          </div>
          <div className="text-[11px] text-[#475569]">
            Grade {hud.safetyScore >= 90 ? 'A+' : hud.safetyScore >= 75 ? 'A' : hud.safetyScore >= 60 ? 'B' : 'C'}
          </div>
        </div>
        <div className="rs-light-card p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">Violations</div>
          <div className="text-lg font-mono font-extrabold text-red-700 tabular-nums">{hud.violations}</div>
          <div className="text-[11px] text-[#475569]">
            {unackCount > 0 ? `${unackCount} unack` : `${sessionChallans.length} challans`}
          </div>
        </div>
      </div>

      {/* Main Interactive 3D Game Viewport */}
      <div
        ref={canvasContainerRef}
        className="relative w-full h-[460px] sm:h-[520px] lg:h-[560px] rounded-3xl overflow-hidden border-2 border-slate-800 bg-slate-950 shadow-2xl"
      >
        <Canvas shadows dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }}>
          <DrivingWorld3D
            simRef={simRef}
            vehicle={vehicle}
            mode={mode}
            cameraMode={cameraMode}
            activeChallan={activeChallan}
            onViolation={handleViolation}
            onEmergencyCleared={handleEmergencyCleared}
          />
        </Canvas>

        {/* Camera Flash Effect on Violation */}
        {flash && <div className="pointer-events-none absolute inset-0 bg-white/75 z-30" />}

        {/* Top-Left: Signal Phase + Vehicle Badge */}
        <div className="absolute top-3 left-3 z-20 flex flex-col gap-2 max-w-[240px]">
          <div className="bg-slate-950/88 backdrop-blur-md border border-slate-700/80 rounded-2xl px-3.5 py-2 text-white flex items-center gap-3 shadow-xl">
            <span
              className={`w-4 h-4 rounded-full shrink-0 ${
                hud.signalState === 'GREEN' || hud.signalState === 'EVP_GREEN'
                  ? 'bg-emerald-400 shadow-[0_0_12px_#34d399]'
                  : hud.signalState === 'AMBER'
                  ? 'bg-amber-400 shadow-[0_0_12px_#fbbf24]'
                  : 'bg-red-500 shadow-[0_0_12px_#ef4444]'
              }`}
            />
            <div className="text-xs font-mono">
              <div className="font-bold tracking-wider">
                {hud.signalState} &bull; {hud.signalCountdown}s
              </div>
              <div className="text-[10px] text-slate-300">
                Stop line: {hud.signalDistAhead}m &bull; Limit {MODE_INFO[mode].speedLimit}
              </div>
            </div>
          </div>
          <div className="bg-amber-300 text-slate-950 border border-slate-900 rounded-lg px-2.5 py-1 text-[11px] font-mono font-extrabold shadow inline-flex items-center gap-1.5 w-fit">
            <span>{vehicle.registration_number}</span>
            <span className="text-[10px] font-semibold">({vehicle.category})</span>
          </div>
        </div>

        {/* Top-Right: Camera / Audio / Pause / Reset + Mini-Map */}
        <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setCameraMode((prev) =>
                  prev === 'CHASE' ? 'DRIVER_POV' : prev === 'DRIVER_POV' ? 'TOP_DOWN' : prev === 'TOP_DOWN' ? 'CINEMATIC' : 'CHASE'
                )
              }
              className="min-h-[38px] px-2.5 rounded-xl bg-slate-900/90 text-white border border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              title="Switch Camera (C)"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{cameraMode}</span>
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="w-9 h-9 rounded-xl bg-slate-900/90 text-white border border-slate-700 flex items-center justify-center cursor-pointer"
              title="Toggle Audio"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                simRef.current.running = !simRef.current.running;
                setIsRunning(simRef.current.running);
              }}
              className="w-9 h-9 rounded-xl bg-slate-900/90 text-white border border-slate-700 flex items-center justify-center cursor-pointer"
              title="Pause/Resume"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                simRef.current.x = -3.6;
                simRef.current.speed = 0;
              }}
              className="w-9 h-9 rounded-xl bg-slate-900/90 text-white border border-slate-700 flex items-center justify-center cursor-pointer"
              title="Reset Vehicle (R)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Live SVG Mini-Map */}
          <svg
            width="84"
            height="120"
            viewBox="0 0 84 120"
            className="rounded-xl bg-slate-950/85 border border-slate-700/80 shadow-xl hidden sm:block"
          >
            <rect x="24" y="0" width="36" height="120" fill="#334155" />
            <line x1="42" y1="0" x2="42" y2="120" stroke="#e2e8f0" strokeWidth="1.5" />
            <line
              x1="24"
              y1={Math.max(4, Math.min(116, 78 - hud.signalDistAhead * 0.6))}
              x2="42"
              y2={Math.max(4, Math.min(116, 78 - hud.signalDistAhead * 0.6))}
              stroke={hud.signalState === 'RED' ? '#ef4444' : '#10b981'}
              strokeWidth="3"
            />
            {hud.evpPhase === 'ACTIVE' && (
              <circle
                cx={34}
                cy={Math.max(6, Math.min(114, 78 + hud.ambRelZ * 0.9))}
                r="4.5"
                fill="#ef4444"
                stroke="#fff"
                strokeWidth="1.5"
              />
            )}
            <circle cx={42 + hud.playerX * 2.2} cy={78} r="4.5" fill="#10b981" stroke="#fff" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Emergency Green Corridor Active Banner */}
        {hud.evpPhase !== 'IDLE' && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-2xl bg-red-600/95 border-2 border-white text-white shadow-2xl flex items-center gap-2 whitespace-nowrap animate-pulse">
            <Siren className="w-4 h-4" />
            <span className="text-xs font-extrabold tracking-wide uppercase">
              {hud.evpPhase === 'ALL_RED_CLEAR'
                ? 'ALL-RED SAFE CLEARANCE — PREPARING CORRIDOR'
                : 'EMERGENCY GREEN CORRIDOR ACTIVE — YIELD LANE!'}
            </span>
          </div>
        )}

        {/* Instant Simulated e-Challan Toast */}
        {activeChallan && (
          <div className="absolute top-28 left-1/2 -translate-x-1/2 z-30 bg-slate-950/95 border-2 border-red-500 text-white rounded-2xl px-4 py-3 shadow-2xl max-w-sm w-[92%] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold text-red-400 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> TRAFFIC VIOLATION DETECTED
              </span>
              <span className="text-[10px] font-mono bg-red-500/20 text-red-300 px-2 py-0.5 rounded">
                SIMULATED
              </span>
            </div>
            <div className="text-sm font-bold">{activeChallan.violation_type} &bull; ₹{activeChallan.fine_inr}</div>
            <div className="text-xs text-slate-300 font-mono">
              {activeChallan.vehicle_plate} &bull; {activeChallan.mv_act_section}
            </div>
            <div className="pt-1">
              <Link
                to="/citizen/challans"
                className="text-xs font-semibold text-blue-300 hover:text-blue-200 underline"
              >
                View Simulated e-Challan →
              </Link>
            </div>
          </div>
        )}

        {/* Bottom HUD: Steering | Speedometer & Gear | Gas & Brake */}
        <div className="absolute bottom-3 inset-x-3 z-20 flex items-end justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onMouseDown={() => (simRef.current.steerLeft = true)}
              onMouseUp={() => (simRef.current.steerLeft = false)}
              onMouseLeave={() => (simRef.current.steerLeft = false)}
              onTouchStart={() => (simRef.current.steerLeft = true)}
              onTouchEnd={() => (simRef.current.steerLeft = false)}
              className="w-13 h-13 rounded-2xl bg-slate-900/90 border border-slate-700 text-white flex flex-col items-center justify-center active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5 text-emerald-400" />
              <span className="text-[9px] font-mono">LEFT</span>
            </button>
            <button
              type="button"
              onMouseDown={() => (simRef.current.steerRight = true)}
              onMouseUp={() => (simRef.current.steerRight = false)}
              onMouseLeave={() => (simRef.current.steerRight = false)}
              onTouchStart={() => (simRef.current.steerRight = true)}
              onTouchEnd={() => (simRef.current.steerRight = false)}
              className="w-13 h-13 rounded-2xl bg-slate-900/90 border border-slate-700 text-white flex flex-col items-center justify-center active:scale-95 cursor-pointer"
            >
              <ArrowRight className="w-5 h-5 text-emerald-400" />
              <span className="text-[9px] font-mono">RIGHT</span>
            </button>
          </div>

          <div className="hidden sm:flex bg-slate-950/90 backdrop-blur-md border border-slate-700/80 rounded-2xl px-5 py-2.5 text-white items-center gap-5 shadow-2xl">
            <div className="text-center">
              <div className="text-2xl font-mono font-extrabold tabular-nums leading-none">{hud.speed}</div>
              <div className="text-[10px] font-mono text-slate-400">KM/H</div>
            </div>
            <div className="h-8 w-px bg-slate-700" />
            <div className="text-center">
              <div className="text-lg font-mono font-bold text-blue-400 leading-none">{gear}</div>
              <div className="text-[10px] font-mono text-slate-400">GEAR</div>
            </div>
            <div className="h-8 w-px bg-slate-700" />
            <div className="text-center">
              <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums leading-none">
                {hud.safetyScore}
              </div>
              <div className="text-[10px] font-mono text-slate-400">SCORE</div>
            </div>
            <div className="h-8 w-px bg-slate-700" />
            <div className="text-center">
              <div className="text-sm font-mono font-bold tabular-nums leading-none">
                {(hud.dist / 1000).toFixed(2)} km
              </div>
              <div className="text-[10px] font-mono text-slate-400">DIST</div>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onMouseDown={() => (simRef.current.brake = true)}
              onMouseUp={() => (simRef.current.brake = false)}
              onMouseLeave={() => (simRef.current.brake = false)}
              onTouchStart={() => (simRef.current.brake = true)}
              onTouchEnd={() => (simRef.current.brake = false)}
              className="w-15 h-15 rounded-2xl bg-red-600/90 border border-red-400 text-white flex flex-col items-center justify-center active:scale-95 cursor-pointer font-bold"
            >
              <ArrowDown className="w-5 h-5" />
              <span className="text-[9px] font-mono">BRAKE</span>
            </button>
            <button
              type="button"
              onMouseDown={() => (simRef.current.throttle = true)}
              onMouseUp={() => (simRef.current.throttle = false)}
              onMouseLeave={() => (simRef.current.throttle = false)}
              onTouchStart={() => (simRef.current.throttle = true)}
              onTouchEnd={() => (simRef.current.throttle = false)}
              className="w-15 h-15 rounded-2xl bg-emerald-600/95 border border-emerald-400 text-white flex flex-col items-center justify-center active:scale-95 cursor-pointer font-bold"
            >
              <ArrowUp className="w-5 h-5" />
              <span className="text-[9px] font-mono">GAS</span>
            </button>
          </div>
        </div>

        {/* Phase 6.4 Centered Speed Radar & Signal e-Challan Dossier Modal */}
        {dossierChallan && (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white text-[#0F172A] rounded-3xl max-w-lg w-full border-2 border-red-500 shadow-2xl overflow-hidden">
              <div className="bg-red-600 text-white px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Camera className="w-5 h-5 shrink-0" />
                  <div>
                    <h2 className="text-base font-bold leading-tight">
                      Speed Radar &amp; Signal e-Challan Dossier
                    </h2>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-red-100">
                      SIMULATED TRAFFIC ENFORCEMENT NOTICE
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold bg-white/20 px-2 py-0.5 rounded">
                  {dossierChallan.status}
                </span>
              </div>

              <div className="p-5 space-y-4">
                {/* Captured Evidence Frame */}
                <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-900 h-40 flex items-center justify-center">
                  {evidenceImg ? (
                    <img src={evidenceImg} alt="Violation evidence frame" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-xs font-mono text-slate-300">Captured Simulation Frame</div>
                  )}
                  <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 bg-slate-950/85 text-white text-[10px] font-mono px-2.5 py-1 rounded-lg">
                    <span>{dossierChallan.vehicle_plate} &bull; {dossierChallan.violation_type}</span>
                    <span>{dossierChallan.speed_kmh} km/h &bull; {dossierChallan.signal_state}</span>
                  </div>
                </div>

                {/* Notice Details Table */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[#475569]">Notice ID</div>
                    <div className="font-mono font-bold">{dossierChallan.id}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[#475569]">Offense</div>
                    <div className="font-bold text-red-700">{dossierChallan.violation_type}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[#475569]">Vehicle Plate</div>
                    <div className="font-mono font-bold">{dossierChallan.vehicle_plate}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[#475569]">Recorded Speed</div>
                    <div className="font-mono font-bold">{dossierChallan.speed_kmh} / {dossierChallan.speed_limit_kmh} km/h</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[#475569]">Location</div>
                    <div className="font-semibold">{dossierChallan.junction_name}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200">
                    <div className="text-red-700">Simulated Fee</div>
                    <div className="font-mono font-extrabold text-red-800 text-sm">₹{dossierChallan.fine_inr}</div>
                  </div>
                </div>

                {/* 4 Action Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAcknowledgeResume}
                    className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Acknowledge &amp; Resume
                  </button>
                  <button
                    type="button"
                    disabled={payingDossier || dossierChallan.status === 'SIMULATED_PAID'}
                    onClick={handlePayFromDossier}
                    className="min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {dossierChallan.status === 'SIMULATED_PAID' ? 'Simulated Paid ✓' : 'Pay Online (Simulated)'}
                  </button>
                  <Link
                    to="/citizen/challans"
                    className="min-h-[44px] rounded-xl border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold flex items-center justify-center"
                  >
                    View Challan
                  </Link>
                  <button
                    type="button"
                    onClick={handleCloseDossierKeepUnack}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Session Complete Modal */}
        {summaryOpen && (
          <div className="absolute inset-0 z-40 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white text-[#0F172A] rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold text-xs uppercase tracking-wider">
                <Award className="w-5 h-5" /> Driving Session Complete
              </div>
              <h2 className="text-xl font-bold">
                {vehicle.manufacturer} {vehicle.model} ({vehicle.registration_number})
              </h2>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-xs text-[#475569]">Distance</div>
                  <div className="font-mono font-bold">{(hud.dist / 1000).toFixed(2)} km</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-xs text-[#475569]">Safety Score</div>
                  <div className="font-mono font-bold text-emerald-700">{hud.safetyScore}/100</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-xs text-[#475569]">Signals Followed</div>
                  <div className="font-mono font-bold">{hud.signalsFollowed}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-xs text-[#475569]">Simulated Challans</div>
                  <div className="font-mono font-bold text-red-700">{hud.violations}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => startSession(mode)}
                  className="flex-1 rs-btn-primary py-2.5 text-sm cursor-pointer"
                >
                  Drive Again
                </button>
                <Link
                  to="/citizen/challans"
                  className="flex-1 min-h-[44px] rounded-xl border border-[#CBD5E1] text-sm font-semibold flex items-center justify-center"
                >
                  View Challans
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mission Briefing & Dark Instant e-Challan Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rs-light-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
            <span>Mission Briefing &bull; {MODE_INFO[mode].title}</span>
          </div>
          <p className="text-xs text-[#475569]">{MODE_INFO[mode].desc}</p>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-mono text-[#0F172A] pt-1">
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">W/↑ Gas</span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">S/↓ Brake</span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">A/D Steer</span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">Space Handbrake</span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">C Camera</span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">H Horn</span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">E Ambulance</span>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 text-white space-y-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-red-400">
              Instant e-Challan Queue ({sessionChallans.length})
            </span>
            <Link to="/citizen/challans" className="text-xs font-semibold text-blue-400 hover:underline">
              Open Citizen e-Challan Portal →
            </Link>
          </div>
          {sessionChallans.length === 0 ? (
            <div className="text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-800 rounded-xl p-3">
              Clean driving so far! Violating a red light, speeding, or blocking the ambulance issues an instant simulated notice.
            </div>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {sessionChallans.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setDossierChallan(c)}
                  className="p-3 rounded-xl bg-slate-900 border border-red-500/50 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-800"
                >
                  <div>
                    <div className="font-bold text-white">{c.violation_type}</div>
                    <div className="text-slate-400 font-mono text-[10px]">
                      {c.vehicle_plate} &bull; {c.junction_name} &bull; SIMULATED
                    </div>
                  </div>
                  <span className="font-mono font-extrabold text-red-400">₹{c.fine_inr}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
