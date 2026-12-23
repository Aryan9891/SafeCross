'use client';

import { useMemo, useState } from 'react';
import type { AreaBundle } from '@/lib/data-loader';
import { AssumptionsPanel } from './AssumptionsPanel';
import { ExportBar } from './ExportBar';
import { MapView } from './MapView';
import { WorkList, type StatusFilter } from './WorkList';

interface SafeCrossClientProps {
  bundles: AreaBundle[];
}

export function SafeCrossClient({ bundles }: SafeCrossClientProps) {
  const [activeAreaId, setActiveAreaId] = useState<string>(bundles[0]?.areaId ?? '');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('flagged');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());

  const activeBundle = useMemo(
    () => bundles.find((b) => b.areaId === activeAreaId) ?? bundles[0],
    [bundles, activeAreaId]
  );

  const filteredSites = useMemo(() => {
    if (!activeBundle) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeBundle.sites.filter((s) => {
      if (statusFilter === 'flagged' && !s.flagged) return false;
      if (statusFilter === 'unflagged' && s.flagged) return false;
      if (q) {
        const hay = `${s.name} ${s.roadName} ${s.generatorType} ${s.roadClass}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeBundle, statusFilter, searchQuery]);

  const urbanVsRural = useMemo(() => {
    const urban = bundles.filter((b) => b.areaKind === 'urban');
    const rural = bundles.filter((b) => b.areaKind === 'rural');
    const sum = (list: AreaBundle[]) => ({
      areas: list.length,
      flagged: list.reduce((acc, b) => acc + b.stats.flaggedCount, 0),
      eligible: list.reduce((acc, b) => acc + b.stats.eligibleGeneratorsWithin50m, 0),
    });
    return { urban: sum(urban), rural: sum(rural) };
  }, [bundles]);

  const handleAreaChange = (id: string) => {
    setActiveAreaId(id);
    setSelectedId(null);
  };

  const handleToggleChecked = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (!activeBundle) {
    return (
      <main className="shell">
        <div className="panel empty-box" role="alert">
          No OpenStreetMap snapshot files found in <code>data/</code>. Run{' '}
          <code>npm run fetch-osm</code> to generate snapshots.
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="shell no-print">
        <header className="topbar">
          <div>
            <h1 className="brand-title">SafeCross · Crossing-Gap Survey</h1>
            <p className="brand-sub">
              Screens places where pedestrians gather beside fast roads with no mapped crossing,
              signal, footbridge, or underpass within 100 m.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
            <span className="disclaimer-tag">
              Screens infrastructure gaps · Does NOT predict crashes
            </span>
            <ExportBar
              areaId={activeBundle.areaId}
              sites={filteredSites}
              checkedIds={checkedIds}
            />
          </div>
        </header>

        <nav className="area-bar" aria-label="Study areas">
          {bundles.map((b) => (
            <button
              key={b.areaId}
              type="button"
              className="area-tab"
              aria-pressed={b.areaId === activeBundle.areaId}
              onClick={() => handleAreaChange(b.areaId)}
            >
              {b.areaName}{' '}
              <span className="mono" style={{ fontSize: '0.78rem', opacity: 0.85 }}>
                ({b.stats.flaggedCount} gaps)
              </span>
            </button>
          ))}
        </nav>

        <section className="stats-strip" aria-label="Area data completeness and gap summary">
          <div className="stat-cell">
            <div className="stat-label">Candidate Gaps / Eligible</div>
            <div className="stat-value mono">
              {activeBundle.stats.flaggedCount} / {activeBundle.stats.eligibleGeneratorsWithin50m}
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Fast Roads Screened</div>
            <div className="stat-value mono">{activeBundle.stats.totalFastRoads}</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Missing maxspeed Tag</div>
            <div className="stat-value mono">{activeBundle.stats.missingMaxspeedPct}%</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Missing sidewalk Tag</div>
            <div className="stat-value mono">{activeBundle.stats.missingSidewalkPct}%</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Mapped Crossings in Box</div>
            <div className="stat-value mono">{activeBundle.stats.totalCrossingsInBox}</div>
          </div>
          <div className="stat-cell">
            <div className="stat-label">Urban vs Rural Gaps</div>
            <div className="stat-value mono" style={{ fontSize: '0.9rem' }}>
              U:{urbanVsRural.urban.flagged}/{urbanVsRural.urban.eligible} · R:
              {urbanVsRural.rural.flagged}/{urbanVsRural.rural.eligible}
            </div>
          </div>
        </section>

        <div className="workspace">
          <MapView
            bbox={activeBundle.bbox}
            roads={activeBundle.roads}
            crossings={activeBundle.crossings}
            sites={filteredSites}
            selectedId={selectedId}
            onSelectSite={setSelectedId}
          />
          <WorkList
            sites={filteredSites}
            selectedId={selectedId}
            onSelectSite={setSelectedId}
            checkedIds={checkedIds}
            onToggleChecked={handleToggleChecked}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
          />
        </div>

        <AssumptionsPanel />

        <footer className="footer">
          <span>
            Map &amp; infrastructure data: &copy; OpenStreetMap contributors (ODbL). Snapshot
            fetched <span className="mono">{activeBundle.fetchedAt.slice(0, 10)}</span>.
          </span>
          <span>SafeCross · Theme 2: Protecting Two-Wheeler Riders and Pedestrians</span>
        </footer>
      </main>

      {/* Printable PDF Survey Sheet */}
      <section className="print-only" style={{ padding: 16 }}>
        <h1 style={{ margin: 0, fontSize: '14pt' }}>
          SafeCross Field Survey Sheet — {activeBundle.areaName}
        </h1>
        <p style={{ margin: '4px 0 10px', fontSize: '9pt' }}>
          Flagged = candidate gap to verify (crossing may exist but be unmapped in OSM). SafeCross
          screens infrastructure gaps; it does NOT predict crashes. Data: &copy; OpenStreetMap
          contributors (ODbL).
        </p>
        <table className="print-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Priority (Score)</th>
              <th>Site Name (Type)</th>
              <th>Road (Class / Speed)</th>
              <th>Coords</th>
              <th>Nearest Crossing</th>
              <th>Checked</th>
            </tr>
          </thead>
          <tbody>
            {filteredSites.map((s, idx) => (
              <tr key={s.id}>
                <td>{idx + 1}</td>
                <td>
                  {s.priority} ({s.score.total})
                </td>
                <td>
                  {s.name} ({s.generatorType})
                </td>
                <td>
                  {s.roadName} ({s.roadClass}, {s.speedKmh} km/h{' '}
                  {s.speedSource === 'maxspeed_tag' ? 'tag' : 'proxy'})
                </td>
                <td className="mono">
                  {s.lat.toFixed(5)}, {s.lon.toFixed(5)}
                </td>
                <td>
                  {s.nearestCrossingMeters !== null ? `${s.nearestCrossingMeters} m` : 'None'}
                </td>
                <td>{checkedIds.has(s.id) ? 'YES' : '[  ]'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
