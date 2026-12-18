import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { aiAPI, reportAPI, doctorAPI, appointmentAPI } from '../services/api';
import AIAssistant from './AIAssistant';
import SymptomChecker from './SymptomChecker';
import ReportAnalysis from './ReportAnalysis';
import ReportUpload from './ReportUpload';
import DoctorDashboard from './DoctorDashboard';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({
  aiAPI: { getSessions: jest.fn(), getSession: jest.fn(), chat: jest.fn(), symptomCheck: jest.fn() },
  reportAPI: { getMyReports: jest.fn(), getById: jest.fn(), getTrends: jest.fn(),
    upload: jest.fn(), getPendingReviews: jest.fn(), review: jest.fn() },
  doctorAPI: { getDashboard: jest.fn() },
  appointmentAPI: { getMyAppointments: jest.fn() },
}));

const mount = component => render(<MemoryRouter>{component}</MemoryRouter>);
const ok = data => ({ data: { success: true, data } });
beforeEach(() => {
  useAuth.mockReturnValue({ isAuthenticated: true, user: { id: 'patient', role: 'patient' } });
});

test('failed checks never show fake conditions and edits clear previous results', async () => {
  aiAPI.symptomCheck.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(ok([{
    disease: { id: '1', name: 'Example', slug: 'example' }, matchedSymptoms: ['fever'],
  }]));
  mount(<SymptomChecker />);
  fireEvent.change(screen.getByLabelText('Symptom'), { target: { value: 'Fever, fever, Cough' } });
  fireEvent.click(screen.getByText('Check symptoms'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not check');
  expect(aiAPI.symptomCheck).toHaveBeenCalledWith(['Fever', 'Cough']);
  expect(screen.queryByText('Viral Flu')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Check symptoms'));
  expect(await screen.findByText('Example')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Remove Fever'));
  expect(screen.queryByText('Example')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Chest Pain'));
  expect(screen.getByRole('alert')).toHaveTextContent('Possible emergency');
  expect(screen.queryByText('Check symptoms')).not.toBeInTheDocument();
});

test('signed-out assistant does not request private history', () => {
  useAuth.mockReturnValue({ user: null });
  mount(<AIAssistant />);
  expect(screen.getByText('Sign in')).toBeInTheDocument();
  expect(aiAPI.getSessions).not.toHaveBeenCalled();
});

test('chat keeps a failed draft and restores warnings from saved history', async () => {
  aiAPI.getSessions.mockResolvedValue(ok([{ _id: 'one', title: 'Past chat' }]));
  aiAPI.getSession.mockResolvedValue(ok({ messages: [
    { sender: 'user', text: 'Message' }, { sender: 'ai', text: 'Warning', isEmergency: true },
  ] }));
  aiAPI.chat.mockRejectedValue(new Error());
  mount(<AIAssistant />);
  const input = screen.getByPlaceholderText(/Ask about symptoms/);
  fireEvent.change(input, { target: { value: 'My draft' } });
  fireEvent.click(screen.getByLabelText('Send message'));
  expect(await screen.findByRole('alert')).toHaveTextContent('retry');
  expect(input).toHaveValue('My draft');
  fireEvent.click(screen.getByText('Past chat'));
  expect(await screen.findByText('URGENT MEDICAL NOTICE')).toBeInTheDocument();
});

test('save only sends metadata and an explicit choice to skip analysis', async () => {
  reportAPI.getMyReports.mockResolvedValue({ data: { data: [], pages: 1 } });
  reportAPI.upload.mockResolvedValue(ok({ _id: 'saved' }));
  mount(<ReportUpload />);
  const file = new File(['sample'], 'panel.pdf', { type: 'application/pdf' });
  fireEvent.change(screen.getByLabelText('Report file'), { target: { files: [file] } });
  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'blood_test' } });
  fireEvent.change(screen.getByPlaceholderText('e.g. City Path Labs'), { target: { value: 'Test lab' } });
  fireEvent.click(screen.getByText('Save only'));
  expect(await screen.findByText('Report Uploaded Successfully!')).toBeInTheDocument();
  const body = reportAPI.upload.mock.calls[0][0];
  expect(body.get('analyze')).toBe('false');
  expect(body.get('labName')).toBe('Test lab');
  expect(body.get('type')).toBe('blood_test');
});

test('analysis history ignores incompatible units and includes a numeric change', async () => {
  const row = (id, value, unit) => ({ _id: id, title: id, status: 'analyzed', reportDate: '2026-01-01',
    aiAnalysis: { findings: [{ parameter: 'Test', unit, numericValue: value, value: String(value),
      status: 'normal' }] } });
  const current = row('current', 14, 'g/dL');
  reportAPI.getMyReports.mockResolvedValue(ok([current]));
  reportAPI.getById.mockResolvedValue(ok(current));
  reportAPI.getTrends.mockResolvedValue(ok([row('one', 130, 'g/L'), row('two', 12, 'g/dL'), current]));
  mount(<ReportAnalysis />);
  expect(await screen.findByText('+2')).toBeInTheDocument();
  expect(screen.queryByText('130')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Flagged only'));
  expect(screen.getByText('No matching tests.')).toBeInTheDocument();
});

test('doctor queue opens links for reports awaiting review', async () => {
  useAuth.mockReturnValue({ user: { role: 'doctor' }, isAuthenticated: true });
  doctorAPI.getDashboard.mockResolvedValue(ok({}));
  appointmentAPI.getMyAppointments.mockResolvedValue({ data: { pages: 1, data: [] } });
  reportAPI.getPendingReviews.mockResolvedValue(ok([{ _id: 'abc', title: 'Panel', patient: { fullName: 'Test Patient' } }]));
  mount(<DoctorDashboard />);
  fireEvent.click(await screen.findByText('View queue'));
  await waitFor(() => expect(screen.getByRole('link', { name: /Test Patient/ })).toHaveAttribute('href', '/analysis/abc'));
});

test('emergency guidance remains visible even when chat cannot connect', async () => {
  aiAPI.getSessions.mockResolvedValue(ok([]));
  aiAPI.chat.mockRejectedValue(new Error());
  mount(<AIAssistant />);
  fireEvent.change(screen.getByPlaceholderText(/Ask about symptoms/), { target: { value: 'Chest pain' } });
  expect(screen.getByText('Call 112 in India')).toHaveAttribute('href', 'tel:112');
  fireEvent.click(screen.getByLabelText('Send message'));
  expect(await screen.findByText(/draft is ready/)).toBeInTheDocument();
  expect(screen.getByText('Call 112 in India')).toBeInTheDocument();
});
