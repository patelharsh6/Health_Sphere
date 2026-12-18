import { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import './Directory.css';

export function useDirectory(load, metadata) {
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [options, setOptions] = useState(null);
  const [retry, setRetry] = useState(0);
  const top = useRef(null);
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const get = (key, fallback = '') => params.get(key) || fallback;
  const reload = () => setRetry(n => n + 1);
  const reset = () => setParams({}, { replace: true });

  function change(key, value) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (!value || (key !== 'search' && (value === 'All' || value === 'all' || value === 1))) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
    if (key === 'page') top.current?.scrollIntoView?.({ block: 'start' });
  }

  useEffect(() => {
    if (!metadata) return;
    let current = true;
    metadata().then(({ data }) => {
      if (current) setOptions({ categories: [...data.data].sort(), types: data.types || [] });
    }).catch(() => { if (current) setOptions(false); });
    return () => { current = false; };
  }, [metadata, retry]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    const query = Object.fromEntries(params);
    const search = query.search?.trim();
    const timer = setTimeout(async () => {
      try {
        const { data } = await load({ ...query, search: search || undefined, page, limit: 12 });
        if (!current) return;
        if (!data.success || !Array.isArray(data.data)) throw new Error();
        if (page > data.pages && data.pages > 0) {
          const next = new URLSearchParams(params);
          next.set('page', data.pages);
          setParams(next, { replace: true });
          return;
        }
        setResult(data);
      } catch (err) {
        if (current) {
          setResult(null);
          setError(err.response?.data?.message || 'Could not load results. Check your connection and retry.');
        }
      } finally {
        if (current) setLoading(false);
      }
    }, search ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [params, setParams, page, load, retry]);

  return {
    get, change, reload, reset, top, page, error, loading, options,
    items: result?.data || [], count: result?.count || 0, pages: result?.pages || 1,
    search: params.toString(),
  };
}

export function DirectoryTools({ list, children, doctors = false }) {
  return <div className="directory-tools" ref={list.top}>
    {children}
    <select aria-label="Sort results" value={list.get('sort')} onChange={e => list.change('sort', e.target.value)}>
      {doctors ? <>
        <option value="">Highest rating</option>
        <option value="fee">Lowest fee</option>
        <option value="experience">Most experience</option>
      </> : <>
        <option value="">Name A–Z</option>
        <option value="desc">Name Z–A</option>
      </>}
    </select>
    {list.search && <button onClick={list.reset}>Clear filters</button>}
    {list.options === false && <span role="alert">Some filters are unavailable. <button onClick={list.reload}>Retry</button></span>}
  </div>;
}

export function DirectoryPages({ list }) {
  if (list.loading || list.error || list.pages <= 1) return null;
  return <nav className="directory-pages" aria-label="Result pages">
    <button disabled={list.page === 1} onClick={() => list.change('page', list.page - 1)}>Previous</button>
    <span>Page {list.page} of {list.pages}</span>
    <button disabled={list.page >= list.pages} onClick={() => list.change('page', list.page + 1)}>Next</button>
  </nav>;
}

export function useCatalogItem(load, slug) {
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({});
  useEffect(() => {
    let current = true;
    setState({});
    load(encodeURIComponent(slug)).then(({ data }) => {
      if (current) setState({ slug, item: data.data });
    }).catch(err => {
      if (current) setState({ slug, error: err.response?.status === 404 ? 'missing' : 'offline' });
    });
    return () => { current = false; };
  }, [load, slug, retry]);
  return { ...state, loading: state.slug !== slug, reload: () => setRetry(n => n + 1) };
}
