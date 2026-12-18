import { ShieldCheck, Heart, AlertTriangle, FileText, Bot } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { About, HowItWorks, FAQs } from './HelpPages';
import ContactSupport from './ContactSupport';
import './InfoPage.css';

const InfoPage = () => {
  const path = useLocation().pathname.split('/')[1].toLowerCase();

  const renderContent = () => {
    switch (path) {
      case 'about': return <About />;
      case 'how-it-works': return <HowItWorks />;
      case 'faqs': return <FAQs />;
      case 'contact': return <ContactSupport />;
      case 'privacy':
        return (
          <div className="info-section legal-section">
            <div className="info-hero-banner">
              <span className="info-badge"><ShieldCheck size={16} /> Privacy & Data Protection</span>
              <h1>Privacy Policy</h1>
              <p>Last updated: October 2026. Your health data privacy is our highest priority.</p>
            </div>
            <div className="legal-content">
              <h2>1. Information We Collect</h2>
              <p>We collect personal information necessary to deliver clinical scheduling and record services, including name, email, phone number, date of birth, gender, and voluntary medical reports that you upload.</p>

              <h2>2. How Your Health Data is Used</h2>
              <p>Medical documents and symptoms provided are utilized exclusively to calculate health summaries, parse laboratory values, and facilitate consultations with doctors you engage with. We do not sell or monetize personal medical data to advertisers or insurers.</p>

              <h2>3. Encryption & Storage</h2>
              <p>All sensitive information is secured using industry-standard TLS in transit and AES-256 at rest. File attachments are stored in isolated cloud buckets with strict per-user authorization checks.</p>

              <h2>4. User Rights</h2>
              <p>You retain full ownership of your medical history. You may inspect, download, rectify, or request permanent erasure of your personal records at any time through your account settings.</p>
            </div>
          </div>
        );

      case 'terms':
        return (
          <div className="info-section legal-section">
            <div className="info-hero-banner">
              <span className="info-badge"><FileText size={16} /> Terms of Service</span>
              <h1>Terms & Conditions</h1>
              <p>Effective date: October 2026. Please review our platform usage terms.</p>
            </div>
            <div className="legal-content">
              <h2>1. Agreement to Terms</h2>
              <p>By creating an account or utilizing HealthSphere, you agree to comply with these Terms of Service. If you do not agree, please refrain from using the platform.</p>

              <h2>2. User Accounts</h2>
              <p>Users must provide accurate, current, and truthful information during registration. You are responsible for safeguarding your credentials and notifying us immediately of unauthorized access.</p>

              <h2>3. Appointment Bookings & Payments</h2>
              <p>Patients agree to arrive on time for scheduled consultations. Doctors agree to maintain professional medical standards and provide reasonable notice in the event of rescheduling.</p>

              <h2>4. Limitation of Liability</h2>
              <p>HealthSphere provides a digital connectivity and informational platform. HealthSphere is not liable for clinical diagnoses or treatments rendered by independent medical professionals using the platform.</p>
            </div>
          </div>
        );

      case 'ai-policy':
        return (
          <div className="info-section legal-section">
            <div className="info-hero-banner">
              <span className="info-badge"><Bot size={16} /> AI Transparency & Ethics</span>
              <h1>AI Assistant & Analysis Policy</h1>
              <p>HealthSphere's principles on ethical artificial intelligence in healthcare.</p>
            </div>
            <div className="legal-content">
              <h2>1. Doctor-Guided, Not Doctor-Replacing</h2>
              <p>Our algorithms are engineered to support healthcare decision-making, not supplant it. AI models summarize potential conditions and extract lab values to make your medical consultation more efficient and informed.</p>

              <h2>2. Training & Medical Knowledge</h2>
              <p>Our symptom analysis models draw upon peer-reviewed medical catalogs, standard clinical reference ranges, and verified pharmaceutical compendiums.</p>

              <h2>3. Strict Disclaimers</h2>
              <p>AI predictions should never be used as a substitute for certified medical examination, diagnosis, or treatment. Always verify all findings with your physician.</p>
            </div>
          </div>
        );

      case 'medical-policy':
        return (
          <div className="info-section legal-section">
            <div className="info-hero-banner">
              <span className="info-badge"><AlertTriangle size={16} /> Clinical Notice</span>
              <h1>Medical Disclaimer</h1>
              <p>Important safety guidelines and legal disclosures.</p>
            </div>
            <div className="legal-content">
              <div className="emergency-box">
                <AlertTriangle size={24} color="#ef4444" />
                <div>
                  <strong>NOT FOR EMERGENCIES</strong>
                  <p>If you believe you are experiencing a medical emergency, do not wait for online replies. Immediately contact your local emergency number or proceed to the nearest hospital emergency department.</p>
                </div>
              </div>
              <h2>Informational Nature of Content</h2>
              <p>The information on HealthSphere (including text, graphics, symptom checkers, and medicine guides) is provided for informational and educational purposes only. It is not intended to be a substitute for professional medical advice, diagnosis, or treatment.</p>
              <h2>Prescription Requirements</h2>
              <p>Certain medications cataloged on this site require a valid prescription from a registered medical practitioner. HealthSphere does not dispense controlled prescription pharmaceuticals without valid clinical authorization.</p>
            </div>
          </div>
        );

      case 'blog':
      default:
        return (
          <div className="info-section">
            <div className="info-hero-banner">
              <span className="info-badge"><Heart size={16} /> Health & Wellness Blog</span>
              <h1>Articles & Health Insights</h1>
              <p>Evidence-based articles on preventative care, nutrition, and modern health management.</p>
            </div>

            <div className="blog-grid">
              <div className="blog-card">
                <div className="blog-category">Preventative Care</div>
                <h3>Understanding Your Complete Blood Count (CBC)</h3>
                <p>Learn what red blood cells, white blood cells, and platelets indicate about your overall wellness and immune defense.</p>
                <div className="blog-meta">5 min read • By Dr. Sneha Patel</div>
              </div>

              <div className="blog-card">
                <div className="blog-category">Endocrinology</div>
                <h3>Living Well with Type 2 Diabetes</h3>
                <p>Practical strategies for monitoring HbA1c levels, balancing glycemic load, and collaborating effectively with your endocrinologist.</p>
                <div className="blog-meta">7 min read • By Dr. Meera Nair</div>
              </div>

              <div className="blog-card">
                <div className="blog-category">Cardiology</div>
                <h3>Blood Pressure: The Silent Cardiovascular Indicator</h3>
                <p>Why regular blood pressure checks are essential and how lifestyle adjustments support optimal cardiovascular performance.</p>
                <div className="blog-meta">4 min read • By Dr. Rahul Sharma</div>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <main className="info-page-container">
      <div className="info-page-nav-crumbs">
        <Link to="/">Home</Link> / <span>{path.replace(/-/g, ' ').toUpperCase()}</span>
      </div>
      {renderContent()}
    </main>
  );
};

export default InfoPage;
