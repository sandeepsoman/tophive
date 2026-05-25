import { useState } from 'react';
import type { ReportData, WorkItem, ShippedItem, SlippingItem, OKR } from '../agent/types.js';

interface Props { report: ReportData; }

function Badge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    now: 'badge-now',
    next: 'badge-next',
    later: 'badge-later',
    shipped: 'badge-shipped',
    slipping: 'badge-slipping',
  };
  return <span className={`badge ${colors[status] || 'badge-later'}`}>{status.toUpperCase()}</span>;
}

function WorkRow({ item }: { item: WorkItem }) {
  return (
    <tr>
      <td>
        {item.jiraLink
          ? <a href={item.jiraLink} target="_blank" rel="noreferrer">{item.title}</a>
          : item.title}
        {item.description && <p className="item-desc">{item.description}</p>}
      </td>
      <td>{item.pmOwner}</td>
      <td>{item.theme}</td>
      <td><Badge status={item.status} /></td>
      {item.jiraKey && <td><a href={item.jiraLink} target="_blank" rel="noreferrer">{item.jiraKey}</a></td>}
    </tr>
  );
}

function NowNextLaterSection({ nowNextLater }: { nowNextLater: ReportData['nowNextLater'] }) {
  const all: WorkItem[] = [
    ...nowNextLater.now,
    ...nowNextLater.next,
    ...nowNextLater.later,
  ];
  if (all.length === 0) return null;
  return (
    <section className="card">
      <h2>Now / Next / Later</h2>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>PM Owner</th>
            <th>Theme</th>
            <th>Horizon</th>
          </tr>
        </thead>
        <tbody>
          {nowNextLater.now.map((item, i) => <WorkRow key={`now-${i}`} item={item} />)}
          {nowNextLater.next.map((item, i) => <WorkRow key={`next-${i}`} item={item} />)}
          {nowNextLater.later.map((item, i) => <WorkRow key={`later-${i}`} item={item} />)}
        </tbody>
      </table>
    </section>
  );
}

function ShippedSection({ shipped }: { shipped: ShippedItem[] }) {
  if (shipped.length === 0) return null;
  return (
    <section className="card">
      <h2>Shipped This Week</h2>
      <table>
        <thead>
          <tr><th>Item</th><th>PM Owner</th><th>Ship Date</th><th>Notes</th></tr>
        </thead>
        <tbody>
          {shipped.map((item, i) => (
            <tr key={i}>
              <td>
                {item.links?.[0]
                  ? <a href={item.links[0]} target="_blank" rel="noreferrer">{item.title}</a>
                  : item.title}
              </td>
              <td>{item.pmOwner}</td>
              <td>{item.shipDate}</td>
              <td>{item.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ShippedVsSlippingSection({ shipped, slipping }: { shipped: ShippedItem[]; slipping: SlippingItem[] }) {
  if (shipped.length === 0 && slipping.length === 0) return null;
  return (
    <section className="card shipped-vs-slipping">
      <h2>Shipped vs. Slipping</h2>
      <div className="two-col">
        <div>
          <h3 className="col-heading shipped-heading">Shipped ({shipped.length})</h3>
          {shipped.length === 0 ? <p className="empty">Nothing shipped this week.</p> : (
            <ul>
              {shipped.map((item, i) => (
                <li key={i}>
                  <strong>{item.title}</strong>
                  <span className="owner">{item.pmOwner}</span>
                  <span className="date">{item.shipDate}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="col-heading slipping-heading">Slipping ({slipping.length})</h3>
          {slipping.length === 0 ? <p className="empty">Nothing slipping — great week!</p> : (
            <ul>
              {slipping.map((item, i) => (
                <li key={i}>
                  <strong>{item.title}</strong>
                  <span className="owner">{item.pmOwner}</span>
                  <span className="slipping-dates">{item.originalEta} → {item.newEta}</span>
                  <p className="slip-reason">{item.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function OKRSection({ okrs }: { okrs: OKR[] }) {
  if (okrs.length === 0) return null;
  return (
    <section className="card">
      <h2>Product OKRs</h2>
      {okrs.map((okr, i) => (
        <div key={i} className="okr-item">
          <div className="okr-objective">
            <span className="okr-label">O</span>
            <strong>{okr.objective}</strong>
            {okr.owner && <span className="owner">{okr.owner}</span>}
          </div>
          <ul className="okr-krs">
            {okr.keyResults.map((kr, j) => (
              <li key={j}><span className="okr-label kr-label">KR</span>{kr}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export default function App({ report }: Props) {
  const [drafting, setDrafting] = useState(false);
  const [draftResult, setDraftResult] = useState<{ webLink?: string; error?: string } | null>(null);

  async function handleEmailDraft() {
    setDrafting(true);
    setDraftResult(null);
    try {
      const htmlBody = document.getElementById('report-body')!.innerHTML;
      const res = await fetch('/api/create-outlook-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: `Product Weekly Report — ${report.weekOf}`,
          htmlBody,
        }),
      });
      const data = await res.json();
      setDraftResult(data);
    } catch (e: any) {
      setDraftResult({ error: e.message });
    } finally {
      setDrafting(false);
    }
  }

  return (
    <div className="report-root">
      <header className="report-header no-print">
        <div>
          <h1>Product Weekly Report</h1>
          <p className="week-label">{report.weekOf}</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={() => window.print()}>
            Save as PDF
          </button>
          <button className="btn btn-primary" onClick={handleEmailDraft} disabled={drafting}>
            {drafting ? 'Creating draft…' : 'Email as Draft'}
          </button>
        </div>
      </header>

      {draftResult && (
        <div className={`draft-banner no-print ${draftResult.error ? 'error' : 'success'}`}>
          {draftResult.error
            ? `Error: ${draftResult.error}`
            : <>Draft created! <a href={draftResult.webLink} target="_blank" rel="noreferrer">Open in Outlook</a></>
          }
        </div>
      )}

      <div id="report-body">
        <div className="print-header">
          <h1>Product Weekly Report</h1>
          <p className="week-label">{report.weekOf}</p>
          <p className="generated">Generated {new Date(report.generatedAt).toLocaleString()}</p>
        </div>

        <section className="card summary-card">
          <h2>Executive Summary</h2>
          <p>{report.executiveSummary}</p>
        </section>

        <OKRSection okrs={report.okrs} />
        <NowNextLaterSection nowNextLater={report.nowNextLater} />
        <ShippedSection shipped={report.shipped} />
        <ShippedVsSlippingSection shipped={report.shipped} slipping={report.slipping} />

        {(report.decisions.length > 0 || report.blockers.length > 0) && (
          <section className="card">
            <div className="two-col">
              {report.decisions.length > 0 && (
                <div>
                  <h2>Decisions</h2>
                  <ul>{report.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul>
                </div>
              )}
              {report.blockers.length > 0 && (
                <div>
                  <h2>Blockers</h2>
                  <ul>{report.blockers.map((b, i) => <li key={i}>{b}</li>)}</ul>
                </div>
              )}
            </div>
          </section>
        )}

        {report.sources.length > 0 && (
          <section className="card sources-card">
            <h2>Sources</h2>
            <ul className="sources-list">
              {report.sources.map((s, i) => (
                <li key={i}>
                  <span className={`source-type ${s.type}`}>{s.type}</span>
                  <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
