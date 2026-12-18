import React, { useState } from 'react';
import {
  Search, Filter, Star, MapPin,
  Clock, X, Award, ChevronRight,
  Stethoscope, ShieldCheck, Loader
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { doctorAPI } from '../services/api';
import './DoctorListing.css';

import { SPECIALIZATIONS } from '../specializations';
import { useDirectory, DirectoryTools, DirectoryPages } from './Directory';
import useAppointmentSlots, { clinicToday } from './useAppointmentSlots';

const workingDays = doc => doc.weeklySchedule?.filter(day => day.enabled && day.slots?.length) || [];
const bookingLink = (doctor, date, time) => '/appointments?' + new URLSearchParams({
  doctorId: doctor._id, specialization: doctor.specialization,
  ...(date && { date }), ...(time && { time }),
});

const DoctorListing = () => {
  const list = useDirectory(doctorAPI.getAll);
  const { loading, error, items: filteredDoctors } = list;
  const date = list.get('date');
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [previewDate, setPreviewDate] = useState('');
  const availability = useAppointmentSlots(selectedDoctor?._id, previewDate);
  const free = availability.slots.filter(slot => slot.available);

  return (
    <div className="doctor-listing-page">

      {/* 1. PAGE HEADER */}
      <header className="listing-header">
        <div className="header-content">
          <h1>Find a Doctor</h1>
          <p>Connect with verified healthcare professionals and book your consultation.</p>
        </div>
      </header>

      <div className="listing-layout">

        {/* 2. SEARCH & FILTERS */}
        <div className="filter-bar">
          <div className="search-input-box">
            <Search size={20} className="search-icon" />
            <input
              type="text"
              aria-label="Search doctors" maxLength={100}
              placeholder="Doctor, specialty or clinic"
              value={list.get("search")}
              onChange={e => list.change("search", e.target.value)}
            />
          </div>

          <div className="filter-dropdowns">
            <div className="filter-select">
              <Filter size={16} className="filter-icon" />
              <select aria-label="Specialty" value={list.get("specialization", "All")} onChange={e => list.change("specialization", e.target.value)}>
                {SPECIALIZATIONS.map(spec => (
                  <option key={spec} value={spec}>{spec}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <DirectoryTools list={list} doctors>
          <label>Available on (IST)
            <input type="date" min={clinicToday()} value={date} onChange={e => list.change('date', e.target.value)} />
          </label>
          <label>Max fee (₹)
            <input type="number" min="0" placeholder="Any" value={list.get('maxFee')} onChange={e => list.change('maxFee', e.target.value)} />
          </label>
        </DirectoryTools>

        {/* 3. DOCTOR CARDS GRID */}
        <div className="doctor-results">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px' }}>
              <Loader size={40} style={{ animation: 'spin 1s linear infinite' }} />
              <p style={{ marginTop: '16px', color: '#94a3b8' }}>Loading doctors...</p>
            </div>
          ) : error ? (
            <div className="no-results" role="alert">{error}<button className="directory-retry" onClick={list.reload}>Try again</button></div>
          ) : (
            <>
              <p className="results-count">{list.count} doctors</p>

              <div className="doctor-grid">
                {filteredDoctors.map(doc => {
                  const scheduled = workingDays(doc).length > 0;
                  const name = doc.user?.fullName || 'Doctor';
                  const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2);

                  return (
                    <div key={doc._id} className="doctor-card">

                      <div className={`avail-badge status-${date && doc.openings?.length ? "green" : "neutral"}`}>
                        <span className="dot"></span> {date && doc.openings?.length ? doc.openings.length + " open · " + doc.openings?.[0] + " IST" : scheduled ? "Weekly schedule" : "No schedule"}
                      </div>

                      <div className="doc-card-top">
                        <div className="doc-avatar-large">{initials}</div>
                        <div className="doc-info-main">
                          <h3>{name}</h3>
                          <span className="doc-spec-badge">{doc.specialization}</span>
                          <div className="doc-rating-reviews">
                            {doc.totalRatings > 0 ? <><div className="rating-box">
                              <Star size={14} className="star-fill" /> {doc.rating || 0}
                            </div>
                            <span className="reviews-text">({doc.totalRatings || 0} reviews)</span></> : "No ratings yet"}
                          </div>
                        </div>
                      </div>

                      <div className="doc-card-mid">
                        <div className="info-row">
                          <Award size={16} /> <span>{doc.experience || 0} Years Experience</span>
                        </div>
                        <div className="info-row">
                          <MapPin size={16} /> <span>{doc.hospital}</span>
                        </div>
                        <div className="info-row fee">
                          <span>Consultation Fee:</span> <strong>₹{doc.consultationFee}</strong>
                        </div>
                      </div>

                      <div className="doc-card-actions">
                        <button className="btn-secondary" onClick={() => { setPreviewDate(date || clinicToday()); setSelectedDoctor(doc); }}>
                          View Profile
                        </button>
                        {scheduled && <Link to={bookingLink(doc, date)} className="btn-primary-link">
                          Book Appointment
                        </Link>}
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredDoctors.length === 0 && (
                <div className="no-results">
                  <Stethoscope size={48} className="text-muted" />
                  <h3>No doctors found</h3>
                  <p>Try adjusting your search or filters to find what you're looking for.</p>
                  <button className="btn-outline mt-3" onClick={list.reset}>
                    Clear Filters
                  </button>
                </div>
              )}
              <DirectoryPages list={list} />
            </>
          )}
        </div>

      </div>

      {/* 4. DOCTOR DETAILS MODAL */}
      {selectedDoctor && (
        <dialog className="doctor-modal" aria-label="Doctor profile" ref={node => { if (node && !node.open) node.showModal(); }}
          onCancel={() => setSelectedDoctor(null)}>
            <button className="modal-close" aria-label="Close profile" onClick={() => setSelectedDoctor(null)}>
              <X size={24} />
            </button>

            <div className="modal-header-profile">
              <div className="doc-avatar-huge">
                {(selectedDoctor.user?.fullName || 'D').split(' ').map(n => n[0]).join('').substring(0, 2)}
              </div>
              <div className="modal-header-info">
                <h2>{selectedDoctor.user?.fullName} <ShieldCheck size={20} className="verified-icon" /></h2>
                <p className="modal-spec">{selectedDoctor.specialization}</p>
                {selectedDoctor.bio && <p className="modal-edu">{selectedDoctor.bio}</p>}
              </div>
            </div>

            <div className="modal-body">
              <div className="modal-grid-2">
                <div className="modal-section">
                  <h3><MapPin size={18} /> Clinic Details</h3>
                  <p><strong>{selectedDoctor.hospital}</strong></p>
                </div>
                <div className="modal-section">
                  <h3><Clock size={18} /> Available Days</h3>
                  <p>{workingDays(selectedDoctor).map(s => s.day).join(', ') || 'No schedule published'}</p>
                </div>
              </div>

              <div className="modal-section">
                <h3>Choose a visit time (IST)</h3>
                <input type="date" aria-label="Preview date" min={clinicToday()} value={previewDate}
                  onChange={e => setPreviewDate(e.target.value)} />
                <div className="profile-slots" aria-live="polite">
                  {availability.loading ? 'Checking availability…' : availability.error || (
                    free.length ? free.map(({ time }) => (
                      <Link key={time} to={bookingLink(selectedDoctor, previewDate, time)}>{time}</Link>
                    )) : previewDate ? 'No available slots. Try another date.' : 'Select a date.'
                  )}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <div className="modal-fee">
                <span>Consultation Fee</span>
                <strong>₹{selectedDoctor.consultationFee}</strong>
              </div>
              {workingDays(selectedDoctor).length > 0 && <Link to={bookingLink(selectedDoctor, previewDate)} className="btn-primary-link large">
                Book Appointment <ChevronRight size={18} />
              </Link>}
            </div>
        </dialog>
      )}

    </div>
  );
};

export default DoctorListing;