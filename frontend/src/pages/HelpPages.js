import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, BookOpen, Bot, Calendar, ChevronDown, HelpCircle, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { navigation } from '../layouts/navigation';

export function Intro({ icon: Icon, label, title, children }) {
  return <header className="info-hero-banner">
    <span className="info-badge"><Icon size={16} /> {label}</span>
    <h1>{title}</h1><p>{children}</p>
  </header>;
}

const cards = [
  [Calendar, 'teal', 'Plan a visit', 'Compare specialties, clinic names, consultation fees and open times before choosing a doctor.', '/doctors', 'Find a Doctor'],
  [Bot, 'blue', 'Prepare questions', 'Use the AI assistant to organize questions for a visit. Responses may contain errors and do not automatically receive a clinical review.', '/ai-assistant', 'Ask the assistant'],
  [ShieldCheck, 'green', 'Manage your account', 'Update your details, change your password or sign out across devices. You can also reduce motion in the app.', '/settings', 'Open settings'],
];

export function About() {
  const { user, isAuthenticated } = useAuth();
  const { dashboard } = navigation(isAuthenticated ? user.role : undefined);
  return <>
    <Intro icon={Activity} label="About us" title="About HealthSphere">
      HealthSphere helps patients organize appointments and lab reports. Doctors can publish availability, manage visits and review reports.
    </Intro>
    <div className="info-grid-3">
      {cards.map(([Icon, color, title, description, href, action]) => (
        <article className="info-card" key={href}>
          <div className={'info-icon-box ' + color}><Icon size={26} /></div>
          <h2>{title}</h2><p>{description}</p>
          <Link to={href}>{action} <ArrowRight size={16} /></Link>
        </article>
      ))}
    </div>
    <section className="help-callout">
      <div><h2>How doctor profiles work</h2>
        <p>Doctors submit a license number and specialty when they register. An administrator must approve the profile before it appears in the directory. Available times depend on the doctor’s published schedule.</p>
        <Link to="/how-it-works?guide=doctors">Explore the doctor guide →</Link>
      </div>
      <Link className="info-cta-btn" to={dashboard?.href || '/signup'}>{dashboard ? 'My dashboard' : 'Create an account'}</Link>
    </section>
  </>;
}

const guides = {
  visits: ['Appointments', [
    ['Find a doctor', 'Choose a specialty, maximum fee or visit date. Open a profile to check available times in India Standard Time (IST).', 'Find doctors', '/doctors'],
    ['Confirm your visit', 'Sign in as a patient. Select an open time, add an optional reason and review the fee. Choose Confirm & Book to reserve the slot.', 'Book appointment', '/appointments'],
    ['Manage the booking', 'Open Upcoming to add a confirmed visit to your calendar, change the time or cancel at least 24 hours before it starts.', 'My appointments', '/my-appointments'],
    ['Follow up', 'Open Completed and choose View Details for any notes or prescription your doctor added. Use Book again for a follow-up.', 'View visits', '/my-appointments'],
  ]],
  reports: ['Lab reports', [
    ['Choose a file', 'Sign in as a patient and select a PDF, JPG or PNG up to 10 MB. Check the report date and title before uploading.', 'Upload a report', '/upload'],
    ['Review the analysis', 'Open a report from your list. Compare any extracted values with the original file. Some files may have no readable measurements.', 'Open reports', '/upload'],
    ['Prepare for a review', 'Keep the original report available and bring any questions about the results to your clinician.', 'Find a doctor', '/doctors'],
  ]],
  tools: ['Health tools', [
    ['Look up a condition', 'Search the disease encyclopedia by condition, symptom or specialty. Follow related links for more information.', 'Explore diseases', '/diseases'],
    ['Organize symptoms', 'Describe your symptoms in the checker. Its suggestions are informational and can be wrong.', 'Check symptoms', '/symptoms'],
    ['Prepare questions', 'Ask the assistant to explain unfamiliar words before your appointment. Leave out personal identifiers.', 'Open AI assistant', '/ai-assistant'],
    ['Look up a medicine', 'Search by name, generic name or listed use. You can filter by medicine type and prescription requirements.', 'Explore medicines', '/medicines'],
  ]],
  doctors: ['For doctors', [
    ['Complete your profile', 'Choose Doctor at registration. Enter your medical license and specialty, then add your clinic, fee and experience in Profile.', 'My profile', '/profile'],
    ['Publish your schedule', 'After signing in as a doctor, set working days and time slots. Block dates when you will be away. Booking requires administrator approval.', 'My schedule', '/schedule'],
    ['Manage visits and reports', 'Check today’s appointments, record visit notes and review the pending reports queue.', 'Doctor dashboard', '/doc-dashboard'],
  ]],
};
const adminGuide = ['Administration', [
  ['Review accounts', 'Check registered accounts and review pending doctor applications.', 'Doctor approvals', '/admin/doctors'],
  ['Review visits', 'Find appointments and check their current status.', 'Appointments', '/admin/appointments'],
  ['Answer support requests', 'Review open requests. Your reply is visible to the person who submitted the request.', 'Support inbox', '/contact'],
]];

export function HowItWorks() {
  const { user, isAuthenticated } = useAuth();
  const [params, setParams] = useSearchParams();
  const role = isAuthenticated && user.role;
  const choices = role === 'admin' ? { admin: adminGuide, ...guides } : guides;
  const selected = Object.keys(choices).includes(params.get('guide')) ? params.get('guide')
    : role === 'doctor' ? 'doctors' : role === 'admin' ? 'admin' : 'visits';
  const [label, steps] = choices[selected];
  return <>
    <Intro icon={BookOpen} label="Step-by-step guides" title="How HealthSphere works">
      Choose a task to see what you need and where to start.
    </Intro>
    <div className="help-options" role="group" aria-label="Guides">
      {Object.entries(choices).map(([key, [name]]) => (
        <button key={key} aria-pressed={selected === key} onClick={() => setParams({ guide: key })}>{name}</button>
      ))}
    </div>
    <ol className="steps-timeline" aria-label={label}>
      {steps.map(([title, description, action, href], index) => {
        const doctorOnly = selected === 'doctors' && role !== 'doctor';
        const patientOnly = ['/my-appointments', '/appointments', '/upload'].includes(href) && role && role !== 'patient';
        return <li key={title} className="guide-item">
          <span className="guide-badge" aria-hidden="true">{index + 1}</span>
          <div className="guide-content">
            <h2>{title}</h2><p>{description}</p>
            {patientOnly ? <small>Patient account required</small> : doctorOnly ?
              role ? <small>Doctor account required</small> : <Link className="guide-link" state={{ role: 'doctor' }}
                to={index === 0 ? '/signup' : '/login'}>{index === 0 ? 'Register as a doctor' : 'Doctor login'} →</Link>
              : <Link className="guide-link" to={href}>{action} →</Link>}
          </div>
        </li>;
      })}
    </ol>
  </>;
}

const questions = [
  ['Appointments', 'How do I change or cancel a visit?', 'In My Appointments, open Upcoming. Choose Reschedule to select another open time. Cancellation closes 24 hours before the scheduled start.', '/how-it-works?guide=visits', 'Appointment guide'],
  ['Appointments', 'Which time zone do bookings use?', 'The app shows appointment times in India Standard Time (IST). A calendar app may convert a downloaded event to its own time zone.', '/doctors', 'Check availability'],
  ['Appointments', 'Where can I see the consultation fee?', 'Doctors set their consultation fees. Compare fees in Find Doctors and check the amount on the booking review screen before confirming.', '/doctors', 'Compare doctors'],
  ['Appointments', 'How are doctors verified?', 'Doctors submit a medical license number. Administrator approval is required before the doctor can accept bookings.', '/about', 'About HealthSphere'],
  ['Reports', 'Who can access my lab reports?', 'You and platform administrators can access your reports. A doctor with a confirmed or completed appointment with you can also access them. Access can continue after a completed visit.', '/how-it-works?guide=reports', 'Report guide'],
  ['Reports', 'Why did my upload fail?', 'Check that the file is a non-empty PDF, JPG or PNG and no larger than 10 MB. If the problem continues, tell support the file type and error message without attaching the report.', '/contact?topic=Reports', 'Get upload help'],
  ['Account', 'What if I forgot my password?', 'Request a reset link with the email you registered. Check spam and use the most recent link within 30 minutes. Never share a reset link with support.', '/forgot-password', 'Reset password'],
  ['Account', 'How do I change reminders or sign out everywhere?', 'In Settings, adjust dashboard reminders for visits today or select Sign out on all devices. Reminders appear in the app only.', '/settings', 'Open settings'],
  ['Account', 'Can I delete my account in Settings?', 'Self-service account deletion is unavailable. Contact support to ask about account or data removal. Do not include passwords or health records.', '/contact?topic=Account', 'Contact support'],
  ['AI tools', 'Can the AI assistant diagnose me?', 'The assistant can explain terms and help prepare questions. It cannot confirm a diagnosis or prescribe treatment. A clinician does not automatically review every answer.', '/ai-policy', 'AI disclaimer'],
  ['AI tools', 'Can I use support for emergencies?', 'HealthSphere does not provide emergency response. For an emergency, contact local emergency services immediately.', '/medical-policy', 'Medical disclaimer'],
];
const categories = ['All', ...new Set(questions.map(([category]) => category))];

export function FAQs() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const topic = categories.includes(params.get('topic')) ? params.get('topic') : 'All';
  const [open, setOpen] = useState([]);
  const results = questions.filter(([category, title, answer]) =>
    (topic === 'All' || category === topic) && (title + ' ' + answer).toLowerCase().includes(search.trim().toLowerCase()));
  const expanded = results.every(([, title]) => open.includes(title));
  function choose(category) {
    setParams(category === 'All' ? {} : { topic: category }, { replace: true });
    setOpen([]);
  }
  return <>
    <Intro icon={HelpCircle} label="Help center" title="Frequently asked questions">
      Search for a question or choose a topic.
    </Intro>
    <div className="faq-list">
      <label className="help-search"><Search size={19} /><input type="search" aria-label="Search FAQs"
        placeholder="Try “cancel” or “password”" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <div className="help-options" role="group" aria-label="FAQ topics">
        {categories.map(category => <button key={category} aria-pressed={topic === category} onClick={() => choose(category)}>{category}</button>)}
      </div>
      <div className="help-tools"><span role="status">{results.length} {results.length === 1 ? 'answer' : 'answers'}</span>
        {!!results.length && <button onClick={() => setOpen(expanded ? [] : results.map(([, title]) => title))}>{expanded ? 'Collapse all' : 'Expand all'}</button>}
        {(search || topic !== 'All') && <button onClick={() => { setSearch(''); choose('All'); }}>Clear filters</button>}
      </div>
      {!results.length && <p>No matching questions. Try another topic or clear the filters.</p>}
      {results.map(([, title, answer, href, action]) => {
        const shown = open.includes(title);
        return <article className="faq-card" key={title}>
          <h2><button className="faq-question" aria-expanded={shown}
            onClick={() => setOpen(shown ? open.filter(q => q !== title) : [...open, title])}>{title}<ChevronDown size={18} /></button></h2>
          {shown && <div className="faq-answer"><p>{answer}</p><Link to={href}>{action} →</Link></div>}
        </article>;
      })}
      <Link to="/contact" className="guide-link">Still need help? Contact support →</Link>
    </div>
  </>;
}
