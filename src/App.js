import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { CampusStoreProvider, useCampusStore } from './services/campusStore';

// Auth Pages
import Login from './pages/Auth/Login';
import Register from './pages/Auth/Register';
import AdminLogin from './pages/Auth/AdminLogin';

// User Pages
import UserHome from './pages/User/UserHome';
import UserParking from './pages/User/UserParking';
import MyBookings from './pages/User/MyBookings';
import MyImpact from './pages/User/MyImpact';
import Profile from './pages/User/Profile';

// Admin Pages
import AdminDashboard from './pages/Admin/AdminDashboard';
import AdminSlotControl from './pages/Admin/AdminSlotControl';
import AdminAllBookings from './pages/Admin/AdminAllBookings';
import AdminReport from './pages/Admin/AdminReport';

// Layout
import Navbar from './components/Navbar';
import { Footer } from './components/Footer';

const UserRoute = ({ children }) => {
  const { isUser, isAdmin } = useCampusStore();
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (!isUser) return <Navigate to="/login" replace />;
  return children;
};

const AdminRoute = ({ children }) => {
  const { isAdmin } = useCampusStore();
  if (!isAdmin) return <Navigate to="/admin/login" replace />;
  return children;
};

const DefaultRedirect = () => {
  const { isUser, isAdmin } = useCampusStore();
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (isUser) return <Navigate to="/home" replace />;
  return <Navigate to="/login" replace />;
};

const AppRoutes = () => {
  const { isUser, isAdmin } = useCampusStore();

  return (
    <Routes>
      {/* User Auth */}
      <Route
        path="/login"
        element={
          isAdmin ? (
            <Navigate to="/admin/dashboard" replace />
          ) : isUser ? (
            <Navigate to="/home" replace />
          ) : (
            <Login />
          )
        }
      />
      <Route
        path="/register"
        element={
          isAdmin ? (
            <Navigate to="/admin/dashboard" replace />
          ) : isUser ? (
            <Navigate to="/home" replace />
          ) : (
            <Register />
          )
        }
      />

      {/* Admin Auth */}
      <Route
        path="/admin/login"
        element={
          isAdmin ? (
            <Navigate to="/admin/dashboard" replace />
          ) : isUser ? (
            <Navigate to="/home" replace />
          ) : (
            <AdminLogin />
          )
        }
      />

      {/* User Routes */}
      <Route path="/home" element={<UserRoute><UserHome /></UserRoute>} />
      <Route path="/bookings" element={<UserRoute><UserParking /></UserRoute>} />
      <Route path="/my-bookings" element={<UserRoute><MyBookings /></UserRoute>} />
      <Route path="/impact" element={<UserRoute><MyImpact /></UserRoute>} />
      <Route path="/profile" element={<UserRoute><Profile /></UserRoute>} />

      {/* Admin Routes */}
      <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
      <Route path="/admin/slots" element={<AdminRoute><AdminSlotControl /></AdminRoute>} />
      <Route path="/admin/bookings" element={<AdminRoute><AdminAllBookings /></AdminRoute>} />
      <Route path="/admin/report" element={<AdminRoute><AdminReport /></AdminRoute>} />

      {/* Default & Fallback */}
      <Route path="/" element={<DefaultRedirect />} />
      <Route path="*" element={<DefaultRedirect />} />
    </Routes>
  );
};

function App() {
  return (
    <Router>
      <CampusStoreProvider>
        <ThemeProvider>
          <div className="app-container min-h-screen flex flex-col">
            <div className="global-bg-gradient"></div>
            <div className="global-bg-glow"></div>
            <Navbar />
            <main className="flex-1">
              <AppRoutes />
            </main>
            <Footer />
          </div>
        </ThemeProvider>
      </CampusStoreProvider>
    </Router>
  );
}

export default App;
