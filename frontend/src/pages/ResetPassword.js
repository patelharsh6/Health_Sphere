import { PasswordChecklist, validPassword } from './authForms';
import { useAuth } from '../context/AuthContext';
import React, { useState } from 'react';
import { Lock, Eye, EyeOff, HeartPulse, CheckCircle, Loader, ArrowLeft } from 'lucide-react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { authAPI } from '../services/api';
// Reuses the Login stylesheet so both auth screens stay visually identical.
import './Login.css';

const ResetPassword = () => {
  const { token: legacy } = useParams();
  const { hash } = useLocation();
  const { logout } = useAuth();
  const token = legacy || hash.slice(1);
  const malformed = !/^[a-f0-9]{64}$/.test(token);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!validPassword(password)) {
      setError('Please meet all the password requirements.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await authAPI.resetPassword(token, password);
      logout(false);
      setPassword('');
      setConfirm('');
      setDone(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Could not reset your password. Check your connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-brand-section">
        <div className="brand-content">
          <Link to="/" className="login-logo">
            <div className="logo-icon-wrap">
              <HeartPulse size={28} />
            </div>
            <span>HealthSphere</span>
          </Link>
          <h1 className="brand-tagline">Choose a new password</h1>
          <p>
            Pick something you have not used before. Once you save it, you will be
            signed out everywhere else for your security.
          </p>
        </div>
        <div className="brand-decoration">
          <div className="deco-circle deco-1"></div>
          <div className="deco-circle deco-2"></div>
        </div>
      </div>

      <div className="login-form-section">
        <div className="form-wrapper">
          <Link to="/" className="mobile-logo">
            <HeartPulse size={24} />
            <span>HealthSphere</span>
          </Link>

          {malformed ? (
            <div className="form-header" role="alert">
              <h2>Invalid reset link</h2>
              <Link to="/forgot-password" replace>Request a new link</Link>
            </div>
          ) : done ? (
            <div className="form-header">
              <CheckCircle size={40} style={{ color: '#22c55e', marginBottom: '0.5rem' }} />
              <h2>Password updated</h2>
              <p>Sign in with your new password.</p>
              <Link to="/login" replace className="forgot-link">Back to sign in</Link>
            </div>
          ) : (
            <>
              <div className="form-header">
                <h2>Set a new password</h2>
                <p>Choose a password for your HealthSphere account.</p>
              </div>

              <form onSubmit={handleSubmit} className="auth-form">
                <div className="input-group">
                  <label htmlFor="rp-password">New Password</label>
                  <div className="input-wrapper">
                    <Lock size={18} className="input-icon" />
                    <input
                      id="rp-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter a new password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password" disabled={isLoading}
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

                <div className="input-group">
                  <label htmlFor="rp-confirm">Confirm New Password</label>
                  <div className="input-wrapper">
                    <Lock size={18} className="input-icon" />
                    <input
                      id="rp-confirm"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Re-enter the new password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      autoComplete="new-password" disabled={isLoading}
                    />
                  </div>
                </div>

                <PasswordChecklist password={password} confirmation={confirm} />
                {error && <div role="alert" className="error-message">{error}</div>}

                <button type="submit" className="login-btn" disabled={isLoading}>
                  {isLoading ? (
                    <span className="btn-loading">
                      <Loader size={18} className="spinner" /> Saving...
                    </span>
                  ) : (
                    'Save new password'
                  )}
                </button>
              </form>

              <div className="form-footer">
                <Link to="/forgot-password" className="forgot-link">
                  <ArrowLeft size={14} style={{ verticalAlign: 'middle' }} /> Request a new link
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
