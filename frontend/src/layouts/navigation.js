import {
  Activity, BookOpen, Bot, Calendar, CalendarPlus, FileText, Heart, LayoutDashboard,
  Pill, Settings, Stethoscope, Upload, User, Users, ShieldCheck, Clock,
} from 'lucide-react';

const item = (href, name, icon, description) => ({ href, name, icon, description });

export const doctors = item('/doctors', 'Find Doctors', Stethoscope, 'Compare fees and check available times.');
export const diseases = item('/diseases', 'Disease Encyclopedia', BookOpen, 'Search conditions by name or symptom.');
export const medicines = item('/medicines', 'Medicine Information', Pill, 'Look up generic names, uses and side effects.');
export const symptoms = item('/symptoms', 'Symptom Checker', Activity, 'Describe symptoms and review possible next steps.');
export const assistant = item('/ai-assistant', 'AI Assistant', Bot, 'Ask a health question or prepare for a visit.');
export const booking = item('/appointments', 'Book Appointment', CalendarPlus, 'Choose a doctor and a time that works for you.');
const visits = item('/my-appointments', 'My Appointments', Calendar, 'Check, reschedule or cancel a visit.');
const reports = item('/upload', 'Lab Reports', Upload, 'Upload reports and view previous results.');
const settings = item('/settings', 'Settings', Settings, 'Manage preferences, passwords and sessions.');
const account = [item('/profile', 'Profile', User, 'Update your account details.'), settings];
const dashboard = item('/dashboard', 'Dashboard', LayoutDashboard, 'See your appointments and recent reports.');
const practice = item('/doc-dashboard', 'Doctor Dashboard', LayoutDashboard, 'Review visits and pending reports.');
const schedule = item('/schedule', 'My Schedule', Calendar, 'Set availability and manage your appointments.');
const patients = item('/patients', 'My Patients', Users, 'Find patients and review their records.');
const admin = [
  item('/admin/dashboard', 'Admin Dashboard', LayoutDashboard, 'View the platform overview.'),
  item('/admin/users', 'Manage Users', Users, 'Review accounts and manage access.'),
  item('/admin/doctors', 'Verify Doctors', ShieldCheck, 'Review doctors and verification requests.'),
  item('/admin/appointments', 'All Appointments', Clock, 'Review appointment activity.'),
  item('/admin/content', 'Content Catalog', FileText, 'Manage disease and medicine entries.'),
];

export const explore = [doctors, diseases, medicines, symptoms, assistant];
export function navigation(role) {
  const common = { explore, account: role ? account : [], calendar: visits };
  switch (role) {
    case 'admin':
      return { ...common, dashboard: admin[0], calendar: admin[3], workspace: admin,
        primary: admin[0], secondary: admin[2], features: [...admin, settings] };
    case 'doctor':
      return { ...common, dashboard: practice, calendar: schedule, workspace: [practice, schedule, patients],
        primary: practice, secondary: schedule, features: [patients, schedule, practice, assistant, diseases, medicines] };
    case 'patient':
      return { ...common, dashboard, workspace: [dashboard, visits, booking, reports],
        primary: dashboard, secondary: booking, features: [visits, reports, symptoms, assistant, diseases, medicines] };
    default:
      return { ...common, workspace: [booking, item('/doctor-login', 'Doctor Login', Heart)],
        primary: symptoms, secondary: booking, features: [symptoms, doctors, booking, assistant, diseases, medicines] };
  }
}

export const support = [
  item('/about', 'About HealthSphere'), item('/how-it-works', 'How It Works'),
  item('/faqs', 'FAQs'), item('/contact', 'Contact Support'),
];
export const policies = [
  item('/privacy', 'Privacy Policy'), item('/terms', 'Terms & Conditions'),
  item('/ai-policy', 'AI Disclaimer'), item('/medical-policy', 'Medical Disclaimer'),
];

export function sectionsFor(role) {
  const { workspace, account } = navigation(role);
  return [
    { title: 'Explore', links: [...explore, item('/blog', 'Health Blog')] },
    { title: role ? 'My account' : 'Get started', links: [...workspace, ...account,
      ...(!role ? [item('/login', 'Login'), item('/signup', 'Sign Up'), item('/forgot-password', 'Forgot Password')] : [])] },
    { title: 'Help & support', links: support },
    { title: 'Policies', links: policies },
  ];
}

export const supportEmail = process.env.REACT_APP_SUPPORT_EMAIL || 'support@healthsphere.com';
