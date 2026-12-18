import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Activity, FileText, LayoutDashboard, Loader } from 'lucide-react';
import { adminAPI } from '../../services/api';
import './Admin.css';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AdminNav from './AdminNav';

const AdminDashboard = () => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const [revision, setRevision] = useState(0);
  const reload = () => setRevision(n => n + 1);
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (user?.role !== 'admin') {
      navigate('/dashboard');
      return;
    }

    let current = true;
    setLoading(true);
    const fetchStats = async () => {
      try {
        const res = await adminAPI.getStats();
        if (current && res.data.success && res.data.data?.today) {
          setStats(res.data.data);
        }
      } catch (err) {
        if (current) setStats(null);
      } finally {
        if (current) setLoading(false);
      }
    };
    fetchStats();
    return () => { current = false; };
  }, [isAuthenticated, authLoading, user, navigate, revision]);

  if (loading) {
    return (
      <div className="admin-page" style={{ textAlign: 'center', padding: '60px' }}>
        <Loader size={36} style={{ animation: 'spin 1s linear infinite', color: '#0d9488' }} />
        <p style={{ marginTop: '16px', color: '#64748b' }}>Loading admin dashboard...</p>
      </div>
    );
  }

  if (!stats) return <main className="admin-page">
    <AdminNav /><div role="alert" className="staff-feedback">Could not load statistics. <button onClick={reload}>Retry</button></div>
  </main>;

  return (
    <div className="admin-page">
      <AdminNav />
      <div className="admin-header">
        <h1><LayoutDashboard className="text-primary mr-2" /> Admin Dashboard</h1>
        <div className="staff-controls">
          <button onClick={reload}>Refresh statistics</button>
          <Link to="/admin/doctors">{stats.users.pendingDoctors} awaiting verification</Link>
          <Link to="/admin/users?status=suspended">{stats.users.suspended} suspended accounts</Link>
          <Link to={'/admin/appointments?date=' + stats.today.date}>{stats.today.count} appointments today (all statuses)</Link>
        </div>
      </div>

      <div className="admin-grid">
        {/* USERS STATS */}
        <div className="admin-card stats-card">
          <div className="stats-icon text-blue"><Users size={24} /></div>
          <div className="stats-info">
            <h3>Total Users</h3>
            <p className="stats-number">{stats?.users?.total || 0}</p>
            <div className="stats-sub">
              <span>{stats?.users?.patients || 0} Patients</span>
              <span>{stats?.users?.doctors || 0} Doctors</span>
            </div>
          </div>
        </div>

        {/* DOCTORS STATS */}
        <div className="admin-card stats-card">
          <div className="stats-icon text-green"><UserPlus size={24} /></div>
          <div className="stats-info">
            <h3>Verified Doctors</h3>
            <p className="stats-number">{stats?.users?.verifiedDoctors || 0}</p>
            <Link to="/admin/doctors" className="admin-link">Review pending doctors →</Link>
          </div>
        </div>

        {/* APPOINTMENTS STATS */}
        <div className="admin-card stats-card">
          <div className="stats-icon text-orange"><Activity size={24} /></div>
          <div className="stats-info">
            <h3>Appointments</h3>
            <p className="stats-number">
              {Object.values(stats?.appointments || {}).reduce((a, b) => a + b, 0)}
            </p>
            <div className="stats-sub badges">
              {['pending', 'confirmed', 'completed', 'cancelled'].map(status => (
                <Link key={status} className="admin-link" to={'/admin/appointments?status=' + status}>
                  {stats.appointments[status] || 0} {status}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* CONTENT STATS */}
        <div className="admin-card stats-card">
          <div className="stats-icon text-purple"><FileText size={24} /></div>
          <div className="stats-info">
            <h3>System Content</h3>
            <div className="content-breakdown">
              <div><strong>{stats?.content?.reports || 0}</strong> Reports Uploaded</div>
              <div><strong>{stats?.content?.diseases || 0}</strong> Diseases Listed</div>
              <div><strong>{stats?.content?.medicines || 0}</strong> Medicines Listed</div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default AdminDashboard;
