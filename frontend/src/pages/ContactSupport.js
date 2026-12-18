import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, Mail, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supportAPI } from '../services/api';
import { supportEmail } from '../layouts/navigation';
import { Intro } from './HelpPages';

const topics = ['Account', 'Appointments', 'Reports', 'Technical', 'Feedback'];

function RequestForm({ signedIn, saved }) {
  const [params] = useSearchParams();
  const [topic, setTopic] = useState(topics.includes(params.get('topic')) ? params.get('topic') : topics[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const title = '[' + topic + '] ' + subject.trim();

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (!subject.trim() || !message.trim()) {
      setError('Enter a subject and a message.');
      return;
    }
    if (!signedIn) {
      setDraft('mailto:' + supportEmail + '?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(message.trim()));
      return;
    }
    setBusy(true);
    try {
      const { data } = await supportAPI.create({ topic, subject: subject.trim(), message: message.trim() });
      if (!data.success || !data.data?._id) throw new Error();
      setSubject('');
      setMessage('');
      saved(data.data._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not confirm submission. Check your requests before trying again.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="contact-form-panel" onSubmit={submit} onChange={() => { setError(''); setDraft(''); }}>
    <h2>{signedIn ? 'New support request' : 'Prepare a support email'}</h2>
    <p>{signedIn ? 'Administrators can read your request. Check this page for their reply.'
      : 'Review the draft and send it from your email app. Sign in for in-app tracking.'}</p>
    <label>Topic<select disabled={busy} value={topic} onChange={e => setTopic(e.target.value)}>
      {topics.map(name => <option key={name}>{name}</option>)}
    </select></label>
    <label>Subject<input required maxLength={100} disabled={busy} value={subject}
      placeholder="Briefly describe the issue" onChange={e => setSubject(e.target.value)} /></label>
    <label>Message<textarea required rows={5} maxLength={1500} disabled={busy} value={message}
      placeholder="Which page were you using? What happened?" onChange={e => setMessage(e.target.value)} /></label>
    <small>{message.length}/1500 · Leave out passwords, reset links and medical details.</small>
    {error && <p role="alert">{error}</p>}
    <button className="info-cta-btn" disabled={busy}><Send size={16} />
      {busy ? 'Submitting…' : signedIn ? 'Submit request' : 'Preview email'}
    </button>
    {draft && <section className="email-preview">
      <h3>{title}</h3><p>{message.trim()}</p>
      <p>Nothing has been sent yet. If your mail app does not open, copy the text and email {supportEmail}.</p>
      <a className="guide-link" href={draft}>Open email draft →</a>
    </section>}
  </form>;
}

function Request({ ticket, admin, answered }) {
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function respond(event) {
    event.preventDefault();
    if (!reply.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await supportAPI.resolve(ticket._id, reply.trim());
      if (!data.success) throw new Error();
      answered(ticket._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your reply. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  return <details className="ticket">
    <summary>
      <span className={'ticket-status ' + ticket.status}>{ticket.status}</span>
      {ticket.subject}
      <small>#{ticket._id.slice(-8)} · {ticket.topic} · {new Date(ticket.createdAt).toLocaleDateString()}</small>
    </summary>
    {admin && <strong>{ticket.owner?.fullName || 'Former user'} · {ticket.owner?.role}</strong>}
    <p>{ticket.message}</p>
    {ticket.reply && <div className="ticket-answer"><strong>Support reply</strong><p>{ticket.reply}</p></div>}
    {admin && ticket.status === 'open' && <form onSubmit={respond}>
      <label>Reply to requester<textarea rows={3} maxLength={1500} required value={reply} disabled={busy}
        onChange={e => setReply(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="info-cta-btn" disabled={busy || !reply.trim()}>{busy ? 'Saving…' : 'Reply and resolve'}</button>
    </form>}
  </details>;
}

function SupportDesk({ admin, signedIn }) {
  const [filter, setFilter] = useState(admin ? 'open' : '');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState(null);
  const reload = () => setRevision(n => n + 1);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    setResult(null);
    supportAPI.list({ status: filter || undefined, page, limit: 5 }).then(({ data }) => {
      if (!active) return;
      if (!Array.isArray(data.data)) throw new Error();
      if (page > data.pages) setPage(data.pages);
      else setResult(data);
    }).catch(() => { if (active) setResult(false); });
    return () => { active = false; };
  }, [signedIn, filter, page, revision]);

  const saved = id => {
    setNotice('Request #' + id.slice(-8) + (admin ? ' resolved. Your reply is available to the requester.' : ' submitted. Check My requests for replies.'));
    if (!admin) { setFilter(''); setPage(1); }
    reload();
  };

  return <>
    {!admin && <RequestForm signedIn={signedIn} saved={saved} />}
    {notice && <p className="ticket-notice" role="status">{notice}</p>}
    {signedIn && <section className="contact-form-panel">
      <h2>{admin ? 'Support inbox' : 'My requests'}</h2>
      <div className="help-tools">
        <select aria-label="Request status" value={filter} onChange={e => { setPage(1); setFilter(e.target.value); }}>
          <option value="">All requests</option><option value="open">Open</option><option value="resolved">Resolved</option>
        </select>
        <button onClick={reload}>Refresh</button>
      </div>
      {result === null ? <p role="status">Loading requests…</p> : result === false ?
        <p role="alert">Unable to load requests. Select Refresh to try again.</p>
        : result.data.length ? result.data.map(ticket => <Request ticket={ticket} key={ticket._id} admin={admin} answered={saved} />)
        : <p>No requests in this view.</p>}
      {result?.pages > 1 && <div className="help-tools">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        Page {page} of {result.pages}
        <button disabled={page >= result.pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </section>}
  </>;
}

export default function ContactSupport() {
  const { user, isAuthenticated, loading } = useAuth();
  const [copy, setCopy] = useState('');
  const admin = user?.role === 'admin';
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(supportEmail);
      setCopy('Address copied.');
    } catch {
      setCopy('Select the address above to copy it manually.');
    }
  }
  return <>
    <Intro icon={Mail} label="Support" title={admin ? 'Manage support requests' : 'Contact HealthSphere'}>
      For account, booking and technical questions. For emergencies, contact local emergency services.
    </Intro>
    <div className="contact-grid">
      <aside className="contact-info-panel">
        <h2>Quick help</h2>
        <Link to="/faqs">Browse all FAQs →</Link>
        <Link to="/how-it-works">Step-by-step guides →</Link>
        {!isAuthenticated && <Link to="/forgot-password">Reset your password →</Link>}
        {!isAuthenticated && <Link to="/login" state={{ contact: true }}>Sign in to track requests →</Link>}
        <h3>Email support</h3>
        <a href={'mailto:' + supportEmail}>{supportEmail}</a>
        <button className="copy-address" onClick={copyAddress}><Copy size={15} /> Copy address</button>
        {copy && <p role="status">{copy}</p>}
      </aside>
      <div>{loading ? <p>Loading account…</p> : <SupportDesk key={user?.id || user?._id || 'guest'} signedIn={isAuthenticated} admin={admin} />}</div>
    </div>
  </>;
}
