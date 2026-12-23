import React, { useState, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User as UserIcon,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Activity,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PERSONAS } from '../types/auth';
import { getRoleLandingRoute } from '../config/rbac';
import { RoadSenseLogo } from '../components/RoadSenseLogo';

interface LoginPageProps {
  initialMode?: 'login' | 'register';
}

const isLocalDevHost = (): boolean => {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  return (isDev && (h === 'localhost' || h === '127.0.0.1')) || h.endsWith('github.io');
};

function evaluatePasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { score, label: 'Weak', color: 'bg-red-500' };
  if (score === 2) return { score, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score, label: 'Good', color: 'bg-blue-600' };
  return { score, label: 'Strong', color: 'bg-emerald-600' };
}

export const LoginPage: React.FC<LoginPageProps> = ({ initialMode = 'login' }) => {
  const { login, register, error, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const showDevDemo = useMemo(() => isLocalDevHost(), []);
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setLocalError(null);
    clearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setLocalError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const loggedInUser =
        mode === 'login'
          ? await login({ email: email.trim(), password })
          : await register({
              full_name: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password,
              role: 'citizen',
            });
      const roleLanding = getRoleLandingRoute(loggedInUser.role);
      const dest = fromPath && fromPath.startsWith(roleLanding) ? fromPath : roleLanding;
      navigate(dest, { replace: true });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setLocalError(null);
    clearError();
    setEmail(demoEmail);
    setPassword(demoPassword);
    setSubmitting(true);
    try {
      const loggedInUser = await login({ email: demoEmail, password: demoPassword });
      navigate(getRoleLandingRoute(loggedInUser.role), { replace: true });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || error;

  return (
    <div className="rs-light-page min-h-screen min-h-dvh flex flex-col lg:flex-row overflow-x-hidden">
      {/* Left Column — White Authentication Panel */}
      <div className="w-full lg:w-[52%] bg-white flex flex-col justify-center px-5 py-8 sm:px-10 md:px-14 lg:px-16">
        <div className="w-full max-w-md mx-auto space-y-6">
          {/* Brand Mark */}
          <div className="flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2.5 rs-light-focus rounded-xl py-1">
              <RoadSenseLogo size="md" />
            </Link>
            <Link
              to="/"
              className="min-h-[44px] px-3 inline-flex items-center text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-xl rs-light-focus"
            >
              Back to Home
            </Link>
          </div>

          {/* Heading */}
          <div className="space-y-1.5">
            <h1 className="text-[26px] sm:text-[30px] font-bold tracking-[-0.02em] text-[#0F172A] leading-tight">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              {mode === 'login'
                ? 'Sign in to access your RoadSense AI profile, Cyber Towers 4-Way junction twin, and enforcement tools.'
                : 'Register for RoadSense AI to save preferred junctions, inspect advisories, and manage your driver profile.'}
            </p>
          </div>

          {/* Accessible Error Banner */}
          {displayError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{displayError}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-fullname" className="block text-sm font-medium text-[#0F172A]">
                  Full name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Devanboina Tharun"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-white border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] placeholder:text-slate-500 rs-light-focus"
                  />
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-phone" className="block text-sm font-medium text-[#0F172A]">
                  Mobile number <span className="text-xs font-normal text-[#475569]">(for SMS &amp; WhatsApp e-Challan alerts)</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-white border border-[#CBD5E1] rounded-xl text-sm font-mono text-[#0F172A] placeholder:text-slate-500 rs-light-focus"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-sm font-medium text-[#0F172A]">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@roadsense-ai.local"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-white border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] placeholder:text-slate-500 rs-light-focus"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569]">
                New accounts are registered as <span className="font-semibold text-[#0F172A]">Citizen Driver</span>. Operator and Inspector accounts are provisioned by System Administration.
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-sm font-medium text-[#0F172A]">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'}
                  className="w-full min-h-[44px] pl-10 pr-12 py-2.5 bg-white border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] placeholder:text-slate-500 rs-light-focus"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-r-xl rs-light-focus cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {mode === 'register' && password.length > 0 && (
                <div className="pt-1 space-y-1">
                  <div className="flex gap-1 h-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`flex-1 rounded-full ${
                          strength.score >= step ? strength.color : 'bg-[#E2E8F0]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-[#475569]">
                    Strength: <span className="font-semibold text-[#0F172A]">{strength.label}</span>
                  </p>
                </div>
              )}
            </div>

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-confirm-password" className="block text-sm font-medium text-[#0F172A]">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-white border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] placeholder:text-slate-500 rs-light-focus"
                  />
                </div>
              </div>
            )}

            {mode === 'login' && (
              <p className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5">
                Sessions stay active on this device using an HttpOnly rotating refresh cookie — access tokens never touch localStorage.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rs-btn-primary px-4 py-3 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
                </>
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Toggle Login / Register */}
          <div className="text-center text-sm text-[#475569]">
            {mode === 'login' ? (
              <span>
                New to RoadSense AI?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] underline underline-offset-2 cursor-pointer min-h-[44px] px-1"
                >
                  Create an account
                </button>
              </span>
            ) : (
              <span>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] underline underline-offset-2 cursor-pointer min-h-[44px] px-1"
                >
                  Sign in
                </button>
              </span>
            )}
          </div>

          {/* Localhost-Only Dev Demo Persona Chips */}
          {showDevDemo && mode === 'login' && (
            <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">
                  Quick Local Personas
                </span>
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  DEV DEMO
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PERSONAS.map((p) => (
                  <button
                    key={p.role}
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      p.devDemo && handleDevDemoLogin(p.devDemo.email, p.devDemo.passwordHint)
                    }
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#2563EB] text-left transition-colors cursor-pointer rs-light-focus"
                  >
                    <span className="block text-xs font-semibold text-[#0F172A]">
                      {p.shortLabel}
                    </span>
                    <span className="block text-[11px] text-[#475569] truncate">
                      {p.displayName}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Column — Cobalt Gradient Visual Showcase */}
      <div className="hidden lg:flex lg:w-[48%] bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#1E3A8A] p-12 flex-col justify-between text-white relative overflow-hidden">
        <div className="space-y-2 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 border border-white/25 text-xs font-semibold">
            <MapPin className="w-3.5 h-3.5" />
            <span>Hyderabad Flagship Corridor</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight !text-white">
            Cyber Towers X Road
          </h2>
          <p className="text-sm text-blue-100 font-mono tabular-nums">
            17.44887°N &bull; 78.38103°E &bull; HITEC City, Madhapur
          </p>
        </div>

        {/* Frosted-White Traffic Intelligence Preview Card */}
        <div className="bg-white/95 text-[#0F172A] rounded-2xl p-6 shadow-2xl border border-white/60 space-y-4 relative z-10 max-w-md">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#2563EB]" />
              <span className="text-sm font-bold text-[#0F172A]">4-Way Signal Intelligence</span>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              Illustrative Preview
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="text-[#475569] block">Adaptive Signal</span>
              <span className="text-base font-bold text-emerald-700 font-mono tabular-nums">
                AI PCU Active
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="text-[#475569] block">Sample Wait Delta</span>
              <span className="text-base font-bold text-[#2563EB] font-mono tabular-nums">
                -28% vs Fixed
              </span>
            </div>
          </div>

          <div className="space-y-1.5 text-xs text-[#475569]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>43-Class IRC / GTSRB Neural Vision + Speed OCR</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>108 Ambulance EVP Corridor Preemption</span>
            </div>
          </div>
        </div>

        {/* Security Badge */}
        <div className="flex items-center gap-2.5 text-xs font-mono text-blue-100 relative z-10">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>Argon2 + HttpOnly Rotating Sessions</span>
        </div>
      </div>
    </div>
  );
};
