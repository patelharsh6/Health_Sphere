import React, { useState, useEffect } from 'react';
import { 
  Activity, Calendar, Users, 
  CheckCircle, Clock, Loader,
  RefreshCw, MapPin, FileText
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appointmentAPI, doctorAPI, reportAPI } from '../services/api';
import './PatientDashboard.css';
import './Staff.css';

const DoctorDashboard = () => {
  const { user, profile, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('today');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const refresh = () => setRevision(n => n + 1);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated || user?.role !== 'doctor') {
      navigate(isAuthenticated ? '/dashboard' : '/login', { replace: true });
      return;
    }
    let current = true;
    setLoading(true);
    Promise.all([
      appointmentAPI.getMyAppointments({ status, page, limit: 8 }),
      doctorAPI.getDashboard(),
    ]).then(([visits, summary]) => {
      if (!current) return;
      if (page > visits.data.pages) {
        setPage(visits.data.pages);
        return;
      }
      setData({ appointments: visits.data.data, pages: visits.data.pages, stats: summary.data.data });
    }).catch(() => {
      if (current) setData(null);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [authLoading, isAuthenticated, user?.role, navigate, status, page, revision]);

  if (loading) {
    return (
      <div className="dashboard-page" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center' }}>
          <Loader size={40} className="spinning" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ marginTop: '16px', color: '#94a3b8' }}>Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!data) return <main className="staff-feedback" role="alert">
    Could not load your practice. <button onClick={refresh}>Retry</button>
  </main>;

  const { appointments, pages, stats } = data;
  const doctorName = user.fullName?.replace(/^Dr\.?\s+/i, '') || 'Doctor';
  const initials = user?.fullName?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'DR';

  const getMonthDay = (dateStr) => {
    const d = new Date(dateStr);
    return {
      month: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase(),
      day: d.getUTCDate()
    };
  };

  return (
    <div className="dashboard-page">
      
      {/* SIDEBAR */}
      <aside className="dashboard-sidebar">
        <div className="sidebar-profile">
          <div className="avatar-large">{initials}</div>
          <div className="profile-info">
            <h3>{user?.fullName || 'Doctor'}</h3>
            <span>{profile?.specialization || 'Medical Specialist'}</span>
          </div>
        </div>
        
        <nav className="sidebar-nav">
          <Link to="/doc-dashboard" className="nav-item active"><Activity size={20} /> Overview</Link>
          <Link to="/schedule" className="nav-item"><Calendar size={20} /> My Schedule</Link>
          <Link to="/patients" className="nav-item"><Users size={20} /> My Patients</Link>
        </nav>
      </aside>

      {/* MAIN CONTENT */}
      <main className="dashboard-main">
        
        {/* HEADER */}
        <header className="dashboard-header">
          <div>
            <h1>Welcome back, Dr. {doctorName} 👋</h1>
            <p>Your practice overview at a glance.</p>
          </div>
          <div className="header-actions">
            <button className="icon-btn notification-btn" aria-label="Refresh dashboard" onClick={refresh}>
              <RefreshCw size={20} />
            </button>
          </div>
        </header>

        {user.preferences?.visitReminders !== false && stats.todayAppointments > 0 && (
          <Link className="visit-reminder" to="/schedule">Open visits today · {stats.todayAppointments} · View schedule →</Link>
        )}
        {profile && !profile.weeklySchedule?.some(day => day.enabled && day.slots?.length) && (
          <div className="staff-controls">
            <span>No appointment slots are enabled.</span>
            <Link to="/schedule">Set weekly availability</Link>
          </div>
        )}

        <div className="summary-grid mt-4">
          <div className="summary-card">
            <div className="summary-icon blue"><Calendar size={20} /></div>
            <div className="summary-info">
              <h3>Open today</h3>
              <p className="summary-value">{stats.todayAppointments || 0}</p>
            </div>
          </div>
          <div className="summary-card">
            <div className="summary-icon teal"><Users size={20} /></div>
            <div className="summary-info">
              <h3>Total Patients</h3>
              <p className="summary-value">{stats.uniquePatients || 0}</p>
            </div>
          </div>
          <div className="summary-card">
            <div className="summary-icon green"><CheckCircle size={20} /></div>
            <div className="summary-info">
              <h3>Next 7 days · open</h3>
              <p className="summary-value">{stats.weekAppointments || 0}</p>
            </div>
          </div>
        </div>

        <div className="dashboard-grid-2col mt-4">
          {/* UPCOMING APPOINTMENTS */}
          <div className="col-left">
            <div className="dash-panel">
              <div className="panel-header">
                <h2>Appointments</h2>
                <Link to="/schedule" className="view-all">View Schedule</Link>
              </div>
              <div className="staff-controls">
                {Object.entries({ today: 'Today', upcoming: 'Upcoming', past: 'Past open', completed: 'Completed', cancelled: 'Cancelled' })
                  .map(([key, label]) => <button key={key} aria-pressed={key === status}
                    onClick={() => { setStatus(key); setPage(1); setNotice(''); }}>{label}</button>)}
              </div>
              {notice && <p role="status">{notice}</p>}
              <div className="appointment-list">
                {appointments.length > 0 ? appointments.map(apt => {
                  const { month, day } = getMonthDay(apt.date);
                  const patientName = apt.patient?.fullName || 'Patient';
                  return (
                    <div key={apt._id} className="appt-card">
                      <div className="appt-date">
                        <span className="month">{month}</span>
                        <span className="day">{day}</span>
                      </div>
                      <div className="appt-details">
                        <h4>{patientName}</h4>
                        <p>{apt.reason || 'General Checkup'}</p>
                        <div className="appt-time">
                          <Clock size={14} /> {apt.time} IST · {apt.status}
                        </div>
                      </div>
                      <div className="appt-actions">
                         <button className="btn-small btn-primary" onClick={() => setSelected(apt)}>
                           {['completed', 'cancelled'].includes(apt.status) ? 'Details' : 'Manage visit'}
                         </button>
                      </div>
                    </div>
                  );
                }) : (
                  <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8' }}>
                    <Calendar size={32} style={{ marginBottom: '8px', opacity: 0.5 }} />
                    <p>No visits in this view</p>
                  </div>
                )}
              </div>
              {pages > 1 && <nav className="staff-controls" aria-label="Appointment pages">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                {page} of {pages}
                <button disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
              </nav>}
              {selected && <Visit visit={selected} close={() => setSelected(null)}
                saved={message => { setNotice(message); setSelected(null); refresh(); }} />}
            </div>
          </div>

          <div className="col-right">
            <PendingReviews />
             <div className="dash-panel">
              <div className="panel-header">
                <h2>Clinic Details</h2>
              </div>
              <div className="p-4 flex flex-col gap-4">
                 <div style={{display:'flex', gap:'12px', alignItems:'center'}}>
                    <MapPin size={20} className="text-muted"/>
                    <div>
                      <strong>{profile?.hospital || 'Clinic not set'}</strong>
                      <p className="text-muted text-sm"><Link to="/profile">Edit profile</Link></p>
                    </div>
                 </div>
                 <div style={{display:'flex', gap:'12px', alignItems:'center'}}>
                    <FileText size={20} className="text-muted"/>
                    <div>
                      <strong>{profile?.isVerified ? 'Verified license' : 'Verification pending'}</strong>
                      <p className="text-muted text-sm">{profile?.medicalLicense || 'Not provided'}</p>
                    </div>
                 </div>
              </div>
             </div>
          </div>
        </div>

      </main>
    </div>
  );
};

function PendingReviews() {
  const [reports, setReports] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    try {
      const { data } = await reportAPI.getPendingReviews();
      setReports(data.data);
    } catch {
      setReports(false);
    } finally {
      setBusy(false);
    }
  }
  return <section className="dash-panel">
    <div className="panel-header">
      <h2>Reports awaiting review</h2>
      <button className="btn-outline" disabled={busy} onClick={load}>
        {busy ? 'Loading…' : reports ? 'Refresh' : 'View queue'}
      </button>
    </div>
    {reports === false && <p role="alert">Could not load reports. Please try again.</p>}
    {reports && (reports.length ? <div className="review-queue">
      {reports.map(report => <Link key={report._id} to={'/analysis/' + report._id}>
        <strong>{report.patient?.fullName || 'Patient'}</strong>
        <span>{report.title} · {report.reportDate?.slice(0, 10)}</span>
      </Link>)}
    </div> : <p>No outstanding reviews.</p>)}
  </section>;
}

function Visit({ visit, close, saved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState('');
  const closed = ['completed', 'cancelled'].includes(visit.status);
  const started = Date.parse(visit.date.slice(0, 10) + 'T' + visit.time + ':00+05:30') <= Date.now();

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if ((action === 'complete' && !fields.notes.trim()) || (action === 'cancel' && !fields.cancellationReason.trim())) {
      setError('Enter the requested details before saving.');
      return;
    }
    setBusy(true);
    try {
      const response = await appointmentAPI[action](visit._id, fields);
      saved(response.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update this appointment.');
      setBusy(false);
    }
  }

  return <dialog className="staff-dialog" aria-label="Visit details"
    ref={node => { if (node && !node.open) node.showModal(); }}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <h2>{visit.patient?.fullName || 'Patient'}</h2>
    <p>{visit.date.slice(0, 10)} · {visit.time} IST · {visit.status}</p>
    <p>{visit.reason || 'General consultation'}</p>
    {closed ? <>
      {visit.notes && <p>Notes — {visit.notes}</p>}
      {visit.prescription && <p>Prescription — {visit.prescription}</p>}
      {visit.cancellationReason && <p>{visit.cancellationReason}</p>}
    </> : <form onSubmit={submit} className="staff-form">
      <label>Action
        <select required value={action} disabled={busy} onChange={e => { setAction(e.target.value); setError(''); }}>
          <option value="">Choose an action</option>
          {visit.status === 'pending' && <option value="confirm">Confirm appointment</option>}
          {started && <option value="complete">Complete consultation</option>}
          <option value="cancel">Cancel appointment</option>
        </select>
      </label>
      {!started && <small>Completion opens at the scheduled time.</small>}
      {action === 'complete' && <>
        <label>Visit notes shared with patient<textarea required name="notes" maxLength={2000} defaultValue={visit.notes} /></label>
        <label>Prescription (optional)<textarea name="prescription" maxLength={2000} defaultValue={visit.prescription} /></label>
      </>}
      {action === 'cancel' && <label>Cancellation reason<textarea required name="cancellationReason" maxLength={500} /></label>}
      {error && <p role="alert">{error}</p>}
      {action && <button className="btn-primary" disabled={busy}>
        {busy ? 'Saving…' : { complete: 'Save and complete', confirm: 'Confirm visit', cancel: 'Confirm cancellation' }[action]}
      </button>}
    </form>}
    <button className="btn-outline" disabled={busy} onClick={close}>Close</button>
  </dialog>;
}

export default DoctorDashboard;
