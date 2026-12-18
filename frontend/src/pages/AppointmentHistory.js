import { saveCalendar, visitStart } from './visitCalendar';
import useAppointmentSlots, { clinicToday } from './useAppointmentSlots';
import React, { useState, useEffect } from 'react';
import { 
  Calendar, Clock, ChevronLeft, 
  CheckCircle, XCircle, AlertCircle, FileText, 
  CreditCard, X, Loader
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appointmentAPI } from '../services/api';
import './AppointmentHistory.css';

const AppointmentHistory = () => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('upcoming');
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [date, setDate] = useState('');
  const [total, setTotal] = useState(0);
  const [cancelVisit, setCancelVisit] = useState(null);
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(null);

  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState('');
  const [moving, setMoving] = useState(null);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { visits: true }, replace: true });
      return;
    }
    if (user?.role !== 'patient') {
      navigate(user?.role === 'doctor' ? '/schedule' : '/admin/appointments', { replace: true });
      return;
    }
    let current = true;
    setLoading(true);
    setError(false);
    const timer = setTimeout(() => appointmentAPI.getMyAppointments({
      status: activeTab, page, limit: 10, search: search.trim() || undefined, date: date || undefined,
    }).then(({ data }) => {
      if (!current) return;
      if (page > data.pages) {
        setPage(data.pages);
        return;
      }
      setTotal(data.count ?? data.data.length);
      setPages(data.pages);
      setAppointments(data.data);
    }).catch(() => {
      if (current) setError(true);
    }).finally(() => {
      if (current) setLoading(false);
    }), search.trim() ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [isAuthenticated, authLoading, navigate, activeTab, page, refresh, user?.role, date, search]);

  const reload = () => setRefresh(value => value + 1);

  const handleCancel = async event => {
    event.preventDefault();
    if (cancelling) return;
    const cancellationReason = event.currentTarget.elements.reason.value.trim();
    setCancelling(cancelVisit._id);
    setCancelError('');
    try {
      await appointmentAPI.cancel(cancelVisit._id, { cancellationReason });
      setCancelVisit(null);
      setNotice('Appointment cancelled.');
      reload();
    } catch (err) {
      setCancelError(err.response?.data?.message || 'Could not confirm cancellation. Refresh to check the status.');
    } finally {
      setCancelling(null);
    }
  };

  const clearFilters = () => { setDate(''); setSearch(''); setPage(1); };

  // Helper for date formatting
  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
  };

  // Helper function for status badges
  const getStatusBadge = (status) => {
    switch(status) {
      case 'confirmed': return <span className="apt-badge bg-green"><CheckCircle size={14} /> Confirmed</span>;
      case 'pending': return <span className="apt-badge bg-yellow"><AlertCircle size={14} /> Pending</span>;
      case 'completed': return <span className="apt-badge bg-blue"><CheckCircle size={14} /> Completed</span>;
      case 'cancelled': return <span className="apt-badge bg-red"><XCircle size={14} /> Cancelled</span>;
      default: return null;
    }
  };

  return (
    <div className="apt-history-page">
      
      {/* 1. HEADER SECTION */}
      <header className="apt-header">
        <div className="header-container">
          <Link to="/dashboard" className="back-link">
            <ChevronLeft size={20} /> Back to Dashboard
          </Link>
          <div className="header-titles">
            <h1>My Appointments</h1>
            <p>Track and manage all your medical appointments in one place.</p>
          </div>
        </div>
      </header>

      <div className="apt-layout">
        
        {/* 2. FILTER TABS */}
        <div className="apt-tabs">
          {[
            ['upcoming', 'Upcoming', Calendar], ['past', 'Past visits', Clock],
            ['completed', 'Completed', CheckCircle], ['cancelled', 'Cancelled', XCircle],
          ].map(([key, label, Icon]) => (
            <button key={key} aria-pressed={key === activeTab}
              className={key === activeTab ? 'tab-btn active' : 'tab-btn'}
              onClick={() => { setActiveTab(key); setPage(1); setNotice(''); }}>
              <Icon size={18} /> {label}
            </button>
          ))}
        </div>

        <div className="visit-tools">
          <input type="search" aria-label="Search appointments" placeholder="Doctor, specialty or clinic"
            maxLength={100} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          <label>Visit date <input type="date" value={date} onChange={e => { setDate(e.target.value); setPage(1); }} /></label>
          {(search || date) && <button className="btn-outline" onClick={clearFilters}>Clear filters</button>}
          <button className="btn-outline" onClick={reload} disabled={loading}>Refresh</button>
          <Link to="/appointments" className="btn-primary">Book appointment</Link>
        </div>
        {!loading && !error && <p className="visit-count">{total} {total === 1 ? 'appointment' : 'appointments'}</p>}
        <div className="apt-list">
          
          {notice && <p role="status">{notice}</p>}
          {error ? (
            <div role="alert">Could not load appointments. <button onClick={reload} className="btn-outline">Retry</button></div>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: '60px' }}>
              <Loader size={40} style={{ animation: 'spin 1s linear infinite' }} />
              <p style={{ marginTop: '16px', color: '#94a3b8' }}>Loading appointments...</p>
            </div>
          ) : appointments.length > 0 ? (
            appointments.map(apt => {
              const canCancel = visitStart(apt).getTime() - Date.now() >= 86400000;
              const doctorName = apt.doctor?.fullName || 'Doctor';
              const initials = doctorName.split(' ').map(n=>n[0]).join('').substring(0,2);

              return (
                <div key={apt._id} className="apt-card">
                
                  <div className="apt-card-header">
                    <div className="doc-profile-small">
                      <div className="doc-avatar-text">{initials}</div>
                      <div>
                        <h3>{doctorName}</h3>
                        <span className="doc-spec">{[apt.specialization, apt.hospital].filter(Boolean).join(' · ') || 'Consultation'}</span>
                      </div>
                    </div>
                    <div className="apt-status-wrapper">
                      {getStatusBadge(apt.status)}
                    </div>
                  </div>

                  <div className="apt-card-body">
                    <div className="apt-info-grid">
                      <div className="info-item">
                        <Calendar size={16} /> <span>{formatDate(apt.date)}</span>
                      </div>
                      <div className="info-item">
                        <Clock size={16} /> <span>{apt.time} IST</span>
                      </div>
                      <div className="info-item">
                        <CreditCard size={16} /> <span>₹{apt.consultationFee}</span>
                      </div>
                    </div>
                  </div>

                  {/* ACTION BUTTONS */}
                  <div className="apt-card-footer">
                    <span className="apt-id">ID: {apt._id?.slice(-8).toUpperCase()}</span>
                    <div className="action-buttons">
                      {activeTab === 'upcoming' && (canCancel ? (
                        <button className="btn-text-danger" onClick={() => { setCancelError(''); setCancelVisit(apt); }}>Cancel</button>
                      ) : <small>Cancellation closed within 24 hours</small>)}
                      {activeTab === 'upcoming' && apt.status === 'confirmed' && (
                        <button className="btn-outline" onClick={() => saveCalendar(apt)}>Add to calendar</button>
                      )}
                      {activeTab === 'upcoming' && apt.doctorProfileId && (
                        <button className="btn-outline" onClick={() => setMoving(apt)}>Reschedule</button>
                      )}
                      {['completed', 'cancelled'].includes(activeTab) && apt.doctorProfileId && (
                        <Link className="btn-outline" to={"/appointments?doctorId=" + encodeURIComponent(apt.doctorProfileId)}>Book again</Link>
                      )}
                      <button className="btn-primary" onClick={() => setSelectedAppointment(apt)}>
                        View Details
                      </button>
                    </div>
                  </div>

                </div>
              );
            })
          ) : (
            <div className="empty-state">
              <Calendar size={64} className="empty-icon" />
              <h2>No appointments found</h2>
              <p>{search || date ? 'Try a different doctor or visit date.' : activeTab === 'past' ? 'No past appointments awaiting a status update.' : 'No ' + activeTab + ' appointments.'}</p>
              <Link to="/appointments" className="btn-primary mt-4 inline-flex">
                <Calendar size={18} /> Book Appointment
              </Link>
            </div>
          )}

        </div>
      </div>

      {!loading && !error && pages > 1 && (
        <nav aria-label="Appointment pages" className="visit-pagination">
          <button className="btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          Page {page} of {pages}
          <button className="btn-outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}

      {cancelVisit && (
        <div className="apt-modal-overlay">
          <form className="apt-modal visit-change" role="dialog" aria-label="Cancel appointment" aria-modal="true"
            onSubmit={handleCancel} onKeyDown={event => { if (event.key === 'Escape' && !cancelling) setCancelVisit(null); }}>
            <h2>Cancel this appointment?</h2>
            <p>{cancelVisit.doctor?.fullName} · {formatDate(cancelVisit.date)} at {cancelVisit.time} IST</p>
            <label>Reason shared with the clinic (optional)
              <textarea name="reason" autoFocus rows={3} maxLength={500} disabled={!!cancelling} />
            </label>
            {cancelError && <p role="alert">{cancelError}</p>}
            <div className="action-buttons">
              <button type="button" className="btn-outline" disabled={!!cancelling} onClick={() => setCancelVisit(null)}>Keep appointment</button>
              <button className="btn-text-danger" disabled={!!cancelling}>{cancelling ? 'Cancelling…' : 'Confirm cancellation'}</button>
            </div>
          </form>
        </div>
      )}

      {moving && <Reschedule visit={moving} close={() => setMoving(null)} saved={() => {
        setMoving(null);
        setNotice('Appointment rescheduled.');
        setDate('');
        setPage(1);
        reload();
      }} />}

      {/* APPOINTMENT DETAILS MODAL */}
      {selectedAppointment && (
        <div className="apt-modal-overlay" onClick={() => setSelectedAppointment(null)}>
          <div className="apt-modal" role="dialog" aria-label="Appointment details" aria-modal="true"
            onKeyDown={e => { if (e.key === "Escape") setSelectedAppointment(null); }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Appointment Details</h2>
              <button className="close-btn" autoFocus aria-label="Close details" onClick={() => setSelectedAppointment(null)}>
                <X size={24} />
              </button>
            </div>

            <div className="modal-body">
              {/* Status Banner */}
              <div className={`modal-banner banner-${selectedAppointment.status}`}>
                {getStatusBadge(selectedAppointment.status)}
                <span className="banner-id">ID: {selectedAppointment._id?.slice(-8).toUpperCase()}</span>
              </div>

              {/* Doctor Info */}
              <div className="modal-section doc-summary">
                <div className="doc-avatar-large">
                  {(selectedAppointment.doctor?.fullName || 'D').split(' ').map(n=>n[0]).join('').substring(0,2)}
                </div>
                <div>
                  <h3>{selectedAppointment.doctor?.fullName || 'Doctor'}</h3>
                  <p>{[selectedAppointment.specialization, selectedAppointment.hospital].filter(Boolean).join(" · ")}</p>
                  <p>{selectedAppointment.reason || 'Consultation'}</p>
                </div>
              </div>

              {/* Date & Time Grid */}
              <div className="modal-grid">
                <div className="grid-box">
                  <span className="box-label">Date & Time</span>
                  <strong className="box-value"><Calendar size={14}/> {formatDate(selectedAppointment.date)} at {selectedAppointment.time} IST</strong>
                </div>
                <div className="grid-box">
                  <span className="box-label">Status</span>
                  <strong className="box-value">{selectedAppointment.status}</strong>
                </div>
              </div>

              {/* Payment Info */}
              <div className="modal-section border-top">
                <h4 className="section-title"><CreditCard size={18}/> Payment Information</h4>
                <div className="flex-between">
                  <span>Consultation Fee:</span>
                  <strong>₹{selectedAppointment.consultationFee}</strong>
                </div>
              </div>

              {selectedAppointment.cancellationReason && (
                <div className="modal-section"><h4>Cancellation reason</h4><p>{selectedAppointment.cancellationReason}</p></div>
              )}
              {selectedAppointment.auditTrail?.some(entry => entry.action === 'reschedule') && (
                <div className="modal-section">
                  <h4>Previous visit times</h4>
                  {selectedAppointment.auditTrail.filter(entry => entry.action === 'reschedule').map(entry => (
                    <p key={entry._id}>{formatDate(entry.previousDate)} at {entry.previousTime} IST</p>
                  ))}
                </div>
              )}
              {selectedAppointment.notes && (
                <div className="modal-section border-top bg-light">
                  <h4 className="section-title"><FileText size={18}/> Doctor/Clinic Notes</h4>
                  <p className="notes-text">{selectedAppointment.notes}</p>
                </div>
              )}

              {selectedAppointment.prescription && (
                <div className="modal-section border-top bg-light">
                  <h4 className="section-title"><FileText size={18}/> Prescription</h4>
                  <p className="notes-text">{selectedAppointment.prescription}</p>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn-secondary full-width" onClick={() => setSelectedAppointment(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

function Reschedule({ visit, close, saved }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const { slots, loading, error, retry } = useAppointmentSlots(visit.doctorProfileId, date);
  const available = slots.filter(slot => slot.available);

  const submit = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      await appointmentAPI.reschedule(visit._id, { date, time });
      saved();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Unable to reschedule. Please try again.');
      setSaving(false);
      if (err.response?.status === 409) {
        retry();
        setTime('');
      }
    }
  };

  return (
    <div className="apt-modal-overlay">
      <form className="apt-modal visit-change" role="dialog" aria-modal="true"
        aria-label="Reschedule appointment" onSubmit={submit}
        onKeyDown={e => { if (e.key === 'Escape' && !saving) close(); }}>
        <h2>Reschedule appointment</h2>
        <p>{visit.doctor.fullName} · {visit.date.slice(0, 10)} at {visit.time} IST</p>
        <label>New date
          <input autoFocus type="date" required min={clinicToday()} value={date} disabled={saving}
            onChange={e => { setDate(e.target.value); setTime(''); setMessage(''); }} />
        </label>
        {date && (loading ? <p role="status">Checking availability…</p>
          : error ? <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>
          : !available.length ? <p>No openings. Choose another date.</p>
          : <label>Available times (IST)
              <select required value={time} disabled={saving} onChange={e => { setTime(e.target.value); setMessage(""); }}>
                <option value="">Choose a time</option>
                {available.map(slot => <option key={slot.time}>{slot.time}</option>)}
              </select>
            </label>)}
        {message && <p role="alert">{message}</p>}
        <div className="action-buttons">
          <button type="button" className="btn-outline" disabled={saving} onClick={close}>Keep current time</button>
          <button className="btn-primary" disabled={saving || !time}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  );
}

export default AppointmentHistory;