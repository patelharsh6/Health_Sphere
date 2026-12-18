import { useState } from 'react';
import { Activity, ArrowUp, ChevronDown, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { sectionsFor, supportEmail } from './navigation';
import './Footer.css';

function FooterColumn({ title, links, index }) {
  const [open, setOpen] = useState(false);
  return <section className={'footer-column' + (open ? ' open' : '')}>
    <h3 className="wide-heading">{title}</h3>
    <button className="column-header" aria-expanded={open} aria-controls={'footer-group-' + index}
      onClick={() => setOpen(!open)}>{title}<ChevronDown size={18} /></button>
    <ul className="link-list" id={'footer-group-' + index}>
      {links.map(link => <li key={link.href}><Link to={link.href}>{link.name}</Link></li>)}
    </ul>
  </section>;
}

export default function Footer() {
  const { user, isAuthenticated } = useAuth();
  const sections = sectionsFor(isAuthenticated ? user.role : undefined);
  return <footer className="footer">
    <div className="footer-container">
      <div className="footer-top">
        <div className="footer-brand">
          <Link className="brand-logo" to="/"><Activity size={24} /> HealthSphere</Link>
          <p className="mission-text">Find care, manage visits and explore health information.</p>
          <a className="support-email" href={'mailto:' + supportEmail}><Mail size={16} />{supportEmail}</a>
        </div>
        <div className="footer-links-wrapper">
          {sections.map((section, index) => <FooterColumn key={section.title} index={index} {...section} />)}
        </div>
      </div>
      <div className="footer-bottom">
        <p className="footer-note">HealthSphere provides general information. Consult a qualified clinician for medical advice, diagnosis or treatment.</p>
        <div className="copyright-row">
          <p>© {new Date().getFullYear()} HealthSphere. All rights reserved.</p>
          <div className="bottom-links">
            <Link to="/sitemap">Sitemap</Link>
            <button onClick={() => {
              window.scrollTo({ top: 0, behavior: 'instant' });
              document.querySelector('.hs-brand')?.focus({ preventScroll: true });
            }}>Back to top <ArrowUp size={15} /></button>
          </div>
        </div>
      </div>
    </div>
  </footer>;
}

export function SiteMap() {
  const { user, isAuthenticated } = useAuth();
  const [query, setQuery] = useState('');
  const groups = sectionsFor(isAuthenticated ? user.role : undefined).map(group => ({
    ...group, links: group.links.filter(link => link.name.toLowerCase().includes(query.trim().toLowerCase())),
  })).filter(group => group.links.length);
  return <main className="hs-sitemap">
    <Link to="/">← Home</Link>
    <h1>Sitemap</h1>
    <input type="search" placeholder="Filter pages by name" aria-label="Filter sitemap"
      value={query} onChange={event => setQuery(event.target.value)} />
    {!groups.length && <p role="status">No matching pages. <button onClick={() => setQuery('')}>Clear filter</button></p>}
    <div>{groups.map(group => <section key={group.title}>
      <h2>{group.title}</h2>
      {group.links.map(link => <Link to={link.href} key={link.href}>{link.name}</Link>)}
    </section>)}</div>
  </main>;
}
