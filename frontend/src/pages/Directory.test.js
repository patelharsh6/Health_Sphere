import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { aiAPI, medicineAPI, doctorAPI } from '../services/api';
import DiseaseListing from './DiseaseListing';
import MedicineListing from './MedicineListing';
import MedicineDetail from './MedicineDetail';
import DoctorListing from './DoctorListing';
import BookAppointment from './BookAppointment';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, user: { role: 'patient' } }),
}));
jest.mock('../services/api', () => ({
  aiAPI: { getDiseaseCategories: jest.fn(), getAllDiseases: jest.fn() },
  medicineAPI: { getCategories: jest.fn(), getAll: jest.fn(), getBySlug: jest.fn() },
  doctorAPI: { getAll: jest.fn(), getById: jest.fn(), getSlots: jest.fn() },
}));

const mount = (url, component) => render(<MemoryRouter initialEntries={[url]}>{component}</MemoryRouter>);
const ok = (data, extra) => ({ data: { success: true, data, count: data.length, pages: 1, ...extra } });
const doctor = {
  _id: 'abc', user: { fullName: 'Dr Example' }, specialization: 'ENT', isVerified: true,
  weeklySchedule: [{ day: 'Monday', enabled: true, slots: ['09:00'] }], openings: ['09:00'],
};

test('changing disease severity resets pagination and preserves symptom search', async () => {
  aiAPI.getDiseaseCategories.mockResolvedValue(ok(['Other']));
  aiAPI.getAllDiseases.mockResolvedValue(ok([{ _id: 'x', slug: 'x', name: 'Example' }], { pages: 2, count: 13 }));
  mount('/diseases?search=cough&page=2', <DiseaseListing />);
  expect(await screen.findByText('13 conditions')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Severity'), { target: { value: 'mild' } });
  await waitFor(() => expect(aiAPI.getAllDiseases).toHaveBeenCalledWith(
    expect.objectContaining({ search: 'cough', page: 1, severity: 'mild' })));
});

test('failed medicine filters do not hide results and can be retried', async () => {
  medicineAPI.getCategories.mockRejectedValueOnce(new Error()).mockResolvedValue(ok([], { types: ['Tablet'] }));
  medicineAPI.getAll.mockResolvedValue(ok([{ _id: 'y', slug: 'example', name: 'Example' }]));
  mount('/medicines', <MedicineListing />);
  expect(await screen.findByText('Example')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Retry'));
  expect(await screen.findByText('Tablet')).toBeInTheDocument();
});

test('medicine retry recovers and retains prescription and type filters', async () => {
  medicineAPI.getCategories.mockResolvedValue(ok([], { types: ['Tablet'] }));
  medicineAPI.getAll.mockRejectedValueOnce(new Error()).mockResolvedValue(ok([
    { _id: 'y', slug: 'example', name: 'Example', genericName: 'Generic' },
  ]));
  mount('/medicines?prescriptionRequired=otc&type=Tablet', <MedicineListing />);
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByText('Generic')).toBeInTheDocument();
  expect(medicineAPI.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ prescriptionRequired: 'otc', type: 'Tablet' }));
});

test('medicine detail distinguishes network errors and links to resolved records', async () => {
  medicineAPI.getBySlug.mockRejectedValueOnce(new Error()).mockResolvedValue(ok({
    name: 'Example', description: 'Long description', conditions: [{ name: 'Condition', slug: 'real-slug' }],
  }));
  mount('/medicines/example', <Routes><Route path="/medicines/:slug" element={<MedicineDetail />} /></Routes>);
  fireEvent.click(await screen.findByText('Try again'));
  expect(await screen.findByText('Condition')).toHaveAttribute('href', '/diseases/real-slug');
  expect(screen.getByText('Long description')).toBeInTheDocument();
});

test('profile passes only free times to booking and booking rechecks availability', async () => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  doctorAPI.getAll.mockResolvedValue(ok([doctor]));
  doctorAPI.getById.mockResolvedValue(ok(doctor));
  doctorAPI.getSlots.mockResolvedValueOnce(ok([{ time: '09:00', available: true }, { time: '09:30', available: false }]))
    .mockResolvedValue(ok([{ time: '09:00', available: false }]));
  mount('/doctors?date=2099-01-05&maxFee=500', <Routes>
    <Route path="/doctors" element={<DoctorListing />} />
    <Route path="/appointments" element={<BookAppointment />} />
  </Routes>);
  fireEvent.click(await screen.findByText('View Profile'));
  const link = await screen.findByRole('link', { name: '09:00' });
  expect(screen.queryByText('09:30')).toBeNull();
  expect(link.getAttribute('href')).toContain('date=2099-01-05&time=09%3A00');
  fireEvent.click(link);
  expect(await screen.findByText(/requested time is unavailable/)).toBeInTheDocument();
  expect(doctorAPI.getSlots).toHaveBeenCalledTimes(2);
});

test('an available requested time is selected without confirming the appointment', async () => {
  doctorAPI.getAll.mockResolvedValue(ok([]));
  doctorAPI.getById.mockResolvedValue(ok(doctor));
  doctorAPI.getSlots.mockResolvedValue(ok([{ time: '09:00', available: true }]));
  mount('/appointments?doctorId=abc&date=2099-01-05&time=09%3A00', <BookAppointment />);
  await waitFor(() => expect(screen.getByText('09:00')).toHaveClass('selected'));
});
