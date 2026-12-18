import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { authAPI } from '../services/api';
import Login from './Login';
import Signup from './Signup';
import ForgotPassword from './ForgotPassword';
import ResetPassword from './ResetPassword';

jest.mock('../services/api', () => ({
  authAPI: { login: jest.fn(), register: jest.fn(), getMe: jest.fn(), forgotPassword: jest.fn(), resetPassword: jest.fn() },
}));

const success = { data: { success: true, data: { token: 'example', user: { role: 'patient', id: '123' } } } };
function Result() {
  const { pathname, search } = useLocation();
  return <p>{pathname + search}</p>;
}
function mount(url, state = {}) {
  const [pathname, hash] = url.split('#');
  render(<MemoryRouter initialEntries={[{ pathname, hash: hash ? '#' + hash : '', state }]}>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="*" element={<Result />} />
      </Routes>
    </AuthProvider>
  </MemoryRouter>);
}

const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => { sessionStorage.clear(); localStorage.clear(); });

test.each([true, false])('remember choice controls session persistence (%s)', async remember => {
  authAPI.login.mockResolvedValue(success);
  authAPI.getMe.mockResolvedValue(success);
  mount('/login', { visits: true });
  change('Email Address', 'test@example.com');
  change('Password', 'Example123!');
  if (remember) fireEvent.click(screen.getByLabelText('Remember me'));
  fireEvent.click(screen.getByText('Login as Patient'));
  expect(await screen.findByText('/my-appointments')).toBeInTheDocument();
  expect(localStorage.getItem('hs_token')).toBe(remember ? 'example' : null);
  expect(sessionStorage.getItem('hs_token')).toBe(remember ? null : 'example');
});

test('signup keeps booking details, clears role errors and validates dates', async () => {
  authAPI.register.mockResolvedValue(success);
  mount('/login', { booking: 'doc', bookingDate: '2099-04-01', bookingTime: '09:00' });
  fireEvent.click(screen.getByText('Doctor'));
  fireEvent.click(screen.getByText('Register here'));
  expect(screen.getByLabelText('Specialization')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Patient'));
  change('Full Name', 'Sample Patient');
  change('Mobile Number', '9999999999');
  change('Email Address', 'sample@example.org');
  change('Date of Birth', '2099-01-02');
  change('Gender', 'other');
  change('Password', 'Example123!');
  change('Confirm Password', 'Example123!');
  fireEvent.click(screen.getByText('Create Account'));
  expect(screen.getByText('Choose today or an earlier date')).toBeInTheDocument();
  change('Date of Birth', '1999-01-02');
  screen.getAllByRole('checkbox').forEach(box => fireEvent.click(box));
  expect(screen.queryByText('You must accept the Terms')).toBeNull();
  fireEvent.click(screen.getByText('Create Account'));
  expect(await screen.findByText('/appointments?doctorId=doc&date=2099-04-01&time=09%3A00')).toBeInTheDocument();
});

test('forgot password keeps email, allows corrections and provides a resend countdown', async () => {
  authAPI.forgotPassword.mockResolvedValue({ data: { success: true } });
  mount('/login');
  change('Email Address', 'test@example.org');
  fireEvent.click(screen.getByText('Forgot Password?'));
  fireEvent.click(screen.getByText('Send reset link'));
  expect(await screen.findByText(/Resend in/)).toBeDisabled();
  fireEvent.click(screen.getByText('Change email address'));
  expect(screen.getByLabelText('Email Address')).toHaveValue('test@example.org');
});

test('reset requires a valid fragment and matching passwords', async () => {
  const token = 'a'.repeat(64);
  authAPI.resetPassword.mockResolvedValue({ data: { success: true } });
  mount('/reset-password#' + token);
  change('New Password', 'Example123!');
  fireEvent.click(screen.getByText('Save new password'));
  expect(screen.getByRole('alert')).toHaveTextContent('do not match');
  change('Confirm New Password', 'Example123!');
  fireEvent.click(screen.getByText('Save new password'));
  await waitFor(() => expect(authAPI.resetPassword).toHaveBeenCalledWith(token, 'Example123!'));
  expect(await screen.findByText('Password updated')).toBeInTheDocument();
});

test('a missing reset token provides a recovery link', () => {
  mount('/reset-password');
  expect(screen.getByText('Request a new link')).toHaveAttribute('href', '/forgot-password');
});
