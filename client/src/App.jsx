import { Routes, Route, Navigate } from 'react-router-dom';
import PortalHub from './pages/PortalHub.jsx';
import StudentJoinQueue from './pages/StudentJoinQueue.jsx';
import StudentDigitalToken from './pages/StudentDigitalToken.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import AdminProfile from './pages/AdminProfile.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PortalHub />} />
      <Route path="/join" element={<StudentJoinQueue />} />
      <Route path="/token" element={<StudentDigitalToken />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/profile" element={<AdminProfile />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
