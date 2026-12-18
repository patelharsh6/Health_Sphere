import React, { useState, useEffect } from 'react';
import { useCatalogItem } from './Directory';
import { useParams, useLocation, Link } from 'react-router-dom';
import { 
  Pill, Activity, AlertTriangle, ShieldAlert, 
  Info, ChevronDown, ChevronUp, Beaker, 
  Zap, FileWarning, Loader 
} from 'lucide-react';
import { medicineAPI } from '../services/api';
import './MedicineDetail.css';

// Reusable Collapsible Section Component
const CollapsibleSection = ({ title, icon, children, defaultOpen = true, type = "default" }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    if (window.innerWidth <= 768) {
      setIsOpen(false);
    }
  }, []);

  return (
    <div className={`medicine-section card-${type}`}>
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

const MedicineDetail = () => {
  const { slug } = useParams();
  const directory = useLocation().state?.directory;
  const backTo = "/medicines" + (directory ? "?" + directory : "");
  const { item: medicine, loading, error, reload } = useCatalogItem(medicineAPI.getBySlug, slug);

  if (loading) return <div className="directory-status" role="status"><Loader /> Loading details…</div>;
  if (error || !medicine) {
    return (
      <div className="directory-status" role="alert">
        <AlertTriangle />
        <h2>{error === "offline" ? "Could not load details" : "Medicine not found"}</h2>
        {error === "offline" && <button className="directory-retry" onClick={reload}>Try again</button>}
        <Link to={backTo}>Back to Medicines</Link>
      </div>
    );
  }

  return (
    <div key={slug} className="medicine-page">
      
      {/* 1. MEDICINE HEADER */}
      <header className="medicine-hero">
        <div className="hero-container">
          <div className="breadcrumbs">
            <Link to="/">Home</Link> / <Link to={backTo}>Medicines</Link> / <span>{medicine.name}</span>
          </div>
          <div className="medicine-badges">
            <span className="badge type-badge">{medicine.type}</span>
            <span className="badge category-badge">{medicine.category}</span>
            {medicine.prescriptionRequired ? (
              <span className="badge otc-badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>Prescription Required (Rx)</span>
            ) : (
              <span className="badge otc-badge">Over The Counter (OTC)</span>
            )}
          </div>
          <h1>{medicine.name}</h1>
          <p className="generic-name"><strong>Generic Name:</strong> {medicine.genericName}</p>
          <p className="medicine-summary">
            {medicine.summary || medicine.description}
          </p>
        </div>
      </header>

      <div className="medicine-layout">
        
        {/* LEFT COLUMN: MAIN CONTENT */}
        <main className="main-content">
          
          {medicine.summary && medicine.description && medicine.description !== medicine.summary && (
            <CollapsibleSection title="Overview" icon={<Info size={24} />}>
              <p>{medicine.description}</p>
            </CollapsibleSection>
          )}

          {/* 3. USES SECTION */}
          {medicine.uses && medicine.uses.length > 0 && (
            <CollapsibleSection title="Primary Uses" icon={<Activity size={24} />} type="info">
              <p>{medicine.name} is commonly used to treat and manage the following conditions:</p>
              <div className="uses-tags">
                {medicine.uses.map((u, i) => (
                  <span key={i} className="use-tag">{u}</span>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* 4. HOW IT WORKS */}
          {medicine.howItWorks && (
            <CollapsibleSection title="How it Works" icon={<Beaker size={24} />}>
              <p>
                {medicine.howItWorks}
              </p>
            </CollapsibleSection>
          )}

          {/* 5. DOSAGE GUIDELINES */}
          {medicine.dosage && Object.values(medicine.dosage).some(Boolean) && (
            <CollapsibleSection title="Dosage Guidelines" icon={<Pill size={24} />} type="info">
              <div className="dosage-box">
                {medicine.dosage.adult && (
                  <div className="dose-group">
                    <h4>Adults</h4>
                    <p>{medicine.dosage.adult}</p>
                    {medicine.dosage.maxDaily && <span className="dose-limit">{medicine.dosage.maxDaily}</span>}
                  </div>
                )}
                {medicine.dosage.child && (
                  <div className="dose-group">
                    <h4>Children</h4>
                    <p>{medicine.dosage.child}</p>
                  </div>
                )}
              </div>
              {medicine.dosage.notes && (
                <div className="medical-note">
                  <Info size={16} />
                  <span><strong>Note:</strong> {medicine.dosage.notes}</span>
                </div>
              )}
            </CollapsibleSection>
          )}

          {/* 7. PRECAUTIONS (YELLOW) */}
          {medicine.precautions && medicine.precautions.length > 0 && (
            <CollapsibleSection title="Precautions" icon={<FileWarning size={24} />} type="caution">
              <p>Consult a healthcare provider before using {medicine.name} if you:</p>
              <ul className="content-list caution-list">
                {medicine.precautions.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </CollapsibleSection>
          )}

          {/* 6. SIDE EFFECTS (RED) */}
          {(medicine.sideEffects?.common?.length > 0 || medicine.sideEffects?.serious?.length > 0) && (
            <CollapsibleSection title="Side Effects" icon={<AlertTriangle size={24} />} type="warning">
              <div className="side-effects-grid">
                {medicine.sideEffects.common && medicine.sideEffects.common.length > 0 && (
                  <div className="effect-column">
                    <h4>Common</h4>
                    <ul>
                      {medicine.sideEffects.common.map((e, i) => <li key={i}>{e}</li>)}
                    </ul>
                  </div>
                )}
                {medicine.sideEffects.serious && medicine.sideEffects.serious.length > 0 && (
                  <div className="effect-column danger">
                    <h4>Serious (Seek immediate help)</h4>
                    <ul>
                      {medicine.sideEffects.serious.map((e, i) => <li key={i}>{e}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            </CollapsibleSection>
          )}

          {/* 8. DRUG INTERACTIONS */}
          {medicine.interactions && medicine.interactions.length > 0 && (
            <CollapsibleSection title="Drug Interactions" icon={<Zap size={24} />} type="caution">
              <p>Listed interactions for {medicine.name}</p>
              <ul className="content-list interaction-list">
                {medicine.interactions.map((int, i) => (
                  <li key={i}><strong>{int.with}:</strong> {int.effect}</li>
                ))}
              </ul>
            </CollapsibleSection>
          )}

        </main>

        {/* RIGHT COLUMN: SIDEBAR */}
        <aside className="sidebar-content">
          
          {/* 2. QUICK INFO */}
          {medicine.quickInfo && Object.values(medicine.quickInfo).some(Boolean) && (
            <div className="side-panel">
              <h3>Quick Information</h3>
              <ul className="info-list">
                <li>
                  <span className="info-label">Used For</span>
                  <span className="info-value">{medicine.quickInfo.usedFor || '-'}</span>
                </li>
                <li>
                  <span className="info-label">Prescription</span>
                  <span className={`info-value ${medicine.prescriptionRequired ? 'yes' : 'no'}`}>
                    {medicine.prescriptionRequired ? 'Yes (Rx)' : 'No (OTC)'}
                  </span>
                </li>
                <li>
                  <span className="info-label">Safe for Children</span>
                  <span className="info-value">{medicine.quickInfo.safeForChildren || 'Consult doctor'}</span>
                </li>
                <li>
                  <span className="info-label">Pregnancy Safe</span>
                  <span className="info-value">{medicine.quickInfo.pregnancySafe || 'Consult doctor'}</span>
                </li>
              </ul>
            </div>
          )}

          {/* 11. SAFETY DISCLAIMER */}
          <div className="disclaimer-panel">
            <ShieldAlert size={28} className="disclaimer-icon" />
            <h3>Medical Disclaimer</h3>
            <p>
              HealthSphere provides this medicine information for <strong>educational purposes only</strong>. 
              It is not a substitute for professional medical advice, diagnosis, or treatment. 
              Always consult a qualified healthcare professional before starting or stopping any medication.
            </p>
          </div>

          {medicine.conditions?.length > 0 && (
            <div className="side-panel">
              <h3>Related conditions</h3>
              {medicine.conditions.map(item => (
                <Link to={"/diseases/" + item.slug} key={item.slug} className="related-link">
                  <Activity size={16} /> {item.name}
                </Link>
              ))}
            </div>
          )}
          {medicine.alternativeLinks?.length > 0 && (
            <div className="side-panel">
              <h3>Related medicines</h3>
              {medicine.alternativeLinks.map(item => (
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

export default MedicineDetail;