import { AdminFilters, useAdminList } from './AdminList';
import { Calendar, CheckCircle, XCircle, Clock } from 'lucide-react';
import { adminAPI } from '../../services/api';
import './Admin.css';
import AdminNav from './AdminNav';

const AdminAppointments = () => {
  const list = useAdminList(adminAPI.getAppointments);
  const appointments = list.result?.data || [];

  return (
    <div className="admin-page">
      <AdminNav />
      <div className="admin-header">
        <h1><Calendar className="text-primary mr-2" /> Global Appointments</h1>
        <p>View all appointments booked across the platform.</p>
      </div>

      <div className="admin-card">
        <AdminFilters list={list} />
        {!list.busy && list.result && <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map(app => (
                <tr key={app._id}>
                  <td>
                    <strong>{new Date(app.date).toLocaleDateString('en-IN', { timeZone: 'UTC' })}</strong>
                    <div className="text-sm text-muted">{app.time} IST</div>
                  </td>
                  <td>{app.patient?.fullName || 'Unknown Patient'}</td>
                  <td>Dr. {app.doctor?.fullName || 'Unknown Doctor'}</td>
                  <td>
                    {app.status === 'completed' && <span className="badge success"><CheckCircle size={12}/> Completed</span>}
                    {(app.status === 'confirmed' || app.status === 'scheduled') && <span className="badge success" style={{ background: '#ecfdf5', color: '#059669' }}><CheckCircle size={12}/> Confirmed</span>}
                    {app.status === 'pending' && <span className="badge warning"><Clock size={12}/> Pending</span>}
                    {app.status === 'cancelled' && <span className="badge danger"><XCircle size={12}/> Cancelled</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {appointments.length === 0 && (
            <p className="text-center py-4 text-muted">No appointments found.</p>
          )}
        </div>}
      </div>
    </div>
  );
};

export default AdminAppointments;
