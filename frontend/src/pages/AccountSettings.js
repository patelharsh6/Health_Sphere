import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Lock, LogOut, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AccountSettings({ openPassword }) {
  const { user, updateAccount, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function perform(action) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the change. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function toggle(key, value) {
    perform(async () => {
      await updateAccount({ [key]: value });
      setMessage('Preferences saved.');
    });
  }

  return <main className="account-settings">
    <section className="profile-card">
      <h2><User size={19} /> Account</h2>
      <p>{user.fullName} · {user.email}</p>
      <Link to="/profile" className="profile-settings-link">View and edit profile →</Link>
    </section>
    <section className="profile-card">
      <h2><Bell size={19} /> Preferences</h2>
      {user.role !== 'admin' && <label className="preference-row">
        <span>Appointment reminders
          <small>Show a reminder on your dashboard when you have visits today (IST). No email or SMS.</small>
        </span>
        <input type="checkbox" disabled={busy} checked={user.preferences?.visitReminders !== false}
          onChange={e => toggle('visitReminders', e.target.checked)} />
      </label>}
      <label className="preference-row">
        <span>Reduce motion<small>Minimize animations and transitions across HealthSphere.</small></span>
        <input type="checkbox" disabled={busy} checked={!!user.preferences?.reduceMotion}
          onChange={e => toggle('reduceMotion', e.target.checked)} />
      </label>
      {message && <p role="status">{message}</p>}
    </section>
    <section className="profile-card">
      <h2><Lock size={19} /> Password and sessions</h2>
      <div className="settings-list">
        <button className="setting-btn" disabled={busy} onClick={openPassword}>Change Password</button>
        <button className="setting-btn" disabled={busy} onClick={() => { logout(); navigate('/login', { replace: true }); }}>
          Sign out on this device
        </button>
        {confirm ? <div className="confirm-logout">
          <p>Sign out of every session, including this device?</p>
          <button className="btn-outline" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
          <button className="btn-text-danger" disabled={busy} onClick={() => perform(async () => {
            await logoutAll();
            navigate('/login', { replace: true });
          })}>Confirm sign out</button>
        </div> : <button className="setting-btn" disabled={busy} onClick={() => setConfirm(true)}>
          <span className="setting-info"><LogOut size={17} /> Sign out on all devices</span>
        </button>}
      </div>
    </section>
    {error && <p className="pw-form-error" role="alert">{error}</p>}
  </main>;
}
