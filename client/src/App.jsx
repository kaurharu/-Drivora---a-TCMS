import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import ProtectedRoute, { homePath } from './auth/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import Login from './pages/Login.jsx';
import AdminContractors from './pages/admin/AdminContractors.jsx';
import AdminNewContractor from './pages/admin/AdminNewContractor.jsx';
import AddDriver from './pages/contractor/AddDriver.jsx';
import DriverDetail from './pages/contractor/DriverDetail.jsx';
import Drivers from './pages/contractor/Drivers.jsx';
import ContractorHome from './pages/contractor/Home.jsx';
import NewShift from './pages/contractor/NewShift.jsx';
import ContractorProfile from './pages/contractor/Profile.jsx';
import Shifts from './pages/contractor/Shifts.jsx';
import Sites from './pages/contractor/Sites.jsx';
import Trucks from './pages/contractor/Trucks.jsx';
import MyAvailability from './pages/driver/MyAvailability.jsx';
import MyHours from './pages/driver/MyHours.jsx';
import MyInvoice from './pages/driver/MyInvoice.jsx';
import MyProfile from './pages/driver/MyProfile.jsx';
import MyShifts from './pages/driver/MyShifts.jsx';

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <p className="page muted">Loading…</p>;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/admin-login" element={<Login admin />} />
      <Route path="/change-password" element={<ChangePassword />} />

      {/* Admin pages */}
      <Route element={<ProtectedRoute roles={['admin']}><Layout /></ProtectedRoute>}>
        <Route path="/admin/contractors" element={<AdminContractors />} />
        <Route path="/admin/contractors/new" element={<AdminNewContractor />} />
      </Route>

      {/* Contractor pages */}
      <Route element={<ProtectedRoute roles={['contractor']}><Layout /></ProtectedRoute>}>
        <Route path="/contractor" element={<ContractorHome />} />
        <Route path="/contractor/shifts" element={<Shifts />} />
        <Route path="/contractor/shifts/new" element={<NewShift />} />
        <Route path="/contractor/drivers" element={<Drivers />} />
        <Route path="/contractor/drivers/new" element={<AddDriver />} />
        <Route path="/contractor/drivers/:id" element={<DriverDetail />} />
        <Route path="/contractor/trucks" element={<Trucks />} />
        <Route path="/contractor/sites" element={<Sites />} />
        <Route path="/contractor/profile" element={<ContractorProfile />} />
      </Route>

      {/* Driver pages: drivers, and contractors who also drive */}
      <Route element={<ProtectedRoute roles={['driver', 'contractor']} needsDriver><Layout /></ProtectedRoute>}>
        <Route path="/driver/shifts" element={<MyShifts />} />
        <Route path="/driver/hours" element={<MyHours />} />
        <Route path="/driver/availability" element={<MyAvailability />} />
        <Route path="/driver/profile" element={<MyProfile />} />
        <Route path="/driver/invoice" element={<MyInvoice />} />
      </Route>

      {/* Anything else: send people to their own home page */}
      <Route path="*" element={<Navigate to={homePath(user)} replace />} />
    </Routes>
  );
}