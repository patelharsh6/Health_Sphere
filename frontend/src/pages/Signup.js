import { initialRole, destination, PasswordChecklist, validPassword } from './authForms';
import { clinicToday } from './useAppointmentSlots';
import { SPECIALIZATIONS } from '../specializations';
import React, { useState } from 'react';
import {
  User, Mail, Lock, Phone, Calendar,
  Stethoscope, Building, ShieldCheck,
  AlertCircle, CheckCircle, ArrowRight,
  Activity, Eye, EyeOff, Heart
} from 'lucide-react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Signup.css';

const Signup = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const state = useLocation().state || {};
  const [role, setRole] = useState(initialRole(state));
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [formData, setFormData] = useState({
    fullName: '',
    email: state.email || '',
    phone: '',
    password: '',
    confirmPassword: '',
    dob: '',
    gender: '',
    medicalLicense: '',
    specialization: '',
    hospitalId: '',
    inviteCode: '',
    termsAccepted: false,
    aiDisclaimerAccepted: false
  });

  const validateForm = () => {
    let newErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^[0-9]{10}$/;

    if (formData.fullName.trim().length < 2 || formData.fullName.trim().length > 80) newErrors.fullName = 'Enter 2 to 80 characters';
    if (!emailRegex.test(formData.email.trim())) newErrors.email = "Invalid email address";
    if (!phoneRegex.test(formData.phone)) newErrors.phone = "Phone must be 10 digits";

    if (!validPassword(formData.password)) {
      newErrors.password = "Check the password requirements below.";
    }
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    if (role === 'patient') {
      if (!formData.dob) newErrors.dob = "Date of Birth is required";
      else if (formData.dob > clinicToday()) newErrors.dob = 'Choose today or an earlier date';
      if (!formData.gender) newErrors.gender = "Gender is required";
    }
    if (role === 'doctor') {
      if (formData.medicalLicense.trim().length < 4) newErrors.medicalLicense = 'Enter a license number of 4 to 40 characters';
      if (!formData.specialization) newErrors.specialization = "Specialization is required";
    }
    if (role === 'admin') {
      if (formData.hospitalId.trim().length < 2) newErrors.hospitalId = 'Enter a hospital ID of 2 to 40 characters';
      if (!formData.inviteCode.trim()) newErrors.inviteCode = 'Enter your administrator invitation code';
    }

    if (!formData.termsAccepted) newErrors.termsAccepted = "You must accept the Terms";
    if (!formData.aiDisclaimerAccepted) newErrors.aiDisclaimerAccepted = "You must acknowledge AI limitations";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    if (validateForm()) {
      setIsLoading(true);
      try {
        const payload = {
          fullName: formData.fullName.trim(),
          email: formData.email.trim(),
          phone: formData.phone,
          password: formData.password,
          role,
          termsAccepted: formData.termsAccepted,
          aiDisclaimerAccepted: formData.aiDisclaimerAccepted,
        };

        // Add role-specific fields
        if (role === 'patient') {
          payload.dob = formData.dob;
          payload.gender = formData.gender;
        } else if (role === 'doctor') {
          payload.medicalLicense = formData.medicalLicense;
          payload.specialization = formData.specialization;
        } else if (role === 'admin') {
          payload.hospitalId = formData.hospitalId;
          payload.inviteCode = formData.inviteCode;
        }

        const result = await register(payload);
        if (result.success) {
          navigate(destination(result.user?.role || role, state), { replace: true });
        } else {
          setServerError(result.message || 'Registration failed.');
        }
      } catch (err) {
        if (err.response?.data?.errors) setErrors(err.response.data.errors);
        const msg = err.response?.data?.message || 'Registration failed. Please try again.';
        setServerError(msg);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleChange = (e) => {
    if (isLoading) return;
    setServerError('');
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value
    });
    if (errors[name]) {
      setErrors({ ...errors, [name]: '' });
    }
  };

  return (
    <div className="signup-page">

      {/* LEFT: Trust & Branding */}
      <div className="signup-left">
        <div className="signup-brand-inner">
          <Link to="/" className="signup-logo-link">
            <div className="su-logo-icon">
              <Activity size={28} />
            </div>
            <h1>HealthSphere</h1>
          </Link>
          <p className="su-subtitle">Create your secure health account</p>

          <div className="benefit-list">
            <div className="benefit-item">
              <div className="benefit-icon-wrap">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h4>Account controls</h4>
                <p>Manage your profile and active sessions.</p>
              </div>
            </div>
            <div className="benefit-item">
              <div className="benefit-icon-wrap">
                <CheckCircle size={22} />
              </div>
              <div>
                <h4>AI-Assisted Insights</h4>
                <p>Get smart health predictions instantly.</p>
              </div>
            </div>
            <div className="benefit-item">
              <div className="benefit-icon-wrap">
                <Heart size={22} />
              </div>
              <div>
                <h4>Role-Based Access</h4>
                <p>Dedicated portals for Patients & Doctors.</p>
              </div>
            </div>
          </div>

          {/* Decorative */}
          <div className="su-decoration">
            <div className="su-deco-circle su-d1"></div>
            <div className="su-deco-circle su-d2"></div>
          </div>
        </div>
      </div>

      {/* RIGHT: Form */}
      <div className="signup-right">
        <div className="su-form-box">
          {/* Mobile logo */}
          <Link to="/" className="su-mobile-logo">
            <Activity size={24} color="#0d9488" />
            <span>HealthSphere</span>
          </Link>

          <h2>Get Started</h2>
          <p className="su-form-subtitle">Choose the account type that fits your role.</p>

          {/* Role Tabs */}
          <div className="su-role-tabs">
            <button
              className={`su-tab ${role === 'patient' ? 'active' : ''}`}
              aria-pressed={role === 'patient'} disabled={isLoading}
              onClick={() => { setRole('patient'); setErrors({}); setServerError(''); }}
              type="button"
            >
              <User size={16} /> Patient
            </button>
            <button
              className={`su-tab ${role === 'doctor' ? 'active' : ''}`}
              aria-pressed={role === 'doctor'} disabled={isLoading}
              onClick={() => { setRole('doctor'); setErrors({}); setServerError(''); }}
              type="button"
            >
              <Stethoscope size={16} /> Doctor
            </button>
            <button
              className={`su-tab ${role === 'admin' ? 'active' : ''}`}
              aria-pressed={role === 'admin'} disabled={isLoading}
              onClick={() => { setRole('admin'); setErrors({}); setServerError(''); }}
              type="button"
            >
              <Building size={16} /> Admin
            </button>
          </div>

          {serverError && (
            <div role="alert" className="su-server-error">
              <AlertCircle size={16} /> {serverError}
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="su-form">
            {/* Common Fields */}
            <div className="su-input-row">
              <div className="su-input-group">
                <label htmlFor="signup-fullName">Full Name</label>
                <div className="su-input-wrapper">
                  <User size={18} />
                  <input type="text" name="fullName" autoComplete="name" maxLength={80} id="signup-fullName" placeholder="John Doe" value={formData.fullName} onChange={handleChange} />
                </div>
                {errors.fullName && <span className="su-error">{errors.fullName}</span>}
              </div>
              <div className="su-input-group">
                <label htmlFor="signup-phone">Mobile Number</label>
                <div className="su-input-wrapper">
                  <Phone size={18} />
                  <input type="text" name="phone" autoComplete="tel" inputMode="numeric" maxLength={10} id="signup-phone" placeholder="9876543210" value={formData.phone} onChange={handleChange} />
                </div>
                {errors.phone && <span className="su-error">{errors.phone}</span>}
              </div>
            </div>

            <div className="su-input-group">
              <label htmlFor="signup-email">Email Address</label>
              <div className="su-input-wrapper">
                <Mail size={18} />
                <input type="email" name="email" autoComplete="email" id="signup-email" placeholder="john@example.com" value={formData.email} onChange={handleChange} />
              </div>
              {errors.email && <span className="su-error">{errors.email}</span>}
            </div>

            {/* DYNAMIC FIELDS BASED ON ROLE */}
            {role === 'patient' && (
              <div className="su-input-row">
                <div className="su-input-group">
                  <label htmlFor="signup-dob">Date of Birth</label>
                  <div className="su-input-wrapper">
                    <Calendar size={18} />
                    <input type="date" name="dob" autoComplete="bday" max={clinicToday()} id="signup-dob" value={formData.dob} onChange={handleChange} />
                  </div>
                  {errors.dob && <span className="su-error">{errors.dob}</span>}
                </div>
                <div className="su-input-group">
                  <label htmlFor="signup-gender">Gender</label>
                  <select name="gender" id="signup-gender" className="su-select" value={formData.gender} onChange={handleChange}>
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                  {errors.gender && <span className="su-error">{errors.gender}</span>}
                </div>
              </div>
            )}

            {role === 'doctor' && (
              <div className="su-input-row">
                <div className="su-input-group">
                  <label htmlFor="signup-medicalLicense">Medical License No.</label>
                  <div className="su-input-wrapper">
                    <Stethoscope size={18} />
                    <input type="text" name="medicalLicense" maxLength={40} id="signup-medicalLicense" placeholder="MD-12345" value={formData.medicalLicense} onChange={handleChange} />
                  </div>
                  {errors.medicalLicense && <span className="su-error">{errors.medicalLicense}</span>}
                </div>
                <div className="su-input-group">
                  <label htmlFor="signup-specialization">Specialization</label>
                  <select name="specialization" id="signup-specialization" className="su-select" value={formData.specialization} onChange={handleChange}>
                    <option value="">Select</option>
                    {SPECIALIZATIONS.slice(1).map(spec => <option key={spec}>{spec}</option>)}
                  </select>
                  {errors.specialization && <span className="su-error">{errors.specialization}</span>}
                </div>
              </div>
            )}

            {role === 'admin' && (
              <div className="su-input-group">
                <label htmlFor="signup-hospitalId">Hospital ID</label>
                <div className="su-input-wrapper">
                  <Building size={18} />
                  <input type="text" name="hospitalId" maxLength={40} id="signup-hospitalId" placeholder="HOSP-001" value={formData.hospitalId} onChange={handleChange} />
                </div>
                {errors.hospitalId && <span className="su-error">{errors.hospitalId}</span>}
                <label htmlFor="admin-invite">Administrator invitation code</label>
                <div className="su-input-wrapper">
                  <Lock size={18} />
                  <input id="admin-invite" type="password" autoComplete="off" required name="inviteCode"
                    value={formData.inviteCode} onChange={handleChange} />
                </div>
                {errors.inviteCode && <span className="su-error">{errors.inviteCode}</span>}
              </div>
            )}

            {/* Passwords */}
            <div className="su-input-row">
              <div className="su-input-group">
                <label htmlFor="signup-password">Password</label>
                <div className="su-input-wrapper">
                  <Lock size={18} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password" autoComplete="new-password" id="signup-password"
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={handleChange}
                  />
                  <button type="button" className="su-toggle-pw" aria-label="Toggle password visibility" onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && <span className="su-error">{errors.password}</span>}
              </div>
              <div className="su-input-group">
                <label htmlFor="signup-confirmPassword">Confirm Password</label>
                <div className="su-input-wrapper">
                  <Lock size={18} />
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    name="confirmPassword" autoComplete="new-password" id="signup-confirmPassword"
                    placeholder="••••••••"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                  />
                  <button type="button" className="su-toggle-pw" aria-label="Toggle confirmation visibility" onClick={() => setShowConfirm(!showConfirm)}>
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.confirmPassword && <span className="su-error">{errors.confirmPassword}</span>}
              </div>
            </div>

            <PasswordChecklist password={formData.password} confirmation={formData.confirmPassword} />
            <div className="su-checkboxes">
              <label className="su-checkbox-label">
                <input type="checkbox" name="termsAccepted" checked={formData.termsAccepted} onChange={handleChange} />
                <span>I agree to the <Link to="/terms" target="_blank" rel="noopener noreferrer">Terms & Conditions</Link> and <Link to="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link></span>
              </label>
              {errors.termsAccepted && <span className="su-error">{errors.termsAccepted}</span>}

              <label className="su-checkbox-label">
                <input type="checkbox" name="aiDisclaimerAccepted" checked={formData.aiDisclaimerAccepted} onChange={handleChange} />
                <span>I understand that AI suggestions are for assistance, not final diagnosis.</span>
              </label>
              {errors.aiDisclaimerAccepted && <span className="su-error">{errors.aiDisclaimerAccepted}</span>}
            </div>

            <button type="submit" className="su-submit-btn" disabled={isLoading}>
              {isLoading ? (
                <span className="su-btn-loading">
                  <span className="su-spinner"></span> Creating Account...
                </span>
              ) : (
                <>
                  Create Account <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="su-login-link">
              Already have an account? <Link to="/login" state={{ ...state, role, email: formData.email.trim() }}>Login here</Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Signup;