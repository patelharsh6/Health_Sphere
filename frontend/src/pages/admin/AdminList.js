import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import '../Staff.css';

export function useAdminList(fetchPage) {
  const { user, loading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision(n => n + 1);
  const page = Number(params.get('page')) || 1;

  function change(key, value) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (key !== 'search') {
      if (value) next.set(key, value);
      else next.delete(key);
    } else setSearch(value);
    setParams(next, { replace: true });
  }

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated || user?.role !== 'admin') {
      navigate(isAuthenticated ? '/dashboard' : '/login', { replace: true });
      return;
    }
    let current = true;
    setBusy(true);
    const timer = setTimeout(() => {
      fetchPage({ ...Object.fromEntries(params), search: search.trim(), limit: 20 })
        .then(({ data }) => {
          if (!current) return;
          if (page > data.pages) {
            const next = new URLSearchParams(params);
            next.set('page', data.pages);
            setParams(next, { replace: true });
          }
          setResult(data);
        }).catch(() => {
          if (current) setResult(null);
        }).finally(() => {
          if (current) setBusy(false);
        });
    }, search ? 300 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [loading, isAuthenticated, user?.role, params, page, search, revision, navigate, fetchPage, setParams]);

  return { busy, result, params, change, search, reload };
}

export function AdminFilters({ list, users }) {
  const { change, params, search, reload, result, busy } = list;
  const statuses = users ? ['active', 'suspended'] : ['pending', 'confirmed', 'completed', 'cancelled'];
  return <>
    <div className="staff-controls">
      <input type="search" aria-label="Search" maxLength={100} value={search}
        placeholder={users ? 'Name, email or phone' : 'Patient or doctor name'}
        onChange={e => change('search', e.target.value)} />
      {users ? <select aria-label="Role" value={params.get('role') || ''} onChange={e => change('role', e.target.value)}>
        <option value="">All roles</option>
        <option value="patient">Patient</option><option value="doctor">Doctor</option><option value="admin">Admin</option>
      </select> : <input type="date" aria-label="Visit date" value={params.get('date') || ''}
        onChange={e => change('date', e.target.value)} />}
      <select aria-label="Status" value={params.get('status') || ''} onChange={e => change('status', e.target.value)}>
        <option value="">All statuses</option>
        {statuses.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
      </select>
      <button onClick={reload}>Refresh</button>
    </div>
    {busy ? <p role="status">Loading…</p> : !result ?
      <p role="alert">Could not load records. <button onClick={reload}>Retry</button></p> :
      <nav className="staff-controls" aria-label="Results">
        <span>{result.count} results</span>
        {result.pages > 1 && <>
          <button disabled={result.page <= 1} onClick={() => change('page', result.page - 1)}>Previous</button>
          Page {result.page} of {result.pages}
          <button disabled={result.page >= result.pages} onClick={() => change('page', result.page + 1)}>Next</button>
        </>}
      </nav>}
  </>;
}
