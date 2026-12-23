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
            <strong>Speed Proxy Rules</strong>
            <p style={{ margin: '6px 0 0', color: 'var(--ink-muted)' }}>
              When OSM lacks <span className="mono">maxspeed</span>, road class is used as a
              labelled proxy (km/h):{' '}
              <span className="mono">
                {Object.entries(ROAD_CLASS_PROXY_SPEED_KMH)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(', ')}
              </span>
              . Every site explicitly shows whether speed came from an OSM tag or a class proxy.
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
