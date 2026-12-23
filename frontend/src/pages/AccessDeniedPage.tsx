import React from 'react';
import { Link } from 'react-router';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleLandingRoute } from '../config/rbac';

export const AccessDeniedPage: React.FC = () => {
  const { user } = useAuth();
  const homePath = getRoleLandingRoute(user?.role);

  return (
    <div className="rs-light-page min-h-screen min-h-dvh flex items-center justify-center p-6">
      <div className="rs-light-card max-w-md w-full p-8 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-[#0F172A]">403 — Access Denied</h1>
        <p className="text-sm text-[#475569] leading-relaxed">
          Your current account role (<span className="font-mono font-semibold text-[#0F172A]">{user?.role || 'guest'}</span>) does not have permission to view this portal.
        </p>
        <Link
          to={homePath}
          className="rs-btn-primary px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 w-full"
        >
          <span>Return to Your Portal</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
};
