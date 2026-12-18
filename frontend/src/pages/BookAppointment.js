import useAppointmentSlots, { clinicToday } from './useAppointmentSlots';
import React, { useState, useEffect } from 'react';
import { 
  Search, Calendar as CalendarIcon, MapPin, 
  Star, CheckCircle, User, FileText, ChevronLeft, X, 
  Stethoscope, ShieldCheck, Loader
} from 'lucide-react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { doctorAPI, appointmentAPI } from '../services/api';
import './BookAppointment.css';

import { SPECIALIZATIONS } from '../specializations';

const BookAppointment = () => {
  const { user, isAuthenticated, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const targetDoctorId = searchParams.get('doctorId');
  const requestedDate = searchParams.get('date') || '';
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate >= clinicToday()
    && !Number.isNaN(Date.parse(requestedDate)) && new Date(requestedDate).toISOString().startsWith(requestedDate)
    ? requestedDate : '';
  const targetTime = targetDate && searchParams.get('time');
  const [pendingTime, setPendingTime] = useState('');
  const targetSpec = searchParams.get('specialization');

  const [visitDate, setVisitDate] = useState(targetDate);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpec, setSelectedSpec] = useState(targetSpec && SPECIALIZATIONS.includes(targetSpec) ? targetSpec : "All");
  
  // Booking Modal State
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [step, setStep] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [directoryError, setDirectoryError] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [bookingData, setBookingData] = useState({
    date: "",
    time: "",
    reason: ""
  });

  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ count: 0, pages: 1 });
  const [retry, setRetry] = useState(0);
  const [targetError, setTargetError] = useState('');

  useEffect(() => {
    let current = true;
    setLoading(true);
    setDirectoryError(false);
    const timer = setTimeout(() => {
      const params = { page, limit: 12, search: searchQuery.trim() };
      if (visitDate) params.date = visitDate;
      if (selectedSpec !== 'All') params.specialization = selectedSpec;
      doctorAPI.getAll(params).then(({ data }) => {
        if (!current) return;
        setDoctors(data.data);
        setPagination({ count: data.count, pages: data.pages });
      }).catch(() => {
        if (current) setDirectoryError(true);
      }).finally(() => {
        if (current) setLoading(false);
      });
    }, searchQuery ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [selectedSpec, searchQuery, page, retry, visitDate]);

  useEffect(() => {
    if (!targetDoctorId || authLoading || (user?.role && user?.role !== 'patient')) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { booking: targetDoctorId, bookingDate: targetDate, bookingTime: targetTime }, replace: true });
      return;
    }
    let current = true;
    setTargetError('');
    doctorAPI.getById(encodeURIComponent(targetDoctorId)).then(({ data }) => {
      if (!current) return;
      if (!data.data?.isVerified || !data.data.user) {
        setTargetError('This doctor is unavailable. Please choose another doctor.');
        return;
      }
      setSelectedDoctor(data.data);
      setPendingTime(targetTime);
      setBookingData({ date: targetDate, time: '', reason: '' });
      setStep(1);
    }).catch(() => {
      if (current) setTargetError('Could not load the selected doctor. Please choose from the directory.');
    });
    return () => { current = false; };
  }, [authLoading, isAuthenticated, targetDoctorId, targetDate, targetTime, navigate, user?.role]);

  const { slots: timeSlots, loading: slotsLoading, error: slotError, retry: reloadSlots } =
    useAppointmentSlots(selectedDoctor?._id, bookingData.date);

  useEffect(() => {
    if (!pendingTime || slotsLoading || slotError || !selectedDoctor) return;
    if (selectedDoctor._id === targetDoctorId && bookingData.date === targetDate
      && timeSlots.some(slot => slot.available && slot.time === pendingTime)) {
      setBookingData(previous => ({ ...previous, time: pendingTime }));
    }
    setPendingTime('');
  }, [bookingData.date, pendingTime, selectedDoctor, slotError, slotsLoading, targetDate, targetDoctorId, timeSlots]);

  // Handlers
  const openBookingModal = (doctor) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { booking: doctor._id, bookingDate: visitDate } });
      return;
    }
    setSelectedDoctor(doctor);
    setStep(1);
    setBookingData({ date: visitDate, time: "", reason: "" });
    setError('');
  };

  const closeBookingModal = () => {
    if (isProcessing) return;
    if (targetDoctorId) navigate('/appointments', { replace: true });
    setPendingTime('');
    setSelectedDoctor(null);
    setError('');
  };

  const handleConfirm = async () => {
    setIsProcessing(true);
    setError('');
    try {
      const res = await appointmentAPI.book({
        doctorId: selectedDoctor._id,
        date: bookingData.date,
        time: bookingData.time,
        reason: bookingData.reason.trim(),
      });
      if (res.data.success) {
        setRetry(n => n + 1);
        setStep(4); // Move to success step
      } else {
        setError(res.data.message || 'Booking failed.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Booking failed. Please try again.';
      setError(msg);
      if ([409, 400].includes(err.response?.status)) {
        setBookingData(previous => ({ ...previous, time: '' }));
        setStep(1);
        reloadSlots();
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Get user display info
  const patientName = user?.fullName || 'Patient';
  const patientAge = profile?.age || 'N/A';
  const patientGender = profile?.gender || 'N/A';

  if (user?.role === 'admin') return <Navigate replace to="/admin/appointments" />;
  if (user?.role === 'doctor') {
    return (
      <div className="appointment-page" style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '80vh', textAlign: 'center'}}>
        <Stethoscope size={64} style={{color: '#94a3b8', marginBottom: '20px'}}/>
        <h2>Restricted Access</h2>
        <p style={{color: '#64748b', maxWidth: '400px', margin: '10px auto 20px'}}>This page is for patients to book appointments. As a doctor, you can manage your appointments from your schedule.</p>
        <button className="btn-primary" onClick={() => navigate('/doc-schedule')}>Go to My Schedule</button>
      </div>
    );
  }

  return (
    <div className="appointment-page">
      
      {/* 1. PAGE HEADER */}
      <header className="page-header">
        <div className="header-icon-box">
          <CalendarIcon size={28} />
        </div>
        <h1>Book a Doctor Appointment</h1>
        <p>Find specialists and schedule your consultation securely.</p>
        <Link className="visit-link" to="/my-appointments">My appointments</Link>
      </header>

      <div className="appointment-layout">
        
        {/* 2. SEARCH & FILTERS */}
        <aside className="filters-sidebar">
          <div className="search-box">
            <Search size={18} className="search-icon" />
            <input 
              type="text" 
              placeholder="Search doctors, hospitals..." 
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            />
          </div>

          <label className="visit-filter">Available on (IST)
            <input type="date" min={clinicToday()} value={visitDate}
              onChange={e => { setVisitDate(e.target.value); setPage(1); }} />
          </label>
          {(visitDate || searchQuery || selectedSpec !== 'All') && (
            <button className="btn-outline-primary" onClick={() => {
              setVisitDate(''); setSearchQuery(''); setSelectedSpec('All'); setPage(1);
            }}>Clear filters</button>
          )}

          <div className="filter-group">
            <h3>Specialization</h3>
            <div className="spec-pills">
              {SPECIALIZATIONS.map(spec => (
                <button 
                  key={spec}
                  className={`spec-pill ${selectedSpec === spec ? 'active' : ''}`}
                  onClick={() => { setSelectedSpec(spec); setPage(1); }}
                >
                  {spec}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* 3. DOCTOR LIST SECTION */}
        <main className="doctor-list-main">
          <div className="list-header">
            <h2>{visitDate ? 'Available Doctors' : 'Verified Doctors'}</h2>
            {!loading && !directoryError && <span>{pagination.count} found</span>}
          </div>

          {targetError && <p role="alert">{targetError}</p>}
          {directoryError ? (
            <div role="alert">Could not load doctors. <button className="btn-outline" onClick={() => setRetry(n => n + 1)}>Retry</button></div>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: '60px' }}>
              <Loader size={40} style={{ animation: 'spin 1s linear infinite' }} />
              <p style={{ marginTop: '16px', color: '#94a3b8' }}>Loading doctors...</p>
            </div>
          ) : (
            <div className="doctors-grid">
              {doctors.map(doc => {
                const name = doc.user?.fullName || 'Doctor';
                const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2);
                return (
                  <div key={doc._id} className="doctor-card">
                    <div className="doc-card-header">
                      <div className="doc-avatar">{initials}</div>
                      <div className="doc-basic-info">
                        <h3>{name}</h3>
                        <span className="doc-spec">{doc.specialization}</span>
                        <div className="doc-rating">
                          <Star size={14} className="star-icon" fill="#eab308" />
                          <span>{doc.totalRatings ? doc.rating + " rating" : "No ratings yet"}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="doc-details">
                      <div className="detail-row">
                        <Stethoscope size={16} /> <span>{doc.experience || 0} Years Experience</span>
                      </div>
                      <div className="detail-row">
                        <MapPin size={16} /> <span>{doc.hospital}</span>
                      </div>
                      <div className="detail-row fee-row">
                        <FileText size={16} /> <span>Consultation: <strong>₹{doc.consultationFee}</strong></span>
                      </div>
                    </div>

                    {visitDate && doc.openings?.length > 0 && <p>{doc.openings.length} open slots from {doc.openings[0]} IST</p>}
                    <div className="doc-actions">
                      <button className="btn-outline-primary" onClick={() => {
                        setSelectedDoctor(doc);
                        setStep(0);
                      }}>View Profile</button>
                      <button className="btn-primary" onClick={() => openBookingModal(doc)}>
                        Book Appointment
                      </button>
                    </div>
                  </div>
                );
              })}
              
              {doctors.length === 0 && (
                <div className="no-doctors">
                  <Stethoscope size={40} />
                  <h3>No doctors found</h3>
                  <p>Try adjusting your search or filters.</p>
                </div>
              )}
            </div>
          )}
          {!loading && !directoryError && pagination.pages > 1 && (
            <nav className="visit-pagination" aria-label="Doctor pages">
              <button className="btn-outline-primary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              Page {page} of {pagination.pages}
              <button className="btn-outline-primary" disabled={page >= pagination.pages} onClick={() => setPage(page + 1)}>Next</button>
            </nav>
          )}
        </main>
      </div>

      {/* BOOKING MODAL */}
      {selectedDoctor && (
        <div className="booking-modal-overlay" role="dialog" aria-modal="true" aria-label="Book appointment"
          onKeyDown={e => { if (e.key === "Escape") closeBookingModal(); }}>
          <div className="booking-modal">
            
            {/* Modal Header */}
            <div className="modal-header">
              {step > 1 && step < 4 ? (
                <button className="back-btn" disabled={isProcessing} onClick={() => { setStep(step - 1); setError(""); }}>
                  <ChevronLeft size={20} /> Back
                </button>
              ) : <div></div>}
              
              {step < 4 && (
                <button className="close-btn" autoFocus disabled={isProcessing} aria-label="Close booking" onClick={closeBookingModal}>
                  <X size={24} />
                </button>
              )}
            </div>

            <div className="modal-body">
              
              {/* Doctor Profile Preview */}
              {step < 4 && (
                <div className="booking-doc-preview">
                  <div className="doc-avatar small">
                    {(selectedDoctor.user?.fullName || 'D').split(' ').map(n => n[0]).join('').substring(0, 2)}
                  </div>
                  <div>
                    <h3>{selectedDoctor.user?.fullName}</h3>
                    <p>{selectedDoctor.specialization} • {selectedDoctor.hospital}</p>
                  </div>
                </div>
              )}

              {step === 0 && (
                <div className="booking-step">
                  <h2 className="step-title">Doctor profile</h2>
                  {selectedDoctor.bio && <p>{selectedDoctor.bio}</p>}
                  <p>{selectedDoctor.experience} years of experience</p>
                  <p>Consultation fee ₹{selectedDoctor.consultationFee}</p>
                  <button className="btn-primary full-width mt-4" onClick={() => openBookingModal(selectedDoctor)}>
                    Book Appointment
                  </button>
                </div>
              )}

              {/* STEP 1: DATE & TIME */}
              {step === 1 && (
                <div className="booking-step slide-in">
                  <h2 className="step-title">Select Date & Time</h2>
                  
                  <div className="form-group">
                    {error && <p role="alert">{error}</p>}
                    <label htmlFor="visit-day">Appointment Date</label>
                    <div className="date-input-wrapper">
                      <CalendarIcon size={18} />
                      <input 
                        id="visit-day" type="date"
                        min={clinicToday()}
                        value={bookingData.date}
                        onChange={e => { setError(''); setBookingData({ ...bookingData, date: e.target.value, time: '' }); }}
                      />
                    </div>
                  </div>

                  {bookingData.date && (
                    <div className="form-group">
                      <label>Available Slots (IST)</label>
                      {targetTime && selectedDoctor._id === targetDoctorId && bookingData.date === targetDate && !slotsLoading && !slotError && !bookingData.time && !timeSlots.some(slot => slot.time === targetTime && slot.available) && (
                        <p role="status">The requested time is unavailable. Choose another slot.</p>
                      )}
                      {slotError ? <p role="alert">{slotError} <button className="btn-outline-primary" onClick={reloadSlots}>Retry</button></p> : slotsLoading ? (
                        <p style={{ color: '#94a3b8', textAlign: 'center', padding: '16px' }}>Loading slots...</p>
                      ) : timeSlots.some(slot => slot.available) ? (
                        <div className="time-slots-grid">
                          {timeSlots.map((slot, idx) => (
                            <button 
                              key={idx}
                              disabled={!slot.available}
                              className={`time-slot ${bookingData.time === slot.time ? 'selected' : ''} ${!slot.available ? 'disabled' : ''}`}
                              aria-pressed={bookingData.time === slot.time}
                              onClick={() => { setError(""); setBookingData({...bookingData, time: slot.time}); }}
                            >
                              {slot.time}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p style={{ color: '#94a3b8', textAlign: 'center', padding: '16px' }}>No slots available for this date</p>
                      )}
                    </div>
                  )}

                  <button 
                    className="btn-primary full-width mt-4"
                    disabled={!bookingData.date || !timeSlots.some(slot => slot.available && slot.time === bookingData.time)}
                    onClick={() => setStep(2)}
                  >
                    Continue
                  </button>
                </div>
              )}

              {/* STEP 2: PATIENT INFO */}
              {step === 2 && (
                <div className="booking-step slide-in">
                  <h2 className="step-title">Patient Details</h2>
                  
                  <div className="auto-fill-notice">
                    <ShieldCheck size={16} /> 
                    <span>Information auto-filled from your profile.</span>
                  </div>

                  <div className="patient-read-only">
                    <div className="read-group">
                      <User size={16} /> <strong>Name:</strong> {patientName}
                    </div>
                    <div className="read-group">
                      <FileText size={16} /> <strong>Age:</strong> {patientAge} | <strong>Gender:</strong> {patientGender}
                    </div>
                  </div>

                  <div className="form-group mt-3">
                    <label htmlFor="visit-reason">Reason for visit / Symptoms (Optional)</label>
                    <textarea id="visit-reason" maxLength={500}
                      placeholder="e.g., Having mild fever and cough for 2 days..."
                      rows="3"
                      value={bookingData.reason}
                      onChange={(e) => setBookingData({...bookingData, reason: e.target.value})}
                    ></textarea>
                    <small>{bookingData.reason.length}/500</small>
                  </div>

                  <button className="btn-primary full-width mt-4" onClick={() => setStep(3)}>
                    Review Booking
                  </button>
                </div>
              )}

              {/* STEP 3: CONFIRMATION SUMMARY */}
              {step === 3 && (
                <div className="booking-step slide-in">
                  <h2 className="step-title">Confirm Appointment</h2>
                  
                  <div className="summary-card">
                    <div className="summary-row">
                      <span>Date & Time</span>
                      <strong>{bookingData.date} at {bookingData.time} IST</strong>
                    </div>
                    <div className="summary-row">
                      <span>Doctor</span>
                      <strong>{selectedDoctor.user?.fullName}</strong>
                    </div>
                    <div className="summary-row">
                      <span>Hospital</span>
                      <strong>{selectedDoctor.hospital}</strong>
                    </div>
                    {bookingData.reason.trim() && <div className="summary-row"><span>Reason</span><strong>{bookingData.reason.trim()}</strong></div>}
                    <div className="summary-row total-row">
                      <span>Consultation Fee</span>
                      <strong>₹{selectedDoctor.consultationFee}</strong>
                    </div>
                  </div>

                  <p>Patients can cancel up to 24 hours before the appointment.</p>
                  {error && <div role="alert" style={{ color: '#ef4444', textAlign: 'center', marginTop: '12px' }}>{error}</div>}

                  <button 
                    className="btn-primary full-width mt-4"
                    onClick={handleConfirm}
                    disabled={isProcessing}
                  >
                    {isProcessing ? "Processing..." : "Confirm & Book"}
                  </button>
                </div>
              )}

              {/* STEP 4: SUCCESS */}
              {step === 4 && (
                <div className="booking-step success-step scale-in">
                  <CheckCircle size={64} className="success-icon" />
                  <h2>Appointment Booked!</h2>
                  <p>Your appointment with <strong>{selectedDoctor.user?.fullName}</strong> has been confirmed for <strong>{bookingData.date}</strong> at <strong>{bookingData.time} IST</strong>.</p>
                  
                  <div className="success-actions">
                    <button className="btn-outline-primary" onClick={closeBookingModal}>
                      Book Another
                    </button>
                    <Link to="/my-appointments" replace className="btn-primary">My appointments</Link>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default BookAppointment;