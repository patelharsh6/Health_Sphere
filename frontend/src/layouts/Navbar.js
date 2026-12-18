import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ChevronDown, Activity, Bot, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../services/api';
import DirectorySearch from './DirectorySearch';
import { navigation, assistant } from './navigation';
import './Navbar.css';

function Links({ links, close }) {
  return links.map(({ name, icon: Icon, href }) => (
    <NavLink key={href} className="hs-menu-link" to={href} onClick={close}>
      <Icon size={17} /> {name}
    </NavLink>
  ));
}

export default function Navbar() {
  const { user, isAuthenticated, logout, loading } = useAuth();
  const role = isAuthenticated ? user?.role : undefined;
  const { workspace, explore, account, calendar, dashboard } = navigation(role);
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState('');
  const [failedPhoto, setFailedPhoto] = useState('');
  const nav = useRef(null);
  const mobile = useRef(null);
  const close = () => setOpen('');
  const toggle = name => setOpen(current => current === name ? '' : name);

  useEffect(() => setOpen(''), [location.key, role]);
  useEffect(() => {
    if (!open) return;
    const dismiss = event => {
      if (!nav.current?.contains(event.target) && !mobile.current?.contains(event.target)) setOpen('');
    };
    function escape(event) {
      if (event.key !== 'Escape') return;
      setOpen('');
      nav.current?.querySelector('[aria-controls="hs-' + open + '"]')?.focus();
    }
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', dismiss);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', dismiss);
    };
  }, [open]);

  useEffect(() => {
    if (open !== 'mobile') return;
    const panel = mobile.current;
    panel.showModal?.();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const resize = () => { if (window.innerWidth >= 1025) setOpen(''); };
    window.addEventListener('resize', resize);
    return () => {
      panel.close?.();
      document.body.style.overflow = overflow;
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  const signOut = () => { close(); logout(); navigate('/login', { replace: true }); };
  const initials = user?.fullName?.trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';
  const blur = event => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  };
  const loginLinks = <><Link to="/login" onClick={close}>Login</Link>
    <Link className="hs-join" to="/signup" onClick={close}>Sign Up</Link></>;
  const logoutButton = <button className="hs-menu-link hs-logout" onClick={signOut}><LogOut size={17} /> Logout</button>;

  return <>
    <nav ref={nav} className="hs-nav" aria-label="Main">
      <div className="hs-bar">
        <Link to="/" className="hs-brand" onClick={close}><Activity size={34} />HealthSphere</Link>
        <DirectorySearch label="Navigation search" onNavigate={close} />
        <div className="hs-desktop">
          <div className="hs-dropdown" onBlur={blur}>
            <button aria-expanded={open === 'explore'} aria-controls="hs-explore" onClick={() => toggle('explore')}>
              Explore <ChevronDown size={15} />
            </button>
            {open === 'explore' && <div className="hs-panel" id="hs-explore">
              <Links links={[...explore.filter(link => link !== assistant), ...(!role ? workspace : [])]} close={close} />
            </div>}
          </div>
          <NavLink to={assistant.href} className="hs-ai"><Bot size={17} /> AI Assistant</NavLink>
          {!loading && (role ? <>
            <NavLink className="hs-dashboard" to={dashboard.href}>Dashboard</NavLink>
            <NavLink to={calendar.href} aria-label={calendar.name} title={calendar.name}><calendar.icon size={20} /></NavLink>
            <div className="hs-dropdown" onBlur={blur}>
              <button className="hs-avatar" aria-label="Account menu" aria-controls="hs-account"
                aria-expanded={open === 'account'} onClick={() => toggle('account')}>
                {user.avatar && user.avatar !== failedPhoto
                  ? <img src={assetUrl(user.avatar)} alt="" onError={() => setFailedPhoto(user.avatar)} /> : initials}
              </button>
              {open === 'account' && <div id="hs-account" className="hs-panel">
                <strong>{user.fullName}</strong>
                <Links links={[...workspace, ...account]} close={close} />
                {logoutButton}
              </div>}
            </div>
          </> : loginLinks)}
        </div>
        <button className="hs-toggle" aria-label="Open navigation" aria-expanded={open === 'mobile'}
          aria-controls="hs-mobile" onClick={() => toggle('mobile')}><Menu /></button>
      </div>
    </nav>
    {open === 'mobile' && <dialog className="hs-mobile" id="hs-mobile" ref={mobile} aria-label="Mobile navigation" onCancel={close}>
      <header><strong>HealthSphere</strong><button onClick={close} aria-label="Close navigation"><X /></button></header>
      <DirectorySearch label="Mobile search" onNavigate={close} />
      <h2>{role ? user.fullName : 'Get started'}</h2>
      <Links links={[...workspace, ...account]} close={close} />
      <h2>Explore</h2>
      <Links links={explore} close={close} />
      <div className="hs-mobile-actions">{role ? logoutButton : loginLinks}</div>
    </dialog>}
  </>;
}
