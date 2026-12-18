import React, { useState, useEffect } from 'react';
import { useCatalogItem } from './Directory';
import { useParams, useLocation, Link } from 'react-router-dom';
import { 
  Activity, ShieldCheck, AlertTriangle, 
  Pill, Info, ChevronDown, ChevronUp, Thermometer, 
  HeartPulse, AlertCircle, Loader
} from 'lucide-react';
import { aiAPI } from '../services/api';
import './DiseaseDetail.css';


// Collapsible Section Component
const CollapsibleSection = ({ title, icon, children, defaultOpen = true, type = "default" }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    if (window.innerWidth <= 768) {
      setIsOpen(false);
    }
  }, []);

  return (
    <div className={`disease-section card-${type}`}>
      <div className="section-header" onClick={() => setIsOpen(!isOpen)}>
        <div className="section-title">
          {icon}
          <h2>{title}</h2>
        </div>
        <button type="button" className="toggle-btn" aria-label={title} aria-expanded={isOpen}>
          {isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
      </div>
      {isOpen && <div className="section-content">{children}</div>}
    </div>
  );
};

const DiseaseDetail = () => {
  const { slug } = useParams();
  const directory = useLocation().state?.directory;
  const backTo = "/diseases" + (directory ? "?" + directory : "");
  const { item: disease, loading, error, reload } = useCatalogItem(aiAPI.getDiseaseBySlug, slug);

  if (loading) return <div className="directory-status" role="status"><Loader /> Loading details…</div>;
  if (error || !disease) {
    return (
      <div className="directory-status" role="alert">
        <AlertCircle />
        <h2>{error === "offline" ? "Could not load details" : "Disease not found"}</h2>
        {error === "offline" && <button className="directory-retry" onClick={reload}>Try again</button>}
        <Link to={backTo}>Back to Diseases</Link>
      </div>
    );
  }

  return (
    <div key={slug} className="disease-page">
      
      {/* 1. DISEASE HEADER */}
      <header className="disease-hero">
        <div className="hero-container">
          <div className="breadcrumbs">
            <Link to="/">Home</Link> / <Link to={backTo}>Diseases</Link> / <span>{disease.name}</span>
          </div>
          <div className="disease-badges">
            <span className="badge category">{disease.category}</span>
            <span className="badge severity">{disease.severity}</span>
          </div>
          <h1>{disease.name}</h1>
          <p className="disease-summary">{disease.description}</p>
        </div>
      </header>

      <div className="disease-layout">
        
        {/* LEFT COLUMN: MAIN CONTENT */}
        <main className="main-content">
          
          {/* SYMPTOMS */}
          {disease.symptoms && disease.symptoms.length > 0 && (
            <CollapsibleSection title="Common Symptoms" icon={<Thermometer size={24} />} type="info">
              <p>Symptoms associated with {disease.name}:</p>
              <div className="symptom-tags">
                {disease.symptoms.map((sym, idx) => (
                  <span key={idx} className="symptom-tag">{sym}</span>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* CAUSES */}
          {disease.causes && disease.causes.length > 0 && (
            <CollapsibleSection title="Causes & Transmission" icon={<Activity size={24} />}>
              <ul className="content-list">
                {disease.causes.map((cause, idx) => (
                  <li key={idx}>{cause}</li>
                ))}
              </ul>
            </CollapsibleSection>
          )}

          {/* RISK FACTORS */}
          {disease.riskFactors && disease.riskFactors.length > 0 && (
            <CollapsibleSection title="Risk Factors" icon={<HeartPulse size={24} />}>
              <ul className="content-list">
                {disease.riskFactors.map((rf, idx) => (
                  <li key={idx}>{rf}</li>
                ))}
              </ul>
            </CollapsibleSection>
          )}

          {/* TREATMENT */}
          {disease.treatments && disease.treatments.length > 0 && (
            <CollapsibleSection title="Treatment Options" icon={<Pill size={24} />}>
              <ul className="content-list">
                {disease.treatments.map((t, idx) => (
                  <li key={idx}><strong>{t.name}:</strong> {t.description}</li>
                ))}
              </ul>
              <div className="medical-disclaimer-box">
                <Info size={16} />
                <span><strong>Disclaimer:</strong> Always consult a certified healthcare provider before starting any medication.</span>
              </div>
            </CollapsibleSection>
          )}

          {/* PREVENTION */}
          {disease.preventions && disease.preventions.length > 0 && (
            <CollapsibleSection title="Prevention" icon={<ShieldCheck size={24} />} type="success">
              <ul className="content-list">
                {disease.preventions.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            </CollapsibleSection>
          )}

        </main>

        {/* RIGHT COLUMN: SIDEBAR */}
        <aside className="sidebar-content">
          
          {/* QUICK INFO */}
          <div className="quick-info-panel">
            <h3>Quick Information</h3>
            <ul className="info-list">
              <li>
                <span className="info-label">Category</span>
                <span className="info-value">{disease.category}</span>
              </li>
              <li>
                <span className="info-label">Severity</span>
                <span className="info-value">{disease.severity}</span>
              </li>
              <li>
                <span className="info-label">Specialist</span>
                <span className="info-value">{disease.specialistType}</span>
              </li>
            </ul>
          </div>

          {/* WHEN TO SEE DOCTOR */}
          <div className="alert-panel">
            <div className="alert-header">
              <AlertTriangle size={24} />
              <h3>When to See a Doctor</h3>
            </div>
            <p>Seek medical attention if symptoms persist or worsen. Consult a {disease.specialistType} for proper diagnosis.</p>
            {disease.specialistType && <Link to={"/doctors?specialization=" + encodeURIComponent(disease.specialistType)}>Find doctors</Link>}
            <Link to={`/appointments?specialization=${encodeURIComponent(disease.specialistType || '')}`} className="book-btn-sidebar" style={{ textDecoration: 'none', display: 'block', textAlign: 'center' }}>
              Book Appointment
            </Link>
          </div>

          {disease.medicineLinks?.length > 0 && (
            <div className="related-panel">
              <h3>Related medicines</h3>
              {disease.medicineLinks.map(item => (
                <Link to={"/medicines/" + item.slug} key={item.slug} className="related-link">
                  <Pill size={16} /> {item.name}
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default DiseaseDetail;