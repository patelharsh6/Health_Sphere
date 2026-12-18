import React, { useEffect } from 'react';
import { Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom';
import './App.css';
import Navbar from './layouts/Navbar';
import Footer, { SiteMap } from './layouts/Footer';
import Home from './pages/Home';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import SymptomChecker from './pages/SymptomChecker';
import DiseaseDetail from './pages/DiseaseDetail';
import DiseaseListing from './pages/DiseaseListing';
import MedicineDetail from './pages/MedicineDetail';
import MedicineListing from './pages/MedicineListing';
import BookAppointment from './pages/BookAppointment';
import PatientDashboard from './pages/PatientDashboard';
import DoctorDashboard from './pages/DoctorDashboard';
import DoctorPatients from './pages/DoctorPatients';
import DoctorSchedule from './pages/DoctorSchedule';
import ReportUpload from './pages/ReportUpload';
import ReportAnalysis from './pages/ReportAnalysis';
import DoctorListing from './pages/DoctorListing';
import AppointmentHistory from './pages/AppointmentHistory';
import UserProfile from './pages/UserProfile';
import AIAssistant from './pages/AIAssistant';
import InfoPage from './pages/InfoPage';
import NotFound from './pages/NotFound';

import AdminDashboard from './pages/admin/AdminDashboard';
import AdminUsers from './pages/admin/AdminUsers';
import AdminDoctors from './pages/admin/AdminDoctors';
import AdminContent from './pages/admin/AdminContent';
import AdminAppointments from './pages/admin/AdminAppointments';

function App() {
  const location = useLocation();

  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType === 'PUSH' && !location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname, location.hash, navigationType]);

  // Hide Navbar & Footer on auth pages for full-screen experience
  const authPages = ['/login', '/signup', '/forgot-password', '/reset-password'];
  const isAuthPage = authPages.includes(location.pathname) || location.pathname.startsWith('/reset-password/');

  return (
    <div className="App">
      {!isAuthPage && <Navbar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/doctor-login" element={<Navigate to="/login" state={{ role: "doctor" }} replace />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword key={location.key} />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/symptoms" element={<SymptomChecker />} />
        <Route path="/ai-assistant" element={<AIAssistant />} />
        <Route path="/diseases" element={<DiseaseListing />} />
        <Route path="/diseases/:slug" element={<DiseaseDetail />} />
        <Route path="/medicines" element={<MedicineListing />} />
        <Route path="/medicines/:slug" element={<MedicineDetail />} />
        <Route path="/appointments" element={<BookAppointment />} />
        <Route path="/book-appointment" element={<Navigate to="/appointments" replace />} />
        <Route path="/appointment" element={<Navigate to="/appointments" replace />} />
        <Route path="/dashboard" element={<PatientDashboard />} />
        <Route path="/doc-dashboard" element={<DoctorDashboard />} />
        <Route path="/patients" element={<DoctorPatients />} />
        <Route path="/schedule" element={<DoctorSchedule />} />
        <Route path="/doc_schedule" element={<DoctorSchedule />} />
        <Route path="/doc-schedule" element={<DoctorSchedule />} />
        <Route path="/upload" element={<ReportUpload />} />
        <Route path="/reports" element={<ReportUpload />} />
        <Route path="/analysis/:id" element={<ReportAnalysis />} />
        <Route path="/analysis" element={<ReportAnalysis />} />
        <Route path="/doctors" element={<DoctorListing />} />
        <Route path="/my-appointments" element={<AppointmentHistory />} />
        <Route path="/profile" element={<UserProfile key="profile" />} />
        <Route path="/settings" element={<UserProfile key="settings" settings />} />

        {/* Informational & Policy Pages */}
        <Route path="/sitemap" element={<SiteMap />} />
        <Route path="/about" element={<InfoPage />} />
        <Route path="/how-it-works" element={<InfoPage />} />
        <Route path="/faqs" element={<InfoPage />} />
        <Route path="/contact" element={<InfoPage />} />
        <Route path="/privacy" element={<InfoPage />} />
        <Route path="/terms" element={<InfoPage />} />
        <Route path="/ai-policy" element={<InfoPage />} />
        <Route path="/medical-policy" element={<InfoPage />} />
        <Route path="/blog" element={<InfoPage />} />

        {/* Admin Routes */}
        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/users" element={<AdminUsers />} />
        <Route path="/admin/doctors" element={<AdminDoctors />} />
        <Route path="/admin/content" element={<AdminContent />} />
        <Route path="/admin/appointments" element={<AdminAppointments />} />

        <Route path="*" element={<NotFound />} />
      </Routes>

      {!isAuthPage && <Footer />}
    </div>
  );
}

export default App;