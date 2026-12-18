const { configured, sendResetEmail } = require('../src/utils/resetEmail');
const logPath = require('../src/utils/logPath');

const original = process.env;
const originalFetch = global.fetch;
beforeEach(() => {
  process.env = { ...original, RESET_CLIENT_URL: 'https://app.example.org/', RESET_EMAIL_FROM: 'accounts@example.org', RESEND_API_KEY: 'mock' };
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
});
afterEach(() => {
  process.env = original;
  global.fetch = originalFetch;
});

test('sends a single reset email with a fragment link to the configured origin', async () => {
  await sendResetEmail('test@example.org', 'sample');
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, options] = global.fetch.mock.calls[0];
  expect(url).toBe('https://api.resend.com/emails');
  expect(JSON.parse(options.body)).toMatchObject({
    to: ['test@example.org'], text: expect.stringContaining('https://app.example.org/reset-password#sample'),
  });
  expect(logPath({ originalUrl: '/api/auth/reset-password/sample?token=sample' })).not.toContain('sample');
});

test('invalid configuration and provider failures are detected', async () => {
  global.fetch.mockResolvedValueOnce({ ok: false });
  await expect(sendResetEmail('test@example.org', 'sample')).rejects.toThrow();
  process.env.RESET_CLIENT_URL = 'http://app.example.org';
  expect(configured()).toBe(false);
});
