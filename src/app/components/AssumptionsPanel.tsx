'use client';

import { useState } from 'react';
import { ROAD_CLASS_PROXY_SPEED_KMH, SCORING_WEIGHTS } from '@/lib/safecross';

export function AssumptionsPanel() {
  const [open, setOpen] = useState(false);

  return (
    <section className="assumptions-panel" aria-label="Assumptions, scoring weights, and limits">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <strong style={{ fontSize: '0.88rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Assumptions, Scoring Weights &amp; Scope Limits
          </strong>
          <span style={{ marginLeft: 10, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            Flagged = candidate gap to verify (crossing may exist but be unmapped in OSM).
          </span>
        </div>
        <button
          type="button"
          className="btn"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide details' : 'Show weights & limits'}
        </button>
      </div>

      {open && (
        <div className="assumptions-grid">
          <div>
            <strong>Priority Score (100 pts max)</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              <li>
                Road class / speed: up to <span className="mono">{SCORING_WEIGHTS.roadSpeedMax}</span> pts
              </li>
              <li>
                Generator type (school 30, hospital 26, bus stop/market 22): up to{' '}
                <span className="mono">{SCORING_WEIGHTS.generatorTypeMax}</span> pts
              </li>
              <li>
                No mapped crossing/signal/footbridge within 100 m:{' '}
                <span className="mono">{SCORING_WEIGHTS.noCrossing}</span> pts
              </li>
              <li>
                Data confidence (explicit <span className="mono">maxspeed</span> +5, named
                generator +3, <span className="mono">lanes</span> +2): up to{' '}
                <span className="mono">{SCORING_WEIGHTS.dataConfidenceMax}</span> pts
              </li>
            </ul>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-muted)' }}>
              Note: <span className="mono">sidewalk</span> tags are excluded from the score because
              96–100% of road segments in our snapshots lack them.
            </p>
          </div>

          <div>
            <strong>Exact Crossing, Eligibility &amp; Speed Proxy Rules</strong>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-muted)' }}>
              1) Generator within <span className="mono">50 m</span> of an at-grade{' '}
              <span className="mono">trunk/primary/secondary</span> way (or{' '}
              <span className="mono">maxspeed &ge; 50</span> on other roads;{' '}
              <span className="mono">40–45 km/h</span> on residential/tertiary/unclassified is
              excluded). <span className="mono">motorway</span>,{' '}
              <span className="mono">motorway_link</span>, and elevated/underground ways (
              <span className="mono">bridge</span>, <span className="mono">tunnel</span>,{' '}
              <span className="mono">layer &gt; 0</span>, or <span className="mono">flyover</span>)
              are ignored. Same-type generators within <span className="mono">30 m</span> are
              merged (keeping named).
            </p>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-muted)' }}>
              2) Check for a mapped crossing, signal, footbridge, or underpass within{' '}
              <span className="mono">30 m</span> of that road way and{' '}
              <span className="mono">&le; 100 m</span> along it. 3) <strong>Fallback:</strong> if
              none is found along that way (e.g. split carriageway or junction), check direct
              straight-line distance <span className="mono">&le; 100 m</span> from the generator to
              any crossing in the snapshot.
            </p>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-muted)' }}>
              Missing <span className="mono">maxspeed</span> proxy (km/h):{' '}
              <span className="mono">
                {Object.entries(ROAD_CLASS_PROXY_SPEED_KMH)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(', ')}
              </span>
              .
            </p>
          </div>

          <div>
            <strong>What SafeCross Does NOT Do</strong>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-muted)' }}>
              SafeCross screens infrastructure crossing gaps from static OpenStreetMap snapshots; it{' '}
              <strong>does NOT predict crashes</strong> and does not measure traffic volume or
              pedestrian counts. Results must be verified on map imagery or on the ground.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
