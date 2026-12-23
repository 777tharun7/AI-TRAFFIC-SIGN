import React, { useState } from 'react';
import { Link } from 'react-router';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CheckCircle2, Edit3, Navigation, Plus, Trash2, Upload, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PersonalizedVehicleSpec, VehicleModel3D } from './VehicleModels3D';

export interface CitizenVehicle extends PersonalizedVehicleSpec {
  user_id: string;
  photo_data_url?: string;
  is_primary: boolean;
  created_at: string;
}

const VEHICLE_CATEGORIES = [
  'Motorcycle',
  'Scooter',
  'Car',
  'Electric Car',
  'Electric Scooter',
  'Auto Rickshaw',
  'Electric Auto',
  'Taxi',
  'Bus',
  'Truck',
  'Other',
];

const FUEL_TYPES = ['Petrol', 'Diesel', 'Electric', 'CNG', 'Hybrid'];
const COLORS = ['Black', 'White', 'Silver', 'Blue', 'Red', 'Grey', 'Yellow', 'Green'];

interface CitizenVehicleManagerProps {
  vehicles: CitizenVehicle[];
  onRefresh: () => Promise<void>;
}

export const CitizenVehicleManager: React.FC<CitizenVehicleManagerProps> = ({
  vehicles,
  onRefresh,
}) => {
  const { accessToken } = useAuth();
  const [showForm, setShowForm] = useState(vehicles.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [category, setCategory] = useState('Motorcycle');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('Black');
  const [regNumber, setRegNumber] = useState('');
  const [fuelType, setFuelType] = useState('Petrol');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryVehicle = vehicles.find((v) => v.is_primary) || vehicles[0] || null;

  const openEdit = (v: CitizenVehicle) => {
    setEditingId(v.id);
    setCategory(v.category);
    setManufacturer(v.manufacturer);
    setModel(v.model);
    setColor(v.color);
    setRegNumber(v.registration_number);
    setFuelType(v.fuel_type);
    setPhotoDataUrl(v.photo_data_url || '');
    setShowForm(true);
    setError(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setCategory('Motorcycle');
    setManufacturer('');
    setModel('');
    setColor('Black');
    setRegNumber('');
    setFuelType('Petrol');
    setPhotoDataUrl('');
    setError(null);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setError(null);
    setSubmitting(true);

    try {
      const url = editingId ? `/api/vehicles/my/${editingId}` : '/api/vehicles/my';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          category,
          manufacturer,
          model,
          color,
          registration_number: regNumber,
          fuel_type: fuelType,
          photo_data_url: photoDataUrl,
          is_primary: true,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Could not save vehicle');
      }
      await onRefresh();
      setShowForm(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vehicle save error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetPrimary = async (id: string) => {
    if (!accessToken) return;
    await fetch(`/api/vehicles/my/${id}/primary`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    await onRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!accessToken) return;
    await fetch(`/api/vehicles/my/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Primary Vehicle Highlight Card */}
      {primaryVehicle && (
        <div className="rs-light-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            {primaryVehicle.photo_data_url ? (
              <img
                src={primaryVehicle.photo_data_url}
                alt={primaryVehicle.model}
                className="w-24 h-24 rounded-2xl object-cover border border-[#E2E8F0] shrink-0"
              />
            ) : (
              <div className="w-28 h-24 rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden shrink-0">
                <Canvas camera={{ position: [3.2, 2.2, 3.8], fov: 42 }}>
                  <ambientLight intensity={1.1} />
                  <directionalLight position={[4, 6, 4]} intensity={1.2} />
                  <VehicleModel3D
                    category={primaryVehicle.category}
                    color={primaryVehicle.color}
                    plate={primaryVehicle.registration_number}
                  />
                  <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={2.5} />
                </Canvas>
              </div>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  MY VEHICLE
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Primary Vehicle
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                {primaryVehicle.manufacturer} {primaryVehicle.model}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#475569]">
                <span>
                  Registration:{' '}
                  <strong className="font-mono text-[#0F172A]">{primaryVehicle.registration_number}</strong>
                </span>
                <span>Category: <strong className="text-[#0F172A]">{primaryVehicle.category}</strong></span>
                <span>Colour: <strong className="text-[#0F172A]">{primaryVehicle.color}</strong></span>
                <span>Fuel: <strong className="text-[#0F172A]">{primaryVehicle.fuel_type}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/citizen/corridor"
              className="rs-btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2"
            >
              <Navigation className="w-4 h-4" />
              <span>Enter 3D Simulation</span>
            </Link>
            <button
              type="button"
              onClick={() => openEdit(primaryVehicle)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit</span>
            </button>
          </div>
        </div>
      )}

      {/* Garage List + Add Vehicle Button */}
      <div className="rs-light-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <h3 className="text-[16px] font-semibold text-[#0F172A]">
              {vehicles.length === 0 ? 'Register Your Vehicle' : `My Registered Vehicles (${vehicles.length})`}
            </h3>
            <p className="text-sm text-[#475569]">
              Your primary vehicle spawns in the 3D Two-Way and Four-Way simulations with your number plate.
            </p>
          </div>
          {!showForm && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="rs-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Vehicle</span>
            </button>
          )}
        </div>

        {vehicles.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {vehicles.map((v) => (
              <div
                key={v.id}
                className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                  v.is_primary ? 'bg-[#EFF6FF]/60 border-[#2563EB]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#0F172A] truncate">
                    {v.manufacturer} {v.model} ({v.category})
                  </div>
                  <div className="text-xs font-mono text-[#475569]">
                    {v.registration_number} &bull; {v.color} &bull; {v.fuel_type}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!v.is_primary && (
                    <button
                      type="button"
                      onClick={() => handleSetPrimary(v.id)}
                      className="min-h-[44px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer"
                    >
                      Set Primary
                    </button>
                  )}
                  {v.is_primary && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 px-2">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Primary
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(v.id)}
                    aria-label={`Remove ${v.registration_number}`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Onboarding / Edit Form */}
        {showForm && (
          <form onSubmit={handleSubmit} className="pt-2 space-y-4 border-t border-[#E2E8F0]">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F172A]">Vehicle Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-sm bg-white"
                >
                  {VEHICLE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F172A]">Manufacturer</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Royal Enfield / Tata"
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  className="w-full min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F172A]">Model</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Classic 350 / Nexon EV"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F172A]">Registration Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. TS 08 AB 1234"
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
                  className="w-full min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-sm font-mono uppercase"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F172A]">Color</label>
                <select
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-full min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-sm bg-white"
                >
                  {COLORS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0F172A]">Fuel Type</label>
                <select
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value)}
                  className="w-full min-h-[44px] px-3 border border-[#CBD5E1] rounded-xl text-sm bg-white"
                >
                  {FUEL_TYPES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-[#2563EB]" />
                <span>{photoDataUrl ? 'Photo Attached ✓' : 'Upload Vehicle Photo (Optional)'}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>

              <div className="flex items-center gap-2">
                {vehicles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      resetForm();
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#475569] cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="rs-btn-primary px-6 py-2.5 text-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editingId ? 'Update Vehicle' : 'Save Vehicle'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
