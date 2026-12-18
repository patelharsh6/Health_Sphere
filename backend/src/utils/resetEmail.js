const { CLIENT_URL } = require('../config/env');

function resetOrigin() {
  try {
    const url = new URL((process.env.RESET_CLIENT_URL || CLIENT_URL.split(',')[0]).trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function configured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESET_EMAIL_FROM && resetOrigin());
}

async function sendResetEmail(email, token) {
  if (!configured()) throw new Error('Password recovery is unavailable.');
  const link = resetOrigin() + '/reset-password#' + token;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.RESET_EMAIL_FROM,
      to: [email],
      subject: 'Reset your HealthSphere password',
      text: [
        'Use this link within 30 minutes to choose a new HealthSphere password.',
        link,
        'Only the most recent link works. If you did not request this change, ignore this email.',
      ].join('\n\n'),
    }),
  });
  if (!response.ok) throw new Error('Mail provider rejected password recovery.');
}

module.exports = { configured, sendResetEmail };
