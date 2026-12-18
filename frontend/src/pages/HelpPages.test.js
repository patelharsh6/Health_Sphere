import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supportAPI } from '../services/api';
import InfoPage from './InfoPage';
import { destination } from './authForms';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({
  supportAPI: { list: jest.fn(), create: jest.fn(), resolve: jest.fn() },
}));

function visit(path, role) {
  useAuth.mockReturnValue({ isAuthenticated: !!role, user: role && { id: '1', role } });
  render(<MemoryRouter initialEntries={[path]}><InfoPage /></MemoryRouter>);
}

const ticket = { _id: '0123456789', subject: 'Missing button', message: 'Help please', topic: 'Technical',
  status: 'open', createdAt: '2026-12-01', owner: { fullName: 'Example', role: 'doctor' } };
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  jest.resetAllMocks();
  supportAPI.list.mockResolvedValue({ data: { data: [], pages: 1 } });
});

test('about links to directory and guest registration', () => {
  visit('/about/');
  expect(screen.getByText('Find a Doctor')).toHaveAttribute('href', '/doctors');
  expect(screen.getByText('Create an account')).toHaveAttribute('href', '/signup');
});

test('guide deep links and role-specific actions', () => {
  visit('/how-it-works?guide=reports', 'doctor');
  expect(screen.getByText('Lab reports')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText(/Upload a report/)).toBeNull();
  fireEvent.click(screen.getByText('For doctors'));
  expect(screen.getByText(/My schedule/)).toHaveAttribute('href', '/schedule');
});

test('FAQ search covers answers, combines with filters and can be reset', () => {
  visit('/faqs?topic=Reports');
  fill('Search FAQs', '10 MB');
  fireEvent.click(screen.getByText('Expand all'));
  expect(screen.getByText(/Get upload help/)).toHaveAttribute('href', '/contact?topic=Reports');
  fireEvent.click(screen.getByText('Collapse all'));
  expect(screen.queryByText(/Get upload help/)).toBeNull();
  fireEvent.click(screen.getByText('Account'));
  expect(screen.getByText(/No matching questions/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Clear filters'));
  fireEvent.click(screen.getByText(/Who can access/));
  expect(screen.getByText(/Access can continue/)).toBeInTheDocument();
});

test('guest drafts encode special characters and never submit a request', () => {
  visit('/contact?topic=Reports');
  fill('Subject', 'A & B');
  fill('Message', 'Hello?');
  fireEvent.click(screen.getByText('Preview email'));
  expect(screen.getByText(/Open email draft/).getAttribute('href')).toMatch(/^mailto:.*subject=%5BReports%5D%20A%20%26%20B&body=Hello%3F$/);
  fill('Message', 'Changed');
  expect(screen.queryByText(/Open email draft/)).toBeNull();
  expect(supportAPI.create).not.toHaveBeenCalled();
  expect(supportAPI.list).not.toHaveBeenCalled();
  expect(destination('doctor', { contact: true })).toBe('/contact');
});

test('failed requests retain text until a confirmed submission refreshes history', async () => {
  supportAPI.create.mockRejectedValueOnce(new Error()).mockResolvedValue({ data: { success: true, data: ticket } });
  visit('/contact', 'patient');
  await screen.findByText(/No requests/);
  fill('Subject', '   ');
  fill('Message', ' Help please ');
  fireEvent.click(screen.getByText('Submit request'));
  expect(supportAPI.create).not.toHaveBeenCalled();
  fill('Subject', 'Missing button');
  fireEvent.click(screen.getByText('Submit request'));
  await screen.findByText(/Could not confirm/);
  expect(screen.getByLabelText('Subject')).toHaveValue(ticket.subject);
  fireEvent.click(screen.getByText('Submit request'));
  await screen.findByText(/submitted. Check My requests/);
  expect(supportAPI.create).toHaveBeenCalledWith({ subject: ticket.subject, message: ticket.message, topic: 'Account' });
  expect(screen.getByLabelText('Message')).toHaveValue('');
  await waitFor(() => expect(supportAPI.list).toHaveBeenCalledTimes(2));
});

test('admin inbox opens with unresolved requests and refreshes after a reply', async () => {
  supportAPI.list.mockResolvedValueOnce({ data: { data: [ticket], pages: 1 } });
  supportAPI.resolve.mockResolvedValue({ data: { success: true } });
  visit('/contact', 'admin');
  fireEvent.click(await screen.findByText(ticket.subject));
  expect(screen.getByLabelText('Request status')).toHaveValue('open');
  fill('Reply to requester', 'Please reload');
  fireEvent.click(screen.getByText('Reply and resolve'));
  await screen.findByText(/Your reply is available/);
  expect(supportAPI.resolve).toHaveBeenCalledWith(ticket._id, 'Please reload');
  await screen.findByText(/No requests/);
});
