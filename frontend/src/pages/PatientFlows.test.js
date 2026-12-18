import { calendarEvent } from './visitCalendar';
import BookAppointment from './BookAppointment';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { appointmentAPI, doctorAPI, patientAPI, reportAPI } from '../services/api';
import PatientDashboard from './PatientDashboard';
import AppointmentHistory from './AppointmentHistory';
import ReportAnalysis from './ReportAnalysis';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, loading: false, user: { role: 'patient', fullName: 'Test Patient' } }),
}));
jest.mock('../services/api', () => ({
  patientAPI: { getDashboard: jest.fn() },
  doctorAPI: { getSlots: jest.fn(), getAll: jest.fn() },
  appointmentAPI: { book: jest.fn(), cancel: jest.fn(), getMyAppointments: jest.fn(), reschedule: jest.fn() },
  reportAPI: { getById: jest.fn(), getMyReports: jest.fn(), getFile: jest.fn() },
}));

const report = {
  _id: 'report1', title: 'Test report', status: 'analyzed', uploadDate: '2026-01-01',
  aiAnalysis: { riskLevel: 'low', parametersFound: 0 },
};
const success = data => ({ data: { success: true, data } });

test('dashboard retries a failed request and never defaults to low risk', async () => {
  patientAPI.getDashboard.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(success({
    stats: { totalReports: 7 }, visits: [], completedVisits: [], recentReports: [report],
  }));
  render(<MemoryRouter><PatientDashboard /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Try again'));
  expect(await screen.findByText('7')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Test report' })).toHaveAttribute('href', '/analysis/report1');
  expect(screen.queryByText('Low')).not.toBeInTheDocument();
});

test('rescheduling uses the doctor profile for slots and appointment id for saving', async () => {
  const visit = {
    _id: 'visit1', doctor: { fullName: 'Dr Test' }, doctorProfileId: 'profile1',
    date: '2099-01-01', time: '09:00', status: 'confirmed',
  };
  appointmentAPI.getMyAppointments.mockResolvedValue({ data: { data: [visit], pages: 1 } });
  doctorAPI.getSlots.mockResolvedValue(success([
    { time: '10:00', available: false }, { time: '11:00', available: true },
  ]));
  appointmentAPI.reschedule.mockResolvedValue(success({}));
  render(<MemoryRouter><AppointmentHistory /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Reschedule'));
  fireEvent.change(screen.getByLabelText('New date'), { target: { value: '2099-01-02' } });
  const select = await screen.findByRole('combobox');
  expect(doctorAPI.getSlots).toHaveBeenCalledWith('profile1', '2099-01-02');
  expect(screen.queryByRole('option', { name: '10:00' })).not.toBeInTheDocument();
  fireEvent.change(select, { target: { value: '11:00' } });
  fireEvent.click(screen.getByText('Save changes'));
  expect(await screen.findByText('Appointment rescheduled.')).toBeInTheDocument();
  expect(appointmentAPI.reschedule).toHaveBeenCalledWith('visit1', { date: '2099-01-02', time: '11:00' });
});

test('latest analysis downloads by resolved id and handles a missing file', async () => {
  reportAPI.getMyReports.mockResolvedValue(success([report]));
  reportAPI.getById.mockResolvedValue(success(report));
  reportAPI.getFile.mockRejectedValue({ response: { status: 404 } });
  render(<MemoryRouter><ReportAnalysis /></MemoryRouter>);
  expect(await screen.findByText('Unavailable')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Download Report'));
  await waitFor(() => expect(reportAPI.getFile).toHaveBeenCalledWith('report1'));
  expect(await screen.findByRole('alert')).toHaveTextContent('no longer available');
});

test('doctor search requests matching records and opens a profile', async () => {
  doctorAPI.getAll.mockResolvedValue({ data: {
    count: 1, pages: 1,
    data: [{ _id: 'abc', user: { fullName: 'Dr Rao' }, bio: 'Sample biography', hospital: 'City Clinic' }],
  } });
  render(<MemoryRouter><BookAppointment /></MemoryRouter>);
  fireEvent.change(screen.getByPlaceholderText('Search doctors, hospitals...'), { target: { value: 'Rao' } });
  fireEvent.click(await screen.findByText('View Profile'));
  expect(doctorAPI.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Rao', page: 1 }));
  expect(screen.getByText('Sample biography')).toBeInTheDocument();
});

const upcoming = {
  _id: 'visit2', doctorProfileId: 'profile2', doctor: { fullName: 'Dr Test' },
  date: '2099-01-01', time: '01:00', status: 'confirmed', slotDuration: 30,
};

test('calendar export converts IST across midnight and omits private visit details', () => {
  const event = calendarEvent({ ...upcoming, reason: 'Private' });
  expect(event).toContain('DTSTART:20981231T193000Z');
  expect(event).toContain('DTEND:20981231T200000Z');
  expect(event).not.toMatch(/Private|Dr Test/);
});

test('cancelling requires confirmation and sends the reason only on confirmation', async () => {
  appointmentAPI.getMyAppointments.mockResolvedValue(success([upcoming]));
  appointmentAPI.cancel.mockResolvedValue(success({}));
  render(<MemoryRouter><AppointmentHistory /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Cancel'));
  fireEvent.click(screen.getByText('Keep appointment'));
  expect(appointmentAPI.cancel).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Cancel'));
  fireEvent.change(screen.getByLabelText(/Reason shared/), { target: { value: 'Schedule change' } });
  fireEvent.click(screen.getByText('Confirm cancellation'));
  expect(await screen.findByText('Appointment cancelled.')).toBeInTheDocument();
  expect(appointmentAPI.cancel).toHaveBeenCalledWith('visit2', { cancellationReason: 'Schedule change' });
});

test('cancellation cutoff and rebooking point patients to the correct actions', async () => {
  const soon = new Date(Date.now() + 7 * 3600000).toISOString();
  appointmentAPI.getMyAppointments.mockResolvedValueOnce(success([{ ...upcoming, date: soon, time: soon.slice(11, 16) }]))
    .mockResolvedValue(success([{ ...upcoming, status: 'completed' }]));
  render(<MemoryRouter><AppointmentHistory /></MemoryRouter>);
  expect(await screen.findByText(/Cancellation closed/)).toBeInTheDocument();
  expect(screen.queryByText('Cancel')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
  expect(await screen.findByText('Book again')).toHaveAttribute('href', '/appointments?doctorId=profile2');
});

test('booking conflict refreshes the selected day and keeps the visit reason', async () => {
  doctorAPI.getAll.mockResolvedValue(success([{ _id: 'profile2', user: { fullName: 'Dr Test' } }]));
  doctorAPI.getSlots.mockResolvedValueOnce(success([{ time: '09:00', available: true }]))
    .mockResolvedValue(success([{ time: '10:00', available: true }]));
  appointmentAPI.book.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Slot taken' } } });
  render(<MemoryRouter><BookAppointment /></MemoryRouter>);
  fireEvent.click(await screen.findByText('Book Appointment'));
  fireEvent.change(screen.getByLabelText('Appointment Date'), { target: { value: '2099-01-01' } });
  fireEvent.click(await screen.findByText('09:00'));
  fireEvent.click(screen.getByText('Continue'));
  fireEvent.change(screen.getByLabelText(/Reason for visit/), { target: { value: 'Follow up' } });
  fireEvent.click(screen.getByText('Review Booking'));
  fireEvent.click(screen.getByText('Confirm & Book'));
  expect(await screen.findByText('Slot taken')).toBeInTheDocument();
  fireEvent.click(await screen.findByText('10:00'));
  fireEvent.click(screen.getByText('Continue'));
  expect(screen.getByLabelText(/Reason for visit/)).toHaveValue('Follow up');
});
