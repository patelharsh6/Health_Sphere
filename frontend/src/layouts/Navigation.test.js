import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Home from '../pages/Home';
import Navbar from './Navbar';
import Footer, { SiteMap } from './Footer';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({ assetUrl: path => path }));

function Result() {
  const { pathname, search } = useLocation();
  return <p>{pathname + search}</p>;
}

function mount(role) {
  useAuth.mockReturnValue({ isAuthenticated: !!role, user: role && { role, fullName: 'Test User' } });
  return render(<MemoryRouter>
    <Navbar />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/sitemap" element={<SiteMap />} />
      <Route path="*" element={<Result />} />
    </Routes>
    <Footer />
  </MemoryRouter>);
}

test.each([
  ['patient', '/dashboard', '/my-appointments'],
  ['admin', '/admin/dashboard', '/admin/appointments'],
  ['doctor', '/doc-dashboard', '/schedule'],
])('shows the right dashboard and calendar to a %s', (role, dashboard, calendar) => {
  mount(role);
  const main = within(screen.getByRole('main'));
  expect(main.getByText('Go to Dashboard')).toHaveAttribute('href', dashboard);
  const nav = screen.getByRole('navigation');
  expect(within(nav).getByRole('link', { name: /My Appointments|All Appointments|My Schedule/ })).toHaveAttribute('href', calendar);
  fireEvent.click(within(nav).getByLabelText('Account menu'));
  expect(within(nav).getByText('Settings')).toHaveAttribute('href', '/settings');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(within(nav).getByLabelText('Account menu')).toHaveFocus();
  expect(within(nav).queryByText('Settings')).toBeNull();
});

test('home search sends the date only for doctors and preserves punctuation', () => {
  mount();
  const form = screen.getByRole('search', { name: 'Health directory' });
  fireEvent.change(within(form).getByLabelText(/Available on/), { target: { value: '2099-08-01' } });
  fireEvent.change(within(form).getByLabelText('Search doctors'), { target: { value: ' A & B ' } });
  fireEvent.submit(form);
  expect(screen.getByText('/doctors?search=A+%26+B&date=2099-08-01')).toBeInTheDocument();
});

test('mobile navigation closes after search and restores body scrolling', () => {
  mount('patient');
  const previous = document.body.style.overflow;
  fireEvent.click(screen.getByLabelText('Open navigation'));
  expect(document.body.style.overflow).toBe('hidden');
  const form = screen.getByLabelText('Mobile search');
  fireEvent.change(within(form).getByLabelText('Search in'), { target: { value: 'medicines' } });
  fireEvent.change(within(form).getByLabelText('Search medicines'), { target: { value: 'Example' } });
  fireEvent.submit(form);
  expect(screen.getByText('/medicines?search=Example')).toBeInTheDocument();
  expect(document.body.style.overflow).toBe(previous);
  expect(screen.queryByLabelText('Mobile navigation')).toBeNull();
});

test('footer links use client navigation and sitemap filters pages by role', () => {
  mount('doctor');
  const footer = within(screen.getByRole('contentinfo'));
  const toggle = footer.getByRole('button', { name: 'Explore' });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(footer.getByText('Sitemap'));
  const main = within(screen.getByRole('main'));
  fireEvent.change(main.getByLabelText('Filter sitemap'), { target: { value: 'schedule' } });
  expect(main.getByText('My Schedule')).toHaveAttribute('href', '/schedule');
  expect(main.queryByText('My Patients')).toBeNull();
});
