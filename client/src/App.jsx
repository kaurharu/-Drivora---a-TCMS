import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import ProtectedRoute, { homePath } from './auth/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import AdminContractors from './pages/admin/AdminContractors.jsx';
import AdminNewContractor from './pages/admin/AdminNewContractor.jsx';
import Sites from './pages/contractor/Sites.jsx';
import Trucks from './pages/contractor/Trucks.jsx';
import Drivers from './pages/contractor/Drivers.jsx';
import AddDriver from './pages/contractor/AddDriver.jsx';
import DriverDetail from './pages/contractor/DriverDetail.jsx';
import Shifts from './pages/contractor/Shifts.jsx';
import NewShift from './pages/contractor/NewShift.jsx';
import ContractorHome from './pages/contractor/Home.jsx';
import ContractorProfile from './pages/contractor/Profile.jsx';
import MyShifts from './pages/driver/MyShifts.jsx';
import MyHours from './pages/driver/MyHours.jsx';
import MyAvailability from './pages/driver/MyAvailability.jsx';
import MyProfile from './pages/driver/MyProfile.jsx';
import MyInvoice from './pages/driver/MyInvoice.jsx';
import ComingSoon from './pages/ComingSoon.jsx';

// Pages planned for later versions (they show a "Coming in Version X" card for now)
const soon = (title, version, about) => <ComingSoon title={title} version={version} about={about} />;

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
        <Route path="/contractor/shifts/plan" element={<NewShift />} />
        <Route path="/contractor/shifts/:id/edit" element={<NewShift />} />
        <Route path="/contractor/drivers" element={<Drivers />} />
        <Route path="/contractor/drivers/new" element={<AddDriver />} />
        <Route path="/contractor/drivers/:id" element={<DriverDetail />} />
        <Route path="/contractor/trucks" element={<Trucks />} />
        <Route path="/contractor/sites" element={<Sites />} />
        <Route path="/contractor/profile" element={<ContractorProfile />} />
        <Route path="/contractor/payments" element={soon('Payments', 2, 'See what you have paid each driver and what is still owing.')} />
        <Route path="/contractor/fuel" element={soon('Add fuel', 3, 'Record fuel for your trucks with a photo of the receipt.')} />
      </Route>

      {/* Driver pages: drivers, and contractors who also drive */}
      <Route element={<ProtectedRoute roles={['driver', 'contractor']} needsDriver><Layout /></ProtectedRoute>}>
        <Route path="/driver/shifts" element={<MyShifts />} />
        <Route path="/driver/hours" element={<MyHours />} />
        <Route path="/driver/availability" element={<MyAvailability />} />
        <Route path="/driver/profile" element={<MyProfile />} />
        <Route path="/driver/invoice" element={<MyInvoice />} />
        <Route path="/driver/run-sheets" element={soon('Run sheets', 3, 'Take a photo of each run sheet and send it straight to your contractor.')} />
        <Route path="/driver/leave" element={soon('Leave', 2, 'Ask for days off and see if they are approved.')} />
        <Route path="/driver/payments" element={soon('Payments', 2, 'See which invoices have been paid and when.')} />
        <Route path="/driver/fuel" element={soon('Add fuel', 3, 'Record fuel for your truck with a photo of the receipt.')} />
      </Route>

      {/* Team pages: everyone in a contractor's team */}
      <Route element={<ProtectedRoute roles={['driver', 'contractor']}><Layout /></ProtectedRoute>}>
        <Route path="/notice-board" element={soon('Notice board', 4, 'Important notices from your contractor, like site rules and holiday hours.')} />
        <Route path="/team-chat" element={soon('Team chat', 4, 'Message your contractor and the rest of the team.')} />
      </Route>

      {/* Anything else: send people to their own home page */}
      <Route path="*" element={<Navigate to={homePath(user)} replace />} />
    </Routes>
  );
}
