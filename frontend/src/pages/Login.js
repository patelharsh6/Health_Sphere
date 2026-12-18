import { initialRole, destination } from './authForms';
import React, { useState } from 'react';
import {
  Mail, Lock, Eye, EyeOff, ShieldCheck,
  Activity, ArrowRight, CheckCircle, Heart
} from 'lucide-react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Login.css';

const Login = () => {
  const navigate = useNavigate();
  const state = useLocation().state || {};
  const [remember, setRemember] = useState(false);
  const [caps, setCaps] = useState(false);
  const { login } = useAuth();
  const [role, setRole] = useState(initialRole(state));
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({ email: state.email || '', password: '' });
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.email.trim() || !formData.password) {
      setError("Please fill in all fields.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await login(formData.email.trim(), formData.password, role, remember);
      if (result.success) {
        navigate(destination(result.user.role, state), { replace: true });
      } else {
        setError(result.message || 'Login failed. Please try again.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed. Please check your credentials.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">

      {/* LEFT SECTION: BRANDING & TRUST */}
      <div className="login-brand-section">
        <div className="brand-content">
          <Link to="/" className="login-logo">
            <div className="logo-icon-wrap">
              <Activity size={28} />
            </div>
            <h1>HealthSphere</h1>
          </Link>
          <p className="brand-tagline">Your Digital Healthcare Ecosystem</p>

          <div className="trust-points">
            <div className="trust-item">
              <ShieldCheck size={20} /> 
              <span>Secure Medical Data</span>
            </div>
            <div className="trust-item">
              <CheckCircle size={20} /> 
              <span>AI-Assisted Insights</span>
            </div>
            <div className="trust-item">
              <Heart size={20} /> 
              <span>Doctor-Guided Care</span>
            </div>
          </div>

          {/* Decorative Elements */}
          <div className="brand-decoration">
            <div className="deco-circle deco-1"></div>
            <div className="deco-circle deco-2"></div>
            <div className="deco-circle deco-3"></div>
          </div>
        </div>
      </div>

      {/* RIGHT SECTION: FORM */}
      <div className="login-form-section">
        <div className="form-wrapper">
          {/* Mobile logo */}
          <Link to="/" className="mobile-logo">
            <Activity size={24} color="#0d9488" />
            <span>HealthSphere</span>
          </Link>

          <div className="form-header">
            <h2>Welcome Back</h2>
            <p>Please enter your details to access your secure health portal.</p>
          </div>

          {/* ROLE SELECTOR */}
          <div className="role-selector">
            <button
              className={`role-btn ${role === 'patient' ? 'active' : ''}`}
              aria-pressed={role === 'patient'} disabled={isLoading}
              onClick={() => { setRole('patient'); setError(''); }}
              type="button"
            >
              Patient
            </button>
            <button
              className={`role-btn ${role === 'doctor' ? 'active' : ''}`}
              aria-pressed={role === 'doctor'} disabled={isLoading}
              onClick={() => { setRole('doctor'); setError(''); }}
              type="button"
            >
              Doctor
            </button>
            <button
              className={`role-btn ${role === 'admin' ? 'active' : ''}`}
              aria-pressed={role === 'admin'} disabled={isLoading}
              onClick={() => { setRole('admin'); setError(''); }}
              type="button"
            >
              Admin
            </button>
          </div>

          {/* LOGIN FORM */}
          <form onSubmit={handleLogin} className="auth-form">

            <div className="input-group">
              <label htmlFor="login-email">Email Address</label>
              <div className="input-wrapper">
                <Mail size={18} className="input-icon" />
                <input
                  id="login-email" autoComplete="username" disabled={isLoading}
                  type="email"
                  placeholder="name@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="login-password">Password</label>
              <div className="input-wrapper">
                <Lock size={18} className="input-icon" />
                <input
                  id="login-password" autoComplete="current-password" disabled={isLoading}
                  onKeyUp={e => setCaps(e.getModifierState("CapsLock"))} onBlur={() => setCaps(false)}
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                />
                <button
                  type="button"
                  className="toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {caps && <small role="status">Caps Lock is on</small>}
            <div className="form-actions">
              <label className="checkbox-container">
                <input type="checkbox" disabled={isLoading} checked={remember} onChange={e => setRemember(e.target.checked)} />
                <span className="checkmark"></span>
                Remember me
              </label>
              <Link to="/forgot-password" state={{ ...state, role, email: formData.email.trim() }} className="forgot-link">Forgot Password?</Link>
            </div>

            {error && <div role="alert" className="error-message">{error}</div>}

            <button type="submit" className="login-btn" disabled={isLoading}>
              {isLoading ? (
                <span className="btn-loading">
                  <span className="spinner"></span> Verifying...
                </span>
              ) : (
                <>
                  Login as {role.charAt(0).toUpperCase() + role.slice(1)}
                  <ArrowRight size={18} />
                </>
              )}
            </button>

          </form>

          <div className="form-footer">
            <p>Don't have an account? <Link to="/signup" state={{ ...state, role, email: formData.email.trim() }}>Register here</Link></p>
            <div className="security-badge">
              <ShieldCheck size={14} /> On a shared device, leave Remember me unchecked.
            </div>
          </div>

        </div>
      </div>

    </div>
  );
};

export default Login;