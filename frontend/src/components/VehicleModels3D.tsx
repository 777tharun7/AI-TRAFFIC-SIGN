import React from 'react';
import { Html } from '@react-three/drei';

export interface PersonalizedVehicleSpec {
  id: string;
  category: string;
  manufacturer: string;
  model: string;
  color: string;
  registration_number: string;
  fuel_type: string;
}

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#1e293b',
  white: '#f8fafc',
  silver: '#cbd5e1',
  grey: '#64748b',
  gray: '#64748b',
  red: '#dc2626',
  blue: '#2563eb',
  green: '#16a34a',
  yellow: '#eab308',
  orange: '#ea580c',
  teal: '#0d9488',
};

export function resolveVehicleColor(color: string | undefined): string {
  if (!color) return '#3b82f6';
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) return trimmed;
  return COLOR_HEX_MAP[trimmed.toLowerCase()] || '#3b82f6';
}

interface VehicleModel3DProps {
  category: string;
  color?: string;
  plate?: string;
  showPlate?: boolean;
  isBraking?: boolean;
}

export const VehicleModel3D: React.FC<VehicleModel3DProps> = ({
  category,
  color,
  plate,
  showPlate = false,
  isBraking = false,
}) => {
  const bodyColor = resolveVehicleColor(color);
  const norm = category.toLowerCase();

  const isTwoWheeler =
    norm.includes('motorcycle') || norm.includes('scooter') || norm.includes('bike') || norm === 'two_wheeler';
  const isAuto = norm.includes('auto');
  const isBus = norm.includes('bus');
  const isTruck = norm.includes('truck');
  const isTaxi = norm.includes('taxi');

  const plateTag = showPlate && plate ? (
    <Html position={[0, isBus ? 3.2 : isTwoWheeler ? 1.8 : 1.9, 0]} center distanceFactor={22} zIndexRange={[1, 8]}>
      <div className="px-2 py-0.5 rounded bg-amber-300 text-slate-950 border border-slate-900 text-[10px] font-mono font-extrabold tracking-wider whitespace-nowrap shadow-md">
        {plate}
      </div>
    </Html>
  ) : null;

  if (isTwoWheeler) {
    return (
      <group>
        {/* Front & Rear Wheels */}
        <mesh position={[0, 0.32, -0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.32, 0.32, 0.16, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.32, 0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.32, 0.32, 0.16, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.8} />
        </mesh>
        {/* Frame / Tank */}
        <mesh position={[0, 0.62, 0]} castShadow>
          <boxGeometry args={[0.36, 0.38, 1.35]} />
          <meshStandardMaterial color={bodyColor} metalness={0.5} roughness={0.3} />
        </mesh>
        {/* Handlebar */}
        <mesh position={[0, 0.92, -0.42]}>
          <boxGeometry args={[0.72, 0.08, 0.08]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} />
        </mesh>
        {/* Rider + Helmet */}
        <mesh position={[0, 1.05, 0.1]}>
          <boxGeometry args={[0.42, 0.55, 0.4]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 1.48, 0.05]}>
          <sphereGeometry args={[0.2, 14, 14]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.25} />
        </mesh>
        {/* Headlight */}
        <mesh position={[0, 0.78, -0.7]}>
          <sphereGeometry args={[0.1, 10, 10]} />
          <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={2.5} />
        </mesh>
        {plateTag}
      </group>
    );
  }

  if (isAuto) {
    return (
      <group>
        {/* 3 Wheels */}
        <mesh position={[0, 0.28, -0.95]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.28, 0.28, 0.18, 14]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[-0.6, 0.28, 0.75]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.28, 0.28, 0.18, 14]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0.6, 0.28, 0.75]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.28, 0.28, 0.18, 14]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {/* Lower Body (Green/Teal or User Color) */}
        <mesh position={[0, 0.65, 0]} castShadow>
          <boxGeometry args={[1.3, 0.6, 2.3]} />
          <meshStandardMaterial color={color ? bodyColor : '#16a34a'} roughness={0.4} />
        </mesh>
        {/* Canopy Top */}
        <mesh position={[0, 1.32, 0.15]}>
          <boxGeometry args={[1.26, 0.75, 1.7]} />
          <meshStandardMaterial color="#eab308" roughness={0.35} />
        </mesh>
        {plateTag}
      </group>
    );
  }

  if (isBus) {
    return (
      <group>
        {[
          [-1.05, 0.42, -2.3],
          [1.05, 0.42, -2.3],
          [-1.05, 0.42, 2.3],
          [1.05, 0.42, 2.3],
        ].map(([wx, wy, wz], idx) => (
          <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.42, 0.42, 0.26, 16]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        ))}
        <mesh position={[0, 1.45, 0]} castShadow>
          <boxGeometry args={[2.2, 2.1, 7.4]} />
          <meshStandardMaterial color={color ? bodyColor : '#dc2626'} roughness={0.35} />
        </mesh>
        {/* Window Strip */}
        <mesh position={[0, 1.85, 0]}>
          <boxGeometry args={[2.24, 0.65, 6.6]} />
          <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.15} />
        </mesh>
        {plateTag}
      </group>
    );
  }

  if (isTruck) {
    return (
      <group>
        {[
          [-0.95, 0.4, -1.7],
          [0.95, 0.4, -1.7],
          [-0.95, 0.4, 1.6],
          [0.95, 0.4, 1.6],
        ].map(([wx, wy, wz], idx) => (
          <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.4, 0.4, 0.24, 14]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        ))}
        {/* Cab */}
        <mesh position={[0, 1.1, -1.65]} castShadow>
          <boxGeometry args={[1.95, 1.4, 1.6]} />
          <meshStandardMaterial color={bodyColor} roughness={0.4} />
        </mesh>
        {/* Cargo Container */}
        <mesh position={[0, 1.35, 0.85]} castShadow>
          <boxGeometry args={[2.1, 1.9, 3.4]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
        </mesh>
        {plateTag}
      </group>
    );
  }

  // Default: Car / Electric Car / Taxi / Other
  return (
    <group>
      {/* 4 Wheels */}
      {[
        [-0.86, 0.32, -1.25],
        [0.86, 0.32, -1.25],
        [-0.86, 0.32, 1.25],
        [0.86, 0.32, 1.25],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.32, 0.32, 0.22, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.75} />
        </mesh>
      ))}
      {/* Chassis */}
      <mesh position={[0, 0.56, 0]} castShadow>
        <boxGeometry args={[1.82, 0.58, 3.9]} />
        <meshStandardMaterial color={isTaxi ? '#facc15' : bodyColor} metalness={0.45} roughness={0.28} />
      </mesh>
      {/* Cabin & Glass */}
      <mesh position={[0, 1.05, 0.15]} castShadow>
        <boxGeometry args={[1.5, 0.48, 2.05]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.18} />
      </mesh>
      {/* Taxi Roof Sign */}
      {isTaxi && (
        <mesh position={[0, 1.38, 0.1]}>
          <boxGeometry args={[0.5, 0.16, 0.25]} />
          <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={1.2} />
        </mesh>
      )}
      {/* Headlights */}
      <mesh position={[-0.6, 0.56, -1.96]}>
        <boxGeometry args={[0.32, 0.15, 0.05]} />
        <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={2.4} />
      </mesh>
      <mesh position={[0.6, 0.56, -1.96]}>
        <boxGeometry args={[0.32, 0.15, 0.05]} />
        <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={2.4} />
      </mesh>
      {/* Rear Brake / Tail Lights */}
      <mesh position={[-0.62, 0.58, 1.96]}>
        <boxGeometry args={[0.34, 0.16, 0.06]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={isBraking ? 4.0 : 0.7} />
      </mesh>
      <mesh position={[0.62, 0.58, 1.96]}>
        <boxGeometry args={[0.34, 0.16, 0.06]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={isBraking ? 4.0 : 0.7} />
      </mesh>
      {plateTag}
    </group>
  );
};
