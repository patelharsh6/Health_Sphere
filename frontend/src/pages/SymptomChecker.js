import { hasEmergencyTerm } from './emergencyTerms';
import React, { useState, useRef } from 'react';
import { 
  Search, X, AlertTriangle, Activity, 
  Stethoscope, Info, Bot, Clipboard,
  ShieldAlert 
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { aiAPI } from '../services/api';
import './SymptomChecker.css';

const commonSymptomsList = [
  "Fever", "Headache", "Cough", "Fatigue", 
  "Chest Pain", "Nausea", "Sore Throat", "Body Ache", "Shortness of Breath"
];

const SymptomChecker = () => {
  const [symptomInput, setSymptomInput] = useState('');
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [duration, setDuration] = useState('');
  const [severity, setSeverity] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState(null);
  const [apiError, setApiError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const request = useRef(0);
  const key = value => value.trim().replace(/\s+/g, ' ').toLowerCase();
  const hasSymptom = value => selectedSymptoms.some(item => key(item) === key(value));
  const urgent = results?.isEmergency || [...selectedSymptoms, symptomInput].some(hasEmergencyTerm);

  const changeSymptoms = next => {
    request.current++;
    setResults(null);
    setApiError('');
    setIsAnalyzing(false);
    setCopyStatus('');
    setSelectedSymptoms(next);
  };

  const add = text => {
    const next = [...selectedSymptoms];
    for (const part of text.split(',')) {
      const value = part.trim().replace(/\s+/g, ' ');
      if (!value || next.some(item => key(item) === key(value))) continue;
      if (next.length === 20 || value.length > 100) {
        setApiError('Add up to 20 symptoms, each up to 100 characters.');
        return null;
      }
      next.push(value);
    }
    changeSymptoms(next);
    setSymptomInput('');
    return next;
  };

  const handleAnalyze = async () => {
    const items = symptomInput.trim() ? add(symptomInput) : selectedSymptoms;
    if (!items?.length || items.some(hasEmergencyTerm)) return;
    const id = ++request.current;
    setIsAnalyzing(true);
    setResults(null);
    setApiError('');
    try {
      const { data } = await aiAPI.symptomCheck(items);
      if (id === request.current) setResults(data);
    } catch (err) {
      if (id === request.current) setApiError(err.response?.data?.message || 'Could not check symptoms. Please try again.');
    } finally {
      if (id === request.current) setIsAnalyzing(false);
    }
  };

  async function copySummary() {
    const lines = ['Symptoms — ' + selectedSymptoms.join(', ')];
    if (duration) lines.push('Duration — ' + duration);
    if (severity) lines.push('Severity — ' + severity);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Clipboard unavailable');
    }
  }

  return (
    <div className="symptom-page">
      
      {/* 1. PAGE HEADER */}
      <header className="symptom-header">
        <div className="header-badge"><Bot size={16} /> HealthSphere</div>
        <h1>Symptom Checker</h1>
        <p>Compare symptoms with descriptions in the HealthSphere catalog.</p>
        <div className="header-disclaimer">
          <Info size={16} /> 
          <span>This tool provides informational insights and is <strong>not a medical diagnosis</strong>.</span>
        </div>
      </header>

      <div className="symptom-container">
        
        {/* LEFT COLUMN: INPUT FORM */}
        <div className="symptom-form-section">
          
          <div className="form-card">
            <h3>Add symptoms</h3>
            <p>Press Enter or add several symptoms separated by commas.</p>
            <div className="search-box">
              <Search size={18} className="search-icon" />
              <input 
                type="text" 
                placeholder="Type a symptom and press Enter (e.g., Fever)" 
                value={symptomInput}
                aria-label="Symptom"
                maxLength={2000}
                onChange={e => { changeSymptoms(selectedSymptoms); setSymptomInput(e.target.value); }}
                onKeyDown={e => { if (e.key === 'Enter') add(symptomInput); }}
              />
              <button 
                className="add-btn"
                onClick={() => add(symptomInput)}
              >
                Add
              </button>
            </div>

            <div className="suggestions">
              <span className="suggestion-label">Suggestions:</span>
              {commonSymptomsList.map(sym => (
                <button 
                  key={sym} 
                  className="suggestion-chip"
                  onClick={() => add(sym)}
                  disabled={hasSymptom(sym)}
                >
                  {sym}
                </button>
              ))}
            </div>

            <div className="selected-symptoms">
              {selectedSymptoms.length === 0 ? (
                <p className="no-symptoms-text">No symptoms added yet.</p>
              ) : (
                selectedSymptoms.map(sym => (
                  <div key={sym} className="symptom-tag">
                    {sym}
                    <button className="sym-remove" aria-label={'Remove ' + sym}
                      onClick={() => changeSymptoms(selectedSymptoms.filter(item => item !== sym))}><X size={14} /></button>
                  </div>
                ))
              )}
            </div>
          </div>

          {urgent ? (
            <div className="risk-banner risk-red" role="alert">
              <AlertTriangle size={24} />
              <div>
                <h3>Possible emergency</h3>
                <p>If this is happening now, contact local emergency services immediately. Do not wait for a symptom check.</p>
                <a href="tel:112">Call 112 in India</a>
              </div>
            </div>
          ) : (
            <button className="analyze-btn" onClick={handleAnalyze}
              disabled={isAnalyzing || (!selectedSymptoms.length && !symptomInput.trim())}>
              {isAnalyzing ? 'Checking…' : 'Check symptoms'} <Activity size={18} />
            </button>
          )}
          {apiError && <p role="alert" className="sym-error">{apiError}</p>}
          {(selectedSymptoms.length > 0 || symptomInput) && (
            <button className="sym-clear" onClick={() => {
              changeSymptoms([]); setSymptomInput(''); setDuration(''); setSeverity('');
            }}>Clear all</button>
          )}

          {!urgent && selectedSymptoms.length > 0 && (
            <div className="form-card">
              <h3>Notes for your visit</h3>
              <p>These optional details stay on this page and do not affect matching.</p>
              <div className="input-grid">
                <div className="input-group">
                  <label htmlFor="duration">Duration</label>
                  <input id="duration" placeholder="e.g. 2 days" value={duration} maxLength={80}
                    onChange={e => { setDuration(e.target.value); setCopyStatus(''); }} />
                </div>
                <div className="input-group">
                  <label htmlFor="severity">Severity</label>
                  <select id="severity" value={severity} onChange={e => { setSeverity(e.target.value); setCopyStatus(''); }}>
                    <option value="">Select</option><option>Mild</option><option>Moderate</option><option>Severe</option>
                  </select>
                </div>
              </div>
              <button className="sym-clear" onClick={copySummary}><Clipboard size={16} /> Copy visit notes</button>
              <span role="status">{copyStatus}</span>
            </div>
          )}
        </div>

        <div className="symptom-results-section" aria-live="polite">
          {urgent ? <div className="empty-results"><ShieldAlert size={38} /><h3>Routine matches paused</h3></div>
            : !results ? <div className="empty-results">
              <Bot size={48} className="empty-icon" />
              <h3>{isAnalyzing ? 'Checking the catalog…' : 'Symptom matches'}</h3>
              <p>Matches show which descriptions share your symptoms. This tool cannot rule out a condition or assess urgency.</p>
            </div> : <div className="results-card">
              <div className="predictions-list">
                <h3>{results.data.length ? 'Related catalog entries' : 'No catalog matches'}</h3>
                <p>{results.disclaimer}</p>
                {!results.data.length && <p>No match does not mean low risk. Try another term or discuss your symptoms with a clinician.</p>}
                {results.data.map(({ disease, matchedSymptoms }) => (
                  <article className="prediction-item" key={disease.id}>
                    <div>
                      <h4>{disease.name}</h4>
                      <p>Shared symptoms — {matchedSymptoms.join(', ')}</p>
                      <Link to={'/diseases/' + disease.slug} className="learn-more-link">Read about {disease.name}</Link>
                      {disease.specialistType && <Link className="learn-more-link"
                        to={'/appointments?specialization=' + encodeURIComponent(disease.specialistType)}>
                        Find a specialist · {disease.specialistType}
                      </Link>}
                    </div>
                  </article>
                ))}
              </div>
              <div className="recommendations"><Stethoscope size={16} /> <Link to="/doctors">Browse doctors</Link></div>
            </div>}
        </div>
      </div>
    </div>
  );
};

export default SymptomChecker;