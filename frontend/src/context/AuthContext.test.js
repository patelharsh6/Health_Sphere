import { act, renderHook, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { authAPI } from '../services/api';

jest.mock('../services/api', () => ({
  authAPI: { getMe: jest.fn(), logout: jest.fn(), changePassword: jest.fn(), uploadAvatar: jest.fn() },
}));

const me = { data: { success: true, data: { user: { id: 'sample' }, profile: { height: 170 } } } };

async function mount() {
  localStorage.setItem('hs_token', 'initial');
  authAPI.getMe.mockResolvedValue(me);
  authAPI.logout.mockResolvedValue({});
  const { result } = renderHook(useAuth, { wrapper: AuthProvider });
  await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
  return result;
}

afterEach(() => localStorage.clear());

test('a late password or photo response cannot restore a signed-out account', async () => {
  const auth = await mount();
  authAPI.changePassword.mockResolvedValue({ data: { data: { token: 'rotated' } } });
  authAPI.uploadAvatar.mockResolvedValue({ data: { data: { avatar: '/photo.jpg' } } });
  await act(async () => {
    const password = auth.current.changePassword('old', 'new');
    const avatar = auth.current.uploadAvatar(new File([], 'photo.jpg'));
    auth.current.logout();
    await Promise.all([password, avatar]);
  });
  expect(auth.current.user).toBeNull();
  expect(localStorage.getItem('hs_token')).toBeNull();
  expect(localStorage.getItem('hs_user')).toBeNull();
});

test('a transient refresh failure keeps the current profile and session', async () => {
  const auth = await mount();
  authAPI.getMe.mockRejectedValueOnce(new Error('offline'));
  await act(async () => { expect(await auth.current.refreshProfile()).toBe(false); });
  expect(auth.current.profile.height).toBe(170);
  expect(auth.current.isAuthenticated).toBe(true);
});
