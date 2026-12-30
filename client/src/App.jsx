import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import StudentJoinQueue from './pages/StudentJoinQueue.jsx';

const StudentDigitalToken = lazy(() => import('./pages/StudentDigitalToken.jsx'));
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const AdminProfile = lazy(() => import('./pages/AdminProfile.jsx'));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] text-slate-500 font-body text-sm">
      Loading SmartCampus...
    </div>
  );
}

export default function App() {
  const location = useLocation();
  return (
    <Suspense fallback={<RouteFallback />}>
      <div key={location.pathname} className="page-transition-enter">
        <Routes location={location}>
          <Route path="/" element={<StudentJoinQueue />} />
          <Route path="/join" element={<StudentJoinQueue />} />
          <Route path="/token" element={<StudentDigitalToken />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/profile" element={<AdminProfile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </Suspense>
  );
}
