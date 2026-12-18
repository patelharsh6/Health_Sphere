import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { doctorAPI, appointmentAPI, adminAPI } from '../services/api';
import DoctorDashboard from './DoctorDashboard';
import DoctorPatients from './DoctorPatients';
import AdminDashboard from './admin/AdminDashboard';
import AdminUsers from './admin/AdminUsers';
import AdminContent from './admin/AdminContent';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({
  appointmentAPI: { getMyAppointments: jest.fn(), complete: jest.fn() },
  doctorAPI: { getDashboard: jest.fn(), getPatients: jest.fn(), getPatientById: jest.fn(), updatePatientStatus: jest.fn() },
  adminAPI: { getStats: jest.fn(), getUsers: jest.fn(), getDiseases: jest.fn(), getMedicines: jest.fn(), createMedicine: jest.fn() },
}));

const mount = (role, component, path = '/') => {
  useAuth.mockReturnValue({ isAuthenticated: true, user: { role, fullName: 'Dr. Test' } });
  render(<MemoryRouter initialEntries={[path]}>{component}</MemoryRouter>);
};
const ok = (data, meta = {}) => ({ data: { data, success: true, ...meta } });
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
});

test('doctor can complete a started visit and refresh the queue', async () => {
  doctorAPI.getDashboard.mockResolvedValue(ok({ todayAppointments: 1 }));
  appointmentAPI.getMyAppointments.mockResolvedValue(ok([], { pages: 1 })).mockResolvedValueOnce(ok([{
    _id: 'visit', date: '2020-01-01', time: '15:30', patient: { fullName: 'A Patient' }, status: 'confirmed',
  }], { pages: 1 }));
  appointmentAPI.complete.mockResolvedValue({ data: { message: 'Visit saved' } });
  mount('doctor', <DoctorDashboard />);
  fireEvent.click(await screen.findByText('Manage visit'));
  fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'complete' } });
  fireEvent.change(screen.getByLabelText(/Visit notes/), { target: { value: 'Reviewed' } });
  fireEvent.click(screen.getByText('Save and complete'));
  expect(await screen.findByText('Visit saved')).toBeInTheDocument();
  expect(appointmentAPI.complete).toHaveBeenCalledWith('visit', { notes: 'Reviewed', prescription: '' });
  fireEvent.click(screen.getByText('Upcoming'));
  await waitFor(() => expect(appointmentAPI.getMyAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'upcoming' })));
});

test('doctor can mark a patient for follow up', async () => {
  doctorAPI.getPatients.mockResolvedValue(ok([{ _id: 'p', fullName: 'A Patient', status: 'Active' }],
    { pages: 1, total: 1, active: 1 }));
  doctorAPI.getPatientById.mockResolvedValue(ok({ status: 'Active', appointments: [] }));
  doctorAPI.updatePatientStatus.mockResolvedValue(ok({}));
  mount('doctor', <DoctorPatients />);
  fireEvent.click(await screen.findByText('View Records'));
  fireEvent.change(await screen.findByLabelText('Care status'), { target: { value: 'Follow Up' } });
  fireEvent.click(screen.getByText('Save changes'));
  await waitFor(() => expect(doctorAPI.updatePatientStatus).toHaveBeenCalledWith('p', expect.objectContaining({ status: 'Follow Up' })));
});

test('admin retries stats and opens a filtered queue', async () => {
  adminAPI.getStats.mockRejectedValueOnce(new Error()).mockResolvedValue(ok({
    users: { pendingDoctors: 2, suspended: 1 }, today: { date: '2026-12-18', count: 3 }, appointments: { confirmed: 4 },
  }));
  mount('admin', <AdminDashboard />);
  fireEvent.click(await screen.findByText('Retry'));
  expect(await screen.findByText('4 confirmed')).toHaveAttribute('href', '/admin/appointments?status=confirmed');
});

test('admin filters start from the dashboard link and pass page to the API', async () => {
  adminAPI.getUsers.mockResolvedValue(ok([], { count: 21, page: 1, pages: 2 }));
  mount('admin', <AdminUsers />, '/admin/users?status=suspended');
  fireEvent.click(await screen.findByText('Next'));
  await waitFor(() => expect(adminAPI.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'suspended', page: '2' })));
});

test('admin catalog form submits required medicine fields', async () => {
  adminAPI.getDiseases.mockResolvedValue(ok([], { categories: ['Other'] }));
  adminAPI.getMedicines.mockResolvedValue(ok([], { categories: ['Other'], types: ['Tablet'] }));
  adminAPI.createMedicine.mockResolvedValue(ok({}));
  mount('admin', <AdminContent />);
  await waitFor(() => expect(screen.getByText('Medicines')).toBeEnabled());
  fireEvent.click(screen.getByText('Medicines'));
  await waitFor(() => expect(screen.getByText('Add New Entry')).toBeEnabled());
  fireEvent.click(screen.getByText('Add New Entry'));
  for (const [label, value] of Object.entries({ Name: 'Test', Category: 'Other', 'Generic name': 'Example',
    Summary: 'Summary', Type: 'Tablet', 'Prescription required': 'yes', Description: 'Description' })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByText('Publish entry'));
  await waitFor(() => expect(adminAPI.createMedicine).toHaveBeenCalledWith(expect.objectContaining({
    name: 'Test', category: 'Other', type: 'Tablet', prescriptionRequired: true,
  })));
});
