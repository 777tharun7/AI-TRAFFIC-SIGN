import React, { useEffect, useState, useCallback, lazy, Suspense } from 'react';
import { HashRouter, Routes, Route, useNavigate, useLocation, Navigate } from 'react-router';
import { GlobalErrorBoundary } from './components/GlobalErrorBoundary';

const Toom4WayAppShell = lazy(() => import('./components/Toom4WayAppShell').then(m => ({ default: m.Toom4WayAppShell })));
const Toom4WayPublicHome = lazy(() => import('./components/Toom4WayPublicHome').then(m => ({ default: m.Toom4WayPublicHome })));

import { ForgotPasswordView, VerifyEmailView } from './components/auth/AuthPages';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { CitizenPortalPage } from './pages/portals/CitizenPortalPage';
import { OperatorPortalPage } from './pages/portals/OperatorPortalPage';
import { InspectorPortalPage } from './pages/portals/InspectorPortalPage';
import { AdminPortalPage } from './pages/portals/AdminPortalPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { getRoleLandingRoute } from './config/rbac';
import { CookieSettingsView, PrivacyPolicyView, TermsOfServiceView } from './components/legal/LegalPages';
import { api } from './services/api';
import { VehicleState, VirtualRIU, TrafficSignal } from './types';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthProvider as LegacyAuthProvider } from './contexts/AuthContext';

const Loader = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-[#0F172A]">
    <div className="text-base font-medium flex items-center gap-3">
      <span className="w-6 h-6 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
      <span>Loading module...</span>
    </div>
  </div>
);

const PublicHomeRoute: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [vehicle, setVehicle] = useState<VehicleState | null>(null);
  const [rius, setRius] = useState<VirtualRIU[]>([]);
  const [signals, setSignals] = useState<TrafficSignal[]>([]);

  useEffect(() => {
    Promise.all([
      api.getVehicles().catch(() => []),
      api.getRIUs().catch(() => []),
      api.getSignals().catch(() => []),
    ]).then(([vList, rList, sList]) => {
      if (vList && vList.length > 0) setVehicle(vList[0]);
      if (rList) setRius(rList);
      if (sList) setSignals(sList);
    });
  }, []);

  const handleNavigateTab = useCallback(
    (tabId: string) => {
      if (tabId === 'login') {
        navigate('/login');
        return;
      }
      navigate(isAuthenticated ? '/' + tabId : '/login');
    },
    [isAuthenticated, navigate]
  );

  return (
    <Suspense fallback={<Loader />}>
      <Toom4WayPublicHome
        vehicle={vehicle}
        rius={rius}
        signals={signals}
        onNavigateTab={handleNavigateTab}
        onControl={() => {}}
        onSelectPersona={() => navigate('/login')}
      />
    </Suspense>
  );
};

const StudioWrapper: React.FC<{ initialView?: string }> = ({ initialView }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [vehicle, setVehicle] = useState<VehicleState | null>(null);
  const [rius, setRius] = useState<VirtualRIU[]>([]);
  const [signals, setSignals] = useState<TrafficSignal[]>([]);

  useEffect(() => {
    Promise.all([
      api.getVehicles().catch(() => []),
      api.getRIUs().catch(() => []),
      api.getSignals().catch(() => []),
    ]).then(([vList, rList, sList]) => {
      if (vList && vList.length > 0) setVehicle(vList[0]);
      if (rList) setRius(rList);
      if (sList) setSignals(sList);
    });
  }, [location.pathname]);

  return (
    <Suspense fallback={<Loader />}>
      <Toom4WayAppShell
        vehicle={vehicle}
        rius={rius}
        signals={signals}
        onNavigate={(view: string) => navigate('/' + view)}
        initialView={initialView}
      />
    </Suspense>
  );
};

const RoleRedirectProfile: React.FC = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`${getRoleLandingRoute(user.role)}/profile`} replace />;
};

const AppRoutes: React.FC = () => {
  const navigate = useNavigate();

  return (
    <Routes>
      {/* Light-Theme Public Home & Showcase */}
      <Route path="/" element={<HomePage />} />
      <Route path="/home" element={<HomePage />} />
      <Route path="/public_showcase" element={<PublicHomeRoute />} />

      {/* Light-Theme Authentication & Legal Pages */}
      <Route path="/login" element={<LoginPage initialMode="login" />} />
      <Route path="/register" element={<LoginPage initialMode="register" />} />
      <Route path="/forgot_password" element={<ForgotPasswordView onNavigate={(view) => navigate('/' + view)} />} />
      <Route path="/verify_email" element={<VerifyEmailView onNavigate={(view) => navigate('/' + view)} />} />
      <Route path="/terms" element={<TermsOfServiceView onNavigate={() => navigate('/')} />} />
      <Route path="/privacy" element={<PrivacyPolicyView onNavigate={() => navigate('/')} />} />
      <Route path="/cookies" element={<CookieSettingsView onNavigate={() => navigate('/')} />} />

      {/* Isolated Role-Based Portals (Strict RBAC) */}
      <Route path="/citizen" element={<ProtectedRoute allowedRoles={['citizen']}><CitizenPortalPage section="home" /></ProtectedRoute>} />
      <Route path="/citizen/driving-simulation" element={<ProtectedRoute allowedRoles={['citizen']}><CitizenPortalPage section="driving" /></ProtectedRoute>} />
      <Route path="/citizen/corridor" element={<ProtectedRoute allowedRoles={['citizen']}><CitizenPortalPage section="corridor" /></ProtectedRoute>} />
      <Route path="/citizen/records" element={<ProtectedRoute allowedRoles={['citizen']}><CitizenPortalPage section="records" /></ProtectedRoute>} />
      <Route path="/citizen/challans" element={<ProtectedRoute allowedRoles={['citizen']}><CitizenPortalPage section="challans" /></ProtectedRoute>} />
      <Route path="/citizen/profile" element={<ProtectedRoute allowedRoles={['citizen']}><CitizenPortalPage section="profile" /></ProtectedRoute>} />

      <Route path="/operator" element={<ProtectedRoute allowedRoles={['operator']}><OperatorPortalPage section="home" /></ProtectedRoute>} />
      <Route path="/operator/studio" element={<ProtectedRoute allowedRoles={['operator']}><OperatorPortalPage section="studio" /></ProtectedRoute>} />
      <Route path="/operator/junction" element={<ProtectedRoute allowedRoles={['operator']}><OperatorPortalPage section="junction" /></ProtectedRoute>} />
      <Route path="/operator/analytics" element={<ProtectedRoute allowedRoles={['operator']}><OperatorPortalPage section="analytics" /></ProtectedRoute>} />
      <Route path="/operator/profile" element={<ProtectedRoute allowedRoles={['operator']}><OperatorPortalPage section="profile" /></ProtectedRoute>} />

      <Route path="/inspector" element={<ProtectedRoute allowedRoles={['officer']}><InspectorPortalPage section="home" /></ProtectedRoute>} />
      <Route path="/inspector/violations" element={<ProtectedRoute allowedRoles={['officer']}><InspectorPortalPage section="violations" /></ProtectedRoute>} />
      <Route path="/inspector/camera" element={<ProtectedRoute allowedRoles={['officer']}><InspectorPortalPage section="camera" /></ProtectedRoute>} />
      <Route path="/inspector/vehicles" element={<ProtectedRoute allowedRoles={['officer']}><InspectorPortalPage section="vehicles" /></ProtectedRoute>} />
      <Route path="/inspector/challans" element={<ProtectedRoute allowedRoles={['officer']}><InspectorPortalPage section="challans" /></ProtectedRoute>} />
      <Route path="/inspector/profile" element={<ProtectedRoute allowedRoles={['officer']}><InspectorPortalPage section="profile" /></ProtectedRoute>} />

      <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminPortalPage section="home" /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><AdminPortalPage section="users" /></ProtectedRoute>} />
      <Route path="/admin/system" element={<ProtectedRoute allowedRoles={['admin']}><AdminPortalPage section="system" /></ProtectedRoute>} />
      <Route path="/admin/audit" element={<ProtectedRoute allowedRoles={['admin']}><AdminPortalPage section="audit" /></ProtectedRoute>} />
      <Route path="/admin/profile" element={<ProtectedRoute allowedRoles={['admin']}><AdminPortalPage section="profile" /></ProtectedRoute>} />

      {/* Shared Profile & Original GitHub Pages Simulation Studio Routes */}
      <Route path="/profile" element={<ProtectedRoute><RoleRedirectProfile /></ProtectedRoute>} />
      <Route path="/studio" element={<ProtectedRoute><StudioWrapper initialView="live_experience" /></ProtectedRoute>} />
      <Route path="/live_experience" element={<ProtectedRoute><StudioWrapper initialView="live_experience" /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <HashRouter>
      <AuthProvider>
        <LegacyAuthProvider>
          <GlobalErrorBoundary>
            <AppRoutes />
          </GlobalErrorBoundary>
        </LegacyAuthProvider>
      </AuthProvider>
    </HashRouter>
  );
};

export default App;
