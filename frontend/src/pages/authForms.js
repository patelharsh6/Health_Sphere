export function initialRole(state) {
  return ['doctor', 'admin'].includes(state?.role) ? state.role : 'patient';
}

export function destination(role, { accountPage, assistant, booking, bookingDate, bookingTime, visits, reports, contact }) {
  if (['/profile', '/settings'].includes(accountPage)) return accountPage;
  if (contact) return '/contact';
  if (assistant) return '/ai-assistant';
  if (role === 'doctor') return '/doc-dashboard';
  if (role === 'admin') return '/admin/dashboard';
  if (booking) return '/appointments?' + new URLSearchParams({
    doctorId: booking, ...(bookingDate && { date: bookingDate }), ...(bookingTime && { time: bookingTime }),
  });
  if (reports) return '/upload';
  return visits ? '/my-appointments' : '/dashboard';
}

export const passwordRules = [
  ['8–72 characters', value => value.length >= 8 && value.length <= 72],
  ['Uppercase', value => /[A-Z]/.test(value)],
  ['Lowercase', value => /[a-z]/.test(value)],
  ['Number', value => /[0-9]/.test(value)],
  ['Symbol @$!%*?&', value => /[@$!%*?&]/.test(value)],
  ['Only letters A–Z, numbers and the listed symbols', value => /^[a-zA-Z0-9@$!%*?&]+$/.test(value)],
];

export const validPassword = value => passwordRules.every(([, test]) => test(value));

export function PasswordChecklist({ password, confirmation }) {
  return <div className="auth-checklist" aria-label="Password requirements">
    {passwordRules.map(([label, test]) => (
      <span key={label} className={test(password) ? 'met' : ''}>{test(password) ? '✓' : '○'} {label}</span>
    ))}
    {confirmation && <span role="status" className={password === confirmation ? 'met' : ''}>
      {password === confirmation ? '✓ Passwords match' : 'Passwords do not match'}
    </span>}
  </div>;
}
