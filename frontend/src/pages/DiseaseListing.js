import { useDirectory, DirectoryTools, DirectoryPages } from './Directory';
import {
  Search, Heart, Brain, Bone, Stethoscope,
  Activity, ArrowRight, Loader, AlertCircle,
  ChevronRight, Shield
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { aiAPI } from '../services/api';
import './DiseaseListing.css';


const getCategoryIcon = (category) => {
  switch (category) {
    case 'Cardiovascular': return <Heart size={16} />;
    case 'Neurological': return <Brain size={16} />;
    case 'Musculoskeletal': return <Bone size={16} />;
    case 'Respiratory': return <Activity size={16} />;
    case 'Mental Health': return <Brain size={16} />;
    default: return <Stethoscope size={16} />;
  }
};

const getSeverityColor = (severity) => {
  switch (severity?.toLowerCase()) {
    case 'mild': return '#22c55e';
    case 'moderate': return '#eab308';
    case 'severe': return '#ef4444';
    case 'critical': return '#8b5cf6';
    default: return '#64748b';
  }
};

const DiseaseListing = () => {
  const list = useDirectory(aiAPI.getAllDiseases, aiAPI.getDiseaseCategories);
  const { items: filteredDiseases, loading, error } = list;
  const categories = ["All", ...(list.options?.categories || [])];
  const activeCategory = list.get("category", "All");
  const searchTerm = list.get("search");

  return (
    <div className="disease-listing-page">
      {/* HERO */}
      <header className="dl-hero">
        <div className="dl-hero-content">
          <div className="dl-hero-badge">
            <Shield size={14} /> Medical Encyclopedia
          </div>
          <h1>Explore Diseases & Conditions</h1>
          <p>Comprehensive information on symptoms, treatments, and prevention.</p>

          {/* Search */}
          <div className="dl-search-bar">
            <Search size={20} className="dl-search-icon" />
            <input
              type="text"
              aria-label="Search conditions" maxLength={100}
              placeholder="Condition, symptom or specialist"
              value={searchTerm}
              onChange={(e) => list.change('search', e.target.value)}
            />
          </div>
        </div>
      </header>

      {/* CATEGORY FILTER */}
      <section className="dl-categories">
        <div className="dl-container">
          <div className="dl-cat-scroll">
            {categories.map(cat => (
              <button
                key={cat}
                className={`dl-cat-btn ${activeCategory === cat ? 'active' : ''}`}
                aria-pressed={activeCategory === cat} onClick={() => list.change('category', cat)}
              >
                {cat !== 'All' && getCategoryIcon(cat)}
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* RESULTS */}
      <section className="dl-results">
        <div className="dl-container">
          <DirectoryTools list={list}>
            <select aria-label="Severity" value={list.get("severity")} onChange={e => list.change("severity", e.target.value)}>
              <option value="">All severities</option>
              {["mild", "moderate", "severe", "critical"].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </DirectoryTools>
          <div className="dl-results-header">
            <h2>{loading ? "Searching…" : list.count + " conditions"}</h2>
            <span className="dl-results-sub">
              {activeCategory !== 'All' ? `Filtered by: ${activeCategory}` : 'Showing all categories'}
            </span>
          </div>

          {loading ? (
            <div className="dl-loading">
              <Loader size={40} className="spinning" />
              <p>Loading medical database...</p>
            </div>
          ) : error ? (
            <div className="dl-empty">
              <AlertCircle size={48} />
              <h3>Unable to load conditions</h3>
              <p>{error}</p>
              <button className="dl-retry-btn" onClick={list.reload}>Try again</button>
            </div>
          ) : filteredDiseases.length === 0 ? (
            <div className="dl-empty">
              <AlertCircle size={48} />
              <h3>No conditions found</h3>
              <p>Try adjusting your search or filter criteria.</p>
            </div>
          ) : (
            <div className="dl-grid">
              {filteredDiseases.map(disease => (
                <Link
                  to={`/diseases/${disease.slug}`}
                  state={{ directory: list.search }}
                  key={disease._id}
                  className="dl-card"
                >
                  <div className="dl-card-top">
                    <div className="dl-card-cat">
                      {getCategoryIcon(disease.category)}
                      <span>{disease.category}</span>
                    </div>
                    <span
                      className="dl-severity"
                      style={{ color: getSeverityColor(disease.severity), background: `${getSeverityColor(disease.severity)}15` }}
                    >
                      {disease.severity}
                    </span>
                  </div>

                  <h3 className="dl-card-title">{disease.name}</h3>
                  <p className="dl-card-desc">
                    {disease.description?.slice(0, 100)}{disease.description?.length > 100 && "…"}
                  </p>

                  {disease.specialistType && <p className="specialist-label">{disease.specialistType}</p>}
                  {disease.symptoms && (
                    <div className="dl-symptoms-preview">
                      {disease.symptoms.slice(0, 3).map((s, i) => (
                        <span key={i} className="dl-symptom-chip">{s}</span>
                      ))}
                      {disease.symptoms.length > 3 && (
                        <span className="dl-symptom-more">+{disease.symptoms.length - 3}</span>
                      )}
                    </div>
                  )}

                  <div className="dl-card-cta">
                    Learn More <ChevronRight size={16} />
                  </div>
                </Link>
              ))}
            </div>
          )}
          <DirectoryPages list={list} />
        </div>
      </section>

      {/* AI CTA */}
      <section className="dl-ai-cta">
        <div className="dl-container">
          <div className="dl-ai-box">
            <div className="dl-ai-text">
              <h3>Not sure what you have?</h3>
              <p>Use our AI-powered Symptom Checker to get preliminary insights.</p>
            </div>
            <Link to="/symptoms" className="dl-ai-btn">
              Check Symptoms <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default DiseaseListing;
