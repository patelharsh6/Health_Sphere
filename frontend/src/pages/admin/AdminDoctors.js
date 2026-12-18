import React, { useState, useEffect } from 'react';
import { UserPlus, CheckCircle, ShieldAlert, Loader } from 'lucide-react';
import { adminAPI } from '../../services/api';
import './Admin.css';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AdminNav from './AdminNav';

const AdminDoctors = () => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const fetchPendingDoctors = async () => {
    try {
      setLoading(true);
      setFailed(false);
      const res = await adminAPI.getPendingDoctors();
      if (res.data.success) {
        setDoctors(res.data.data);
      }
    } catch (err) {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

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
    fetchPendingDoctors();
  }, [isAuthenticated, authLoading, user, navigate]);

  const handleVerify = async (id) => {
    if (!window.confirm('Verify this doctor\'s medical license? They will be immediately available for appointments.')) return;
    try {
      setSaving(true);
      await adminAPI.verifyDoctor(id);
      fetchPendingDoctors();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to verify doctor.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-page" style={{ textAlign: 'center', padding: '60px' }}>
        <Loader size={36} style={{ animation: 'spin 1s linear infinite', color: '#0d9488' }} />
        <p style={{ marginTop: '16px', color: '#64748b' }}>Loading pending verifications...</p>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <AdminNav />
      <div className="admin-header">
        <h1><UserPlus className="text-primary mr-2" /> Pending Doctor Verifications</h1>
        <p>Review medical licenses and approve doctor profiles.</p>
      </div>

      <div className="admin-card">
        {failed ? <p role="alert">Could not load approvals. <button onClick={fetchPendingDoctors}>Retry</button></p>
          : doctors.length === 0 ? (
          <div className="empty-state">
            <CheckCircle size={48} className="text-green mb-3" />
            <h3>All caught up!</h3>
            <p>There are no doctors awaiting verification.</p>
          </div>
        ) : (
          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Doctor Name</th>
                  <th>Contact</th>
                  <th>Specialization</th>
                  <th>Medical License</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map(doc => (
                  <tr key={doc._id}>
                    <td>
                      <strong>Dr. {doc.user?.fullName}</strong>
                      <div className="text-sm text-muted">Joined {new Date(doc.createdAt).toLocaleDateString()}</div>
                    </td>
                    <td>
                      <div className="text-sm">{doc.user?.email}</div>
                      <div className="text-sm text-muted">{doc.user?.phone}</div>
                    </td>
                    <td><span className="badge info">{doc.specialization}</span></td>
                    <td>
                      <div className="flex items-center gap-2">
                        <ShieldAlert size={16} className="text-orange" />
                        <span className="font-mono">{doc.medicalLicense}</span>
                      </div>
                    </td>
                    <td className="actions">
                      <button 
                        className="action-btn small btn-primary"
                        disabled={saving || !doc.user?.isActive}
                        onClick={() => handleVerify(doc._id)}
                      >
                        <CheckCircle size={14} /> {doc.user?.isActive ? 'Verify & Approve' : 'Account inactive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDoctors;
