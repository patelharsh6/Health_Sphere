import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { clinicToday } from '../pages/useAppointmentSlots';

const scopes = {
  doctors: ['Doctors', 'Doctor, specialty or clinic'],
  diseases: ['Diseases', 'Condition, symptom or specialist'],
  medicines: ['Medicines', 'Medicine, generic name or use'],
};

export default function DirectorySearch({ expanded = false, onNavigate, label }) {
  const navigate = useNavigate();
  const [scope, setScope] = useState('doctors');
  const [query, setQuery] = useState('');
  const [date, setDate] = useState('');
  const [name, hint] = scopes[scope];

  function submit(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('search', query.trim());
    if (scope === 'doctors' && date) params.set('date', date);
    navigate('/' + scope + (params.toString() ? '?' + params : ''));
    setQuery('');
    onNavigate?.();
  }

  return <form role="search" aria-label={label} className={expanded ? 'home-finder' : 'nav-finder'} onSubmit={submit}>
    {expanded ? <>
      <h2>Search HealthSphere</h2>
      <div className="finder-tabs">
        {Object.entries(scopes).map(([key, [title]]) => (
          <button type="button" key={key} aria-pressed={scope === key}
            onClick={() => { setScope(key); setQuery(''); }}>{title}</button>
        ))}
      </div>
    </> : <select value={scope} aria-label="Search in" onChange={e => setScope(e.target.value)}>
      {Object.entries(scopes).map(([key, [title]]) => <option value={key} key={key}>{title}</option>)}
    </select>}
    <input type="search" maxLength={100} aria-label={'Search ' + scope} value={query}
      placeholder={expanded ? hint : 'Search…'} onChange={e => setQuery(e.target.value)} />
    {expanded && scope === 'doctors' && <label>Available on (IST) <span>Optional</span>
      <input type="date" min={clinicToday()} value={date} onChange={e => setDate(e.target.value)} />
    </label>}
    <button className="finder-submit" aria-label={'Find ' + scope}>
      {expanded ? <>Find {name.toLowerCase()} <ArrowRight size={18} /></> : <Search size={18} />}
    </button>
  </form>;
}
