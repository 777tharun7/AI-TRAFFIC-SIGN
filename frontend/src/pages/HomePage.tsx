import React from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  Navigation,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PERSONAS } from '../types/auth';
import { getRoleLandingRoute } from '../config/rbac';
import { RoadSenseLogo } from '../components/RoadSenseLogo';

export const HomePage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const portalRoute = getRoleLandingRoute(user?.role);

  return (
    <div className="rs-light-page min-h-screen min-h-dvh flex flex-col overflow-x-hidden">
      {/* Top Navigation */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center rs-light-focus rounded-xl">
            <RoadSenseLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a href="#cyber-towers" className="hover:text-[#0F172A] min-h-[44px] inline-flex items-center">
              Cyber Towers 4-Way
            </a>
            <a href="#roles" className="hover:text-[#0F172A] min-h-[44px] inline-flex items-center">
              Role Capabilities
            </a>
            <Link to="/live_experience" className="hover:text-[#0F172A] min-h-[44px] inline-flex items-center">
              3D Studio
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated && user ? (
              <Link
                to={portalRoute}
                className="rs-btn-primary px-4 py-2 text-sm inline-flex items-center gap-2"
              >
                <UserIcon className="w-4 h-4" />
                <span>Open Portal</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] inline-flex items-center rs-light-focus"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rs-btn-primary px-4 py-2 text-sm hidden sm:inline-flex items-center gap-1.5"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EFF6FF] border border-blue-200 text-[#1D4ED8] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Hyderabad V2X &amp; 43-Class Traffic Intelligence</span>
            </div>

            <h1 className="text-[32px] sm:text-[42px] font-extrabold tracking-[-0.025em] text-[#0F172A] leading-[1.15]">
              Predictive Road Intelligence for Connected Vehicles &amp; Smart Junctions
            </h1>

            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-[62ch]">
              RoadSense AI unifies 43-class neural traffic sign recognition, numeric speed-limit OCR,
              5-state geospatial event lifecycles, and a 4-way Cyber Towers X Road adaptive signal digital twin.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <Link
                  to={portalRoute}
                  className="rs-btn-primary px-6 py-3 text-sm inline-flex items-center gap-2"
                >
                  <span>Open Your Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="rs-btn-primary px-6 py-3 text-sm inline-flex items-center gap-2"
                >
                  <span>Sign In to RoadSense AI</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              <Link
                to="/live_experience"
                className="min-h-[44px] px-5 py-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] inline-flex items-center gap-2 rs-light-focus"
              >
                <Navigation className="w-4 h-4 text-[#2563EB]" />
                <span>Preview 3D Cyber Towers</span>
              </Link>
            </div>
          </div>

          {/* Cyber Towers Highlight Card */}
          <div id="cyber-towers" className="lg:col-span-5">
            <div className="rs-light-card p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[18px] font-bold text-[#0F172A]">Cyber Towers X Road</h2>
                    <p className="text-xs text-[#475569] font-mono tabular-nums">
                      17.44887°N, 78.38103°E • HITEC City
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  4-Way Twin
                </span>
              </div>

              <div className="space-y-3 text-sm text-[#475569]">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>PCU-weighted AI adaptive signal controller across North, South, East, and West approaches.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>108 Ambulance EVP preemption clearing conflicting arms to ALL_RED automatically.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Camera className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                  <span>Two-stage ONNX vision + Tesseract speed OCR with downloadable evidence PNGs.</span>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs font-mono text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                  Argon2 + HttpOnly Sessions
                </span>
                <span>Telangana GO No. 27</span>
              </div>
            </div>
          </div>
        </section>

        {/* Role-Specific Capabilities */}
        <section id="roles" className="bg-white border-t border-[#E2E8F0] py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-[24px] sm:text-[28px] font-bold text-[#0F172A] tracking-tight">
                Built for Every Road Intelligence Role
              </h2>
              <p className="text-sm sm:text-base text-[#475569]">
                Role-scoped access across Traffic Operations, Enforcement Officers, Citizen Drivers, and System Administrators.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {PERSONAS.map((persona) => (
                <div key={persona.role} className="rs-light-card p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full ${persona.badgeClassName}`}>
                      {persona.displayName}
                    </span>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      {persona.description}
                    </p>
                  </div>
                  <ul className="space-y-1.5 pt-3 border-t border-[#E2E8F0] text-xs text-[#0F172A]">
                    {persona.capabilities.map((cap) => (
                      <li key={cap} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
