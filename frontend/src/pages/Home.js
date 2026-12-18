import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Bot, ChevronDown, HelpCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import DirectorySearch from '../layouts/DirectorySearch';
import { navigation } from '../layouts/navigation';
import './Home.css';

const questions = [
  ['How do I find a doctor with an open slot?', 'Select Doctors above, choose a visit date and search. Open a profile to see free times in IST.', '/doctors', 'Find Doctors'],
  ['Where can I change a booking?', 'Sign in and open My Appointments to reschedule an upcoming visit or check whether cancellation is still available.', '/my-appointments', 'My Appointments'],
  ['How can I review a lab report?', 'Open Lab Reports to upload a file or select a previous report for analysis.', '/upload', 'Lab Reports'],
];

export default function Home() {
  const { isAuthenticated, user } = useAuth();
  const role = isAuthenticated ? user?.role : undefined;
  const { primary, secondary, features, dashboard } = navigation(role);
  const staff = role === 'admin' || role === 'doctor';
  return <main className="home-container">
    <header className="hero-section">
      <div className="hero-content">
        <div className="hero-text">
          <div className="hero-badge"><Activity size={16} /> {role ? 'Welcome, ' + user.fullName : 'HealthSphere'}</div>
          <h1>{role === 'admin' ? 'Manage HealthSphere' : role === 'doctor' ? 'Your practice at a glance' : 'Your Complete Digital Healthcare Ecosystem'}</h1>
          <p className="hero-subtext">{role === 'admin' ? 'Review doctor applications, manage access and update the health catalog.'
            : role === 'doctor' ? 'Plan your schedule, see upcoming visits and review patient reports.'
            : 'Find a doctor, book a visit and keep your lab reports in one place.'}</p>
          <div className="hero-buttons">
            {[primary, secondary].map(({ name, href, icon: Icon }) => (
              <Link key={href} to={href}><Icon size={19} />{href === '/symptoms' ? 'Check Symptoms' : name}</Link>
            ))}
          </div>
        </div>
        <DirectorySearch expanded label="Health directory" />
      </div>
    </header>
    <section className="section-padding quick-access" id="features" tabIndex={-1}>
      <div className="section-header">
        <h2>What would you like to do?</h2>
        <p>{staff ? 'Your workspace shortcuts' : 'Quick access to health services'}</p>
      </div>
      <div className="cards-grid">
        {features.map(({ href, name, description, icon: Icon }, index) => (
          <Link className="feature-card" key={href} to={href}>
            <div className={'icon-box ' + ['teal','blue','purple','green','orange','red'][index]}><Icon size={24} /></div>
            <h3>{name} <ArrowRight size={17} /></h3>
            <p>{description}</p>
          </Link>
        ))}
      </div>
    </section>
    {!staff && <section className="home-help">
      <div>
        <HelpCircle size={27} /><h2>Getting started</h2>
        <Link to="/faqs">View all FAQs →</Link>
      </div>
      <div>{questions.map(([title, answer, href, label]) => (
        <details key={href}>
          <summary>{title}<ChevronDown size={18} /></summary>
          <p>{answer}</p><Link to={href}>{label} →</Link>
        </details>
      ))}</div>
    </section>}
    <section className="home-ai">
      <Bot size={42} />
      <div><h2>Using AI on HealthSphere</h2>
        <p>Use the assistant to prepare questions for a clinician. AI responses can contain errors and cannot provide emergency care.</p>
        <Link to="/ai-policy">Read the AI disclaimer →</Link>
      </div>
    </section>
    <section className="cta-section">
      <h2>{role ? 'Return to your workspace' : 'Get started with HealthSphere'}</h2>
      <div className="cta-buttons">
        <Link to={dashboard?.href || '/signup'}>{dashboard ? 'Go to Dashboard' : 'Create Free Account'}</Link>
        <a href="#features">Explore Features</a>
      </div>
    </section>
  </main>;
}
