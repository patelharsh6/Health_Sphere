import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { patientAPI, doctorAPI } from '../services/api';
import UserProfile from './UserProfile';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({
  patientAPI: { updateProfile: jest.fn() },
  doctorAPI: { updateProfile: jest.fn() },
  assetUrl: path => path,
}));

let account;
const page = (settings = false) => <MemoryRouter><UserProfile settings={settings} /></MemoryRouter>;
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => {
  account = {
    isAuthenticated: true, loading: false, isVerified: true,
    user: { id: '12345678', fullName: 'Example Person', role: 'patient', phone: '9876543210' },
    profile: { gender: 'other', dateOfBirth: '1990-10-11', height: 170 },
    refreshProfile: jest.fn().mockResolvedValue(true), updateAccount: jest.fn().mockResolvedValue(),
    logoutAll: jest.fn().mockResolvedValue(), changePassword: jest.fn().mockResolvedValue(),
  };
  useAuth.mockImplementation(() => account);
});

test('patient edits survive photo updates and invalid contacts are caught before saving', async () => {
  patientAPI.updateProfile.mockResolvedValue({ data: { success: true } });
  const view = render(page());
  fireEvent.click(screen.getByText('Edit Profile'));
  change('First Name', 'Edited');
  change('Height (cm)', '');
  account.user = { ...account.user, avatar: '/photo.png' };
  view.rerender(page());
  expect(screen.getByLabelText('First Name')).toHaveValue('Edited');
  change('Emergency contact phone', '12');
  fireEvent.click(screen.getByText('Save Changes'));
  expect(screen.getByRole('alert')).toHaveTextContent(/emergency contact/);
  expect(patientAPI.updateProfile).not.toHaveBeenCalled();
  change('Emergency contact phone', '1234567890');
  fireEvent.click(screen.getByText('Save Changes'));
  expect(await screen.findByRole('status')).toHaveTextContent('Profile updated');
  expect(patientAPI.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Edited Person', height: null }));
});

test('doctor can save zero fees and experience using a supported specialty', async () => {
  account.user.role = 'doctor';
  account.profile = { consultationFee: 0, experience: 0, hospital: 'Clinic', specialization: 'ENT' };
  doctorAPI.updateProfile.mockResolvedValue({ data: { success: true } });
  render(page());
  expect(screen.getByText('₹0')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Edit Profile'));
  change('Specialization', 'Cardiologist');
  fireEvent.click(screen.getByText('Save Changes'));
  await waitFor(() => expect(doctorAPI.updateProfile).toHaveBeenCalledWith(expect.objectContaining({
    experience: 0, consultationFee: 0, specialization: 'Cardiologist',
  })));
});

test('admin only edits basic account details', async () => {
  account.user.role = 'admin';
  account.profile = null;
  render(page());
  expect(screen.queryByText('Medical Profile')).toBeNull();
  fireEvent.click(screen.getByText('Edit Profile'));
  change('Last Name', 'Updated');
  fireEvent.click(screen.getByText('Save Changes'));
  expect(await screen.findByRole('status')).toHaveTextContent('Profile updated');
  expect(account.updateAccount).toHaveBeenCalledWith({ fullName: 'Example Updated', phone: '9876543210' });
});

test('preferences save independently and global sign out requires confirmation', async () => {
  render(page(true));
  fireEvent.click(screen.getByRole('checkbox', { name: /Appointment reminders/ }));
  expect(await screen.findByText('Preferences saved.')).toBeInTheDocument();
  expect(account.updateAccount).toHaveBeenCalledWith({ visitReminders: false });
  fireEvent.click(screen.getByText('Sign out on all devices'));
  expect(account.logoutAll).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Confirm sign out'));
  await waitFor(() => expect(account.logoutAll).toHaveBeenCalledTimes(1));
});

test('password errors remain in the dialog and closing clears the draft on reopen', async () => {
  account.changePassword.mockRejectedValue({ response: { data: { message: 'Incorrect password' } } });
  render(page(true));
  fireEvent.click(screen.getByText('Change Password'));
  change('Current Password', 'OldPassword1!');
  change('New Password', 'NewPassword1!');
  change('Confirm New Password', 'NewPassword1!');
  fireEvent.click(screen.getByText('Update Password'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect password');
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  fireEvent.click(screen.getByText('Change Password'));
  expect(screen.getByLabelText('Current Password')).toHaveValue('');
});
