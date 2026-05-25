import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.js';
import type { ReportData } from '../agent/types.js';
import './styles.css';

function Root() {
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Try window-injected data first (for static builds), then fetch from API
    const injected = (window as any).__REPORT_DATA__;
    if (injected) {
      setReport(injected);
      return;
    }
    fetch('/api/report-data')
      .then(r => r.json())
      .then(data => {
        if (data.error) setError(data.error);
        else setReport(data);
      })
      .catch(e => setError(e.message));
  }, []);

  if (error) return (
    <div className="error-state">
      <h2>No report data</h2>
      <p>{error}</p>
      <p>Run <code>npm run generate</code> to generate a report, then refresh.</p>
    </div>
  );

  if (!report) return <div className="loading">Loading report...</div>;

  return <App report={report} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><Root /></StrictMode>
);
