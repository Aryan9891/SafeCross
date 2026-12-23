'use client';

import type { ScreenedSite } from '@/lib/types';

export type StatusFilter = 'all' | 'flagged' | 'unflagged';

interface WorkListProps {
  sites: ScreenedSite[];
  selectedId: string | null;
  onSelectSite: (id: string) => void;
  checkedIds: Set<string>;
  onToggleChecked: (id: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (f: StatusFilter) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
}

export function WorkList({
  sites,
  selectedId,
  onSelectSite,
  checkedIds,
  onToggleChecked,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
}: WorkListProps) {
  return (
    <section className="panel" aria-label="Ranked survey work list">
      <div className="panel-header">
        <h2 className="panel-title">Ranked Work List ({sites.length})</h2>
        <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
          {checkedIds.size} checked on ground
        </span>
      </div>

      <div className="filter-bar">
        <label htmlFor="site-search" className="sr-only">
          Search site or road
        </label>
        <input
          id="site-search"
          type="search"
          className="input"
          placeholder="Filter by site, road, or type..."
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
        />
        <label htmlFor="status-filter" className="sr-only">
          Filter by gap status
        </label>
        <select
          id="status-filter"
          className="select"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
        >
          <option value="flagged">Candidate gaps only</option>
          <option value="all">All eligible sites</option>
          <option value="unflagged">Crossing mapped (&le;100 m)</option>
        </select>
      </div>

      <div className="work-scroll">
        {sites.length === 0 ? (
          <div className="empty-box" role="status">
            No sites match the current filter. Try switching to &ldquo;All eligible sites&rdquo; or clearing the search box.
          </div>
        ) : (
          sites.map((s, idx) => {
            const badgeClass =
              s.flagged && s.priority === 'HIGH'
                ? 'badge badge-high'
                : s.flagged && s.priority === 'MEDIUM'
                ? 'badge badge-medium'
                : 'badge badge-low';

            const statusLabel = s.flagged
              ? 'Candidate gap to verify'
              : 'Crossing mapped <=100m';

            return (
              <article
                key={s.id}
                className="site-card"
                data-selected={s.id === selectedId}
              >
                <div className="site-top">
                  <button
                    type="button"
                    className="site-name-btn"
                    onClick={() => onSelectSite(s.id)}
                    aria-pressed={s.id === selectedId}
                  >
                    <span className="mono" style={{ marginRight: 6 }}>
                      #{idx + 1}
                    </span>
                    {s.name}
                  </button>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className={badgeClass}>
                      {s.priority} · <span className="mono">{s.score.total}</span>
                    </span>
                    <span className="badge badge-low">{statusLabel}</span>
                  </div>
                </div>

                <div className="site-meta">
                  <div>
                    <strong>Generator:</strong> {s.generatorType.replace('_', ' ')}
                  </div>
                  <div>
                    <strong>Road:</strong> {s.roadName} ({s.roadClass})
                  </div>
                  <div>
                    <strong>Speed:</strong>{' '}
                    <span className="mono">{s.speedKmh} km/h</span> (
                    {s.speedSource === 'maxspeed_tag' ? 'OSM tag' : 'class proxy'})
                  </div>
                  <div>
                    <strong>To road / crossing:</strong>{' '}
                    <span className="mono">
                      {s.distanceToRoadMeters}m /{' '}
                      {s.nearestCrossingMeters !== null
                        ? `${s.nearestCrossingMeters}m`
                        : 'none'}
                    </span>
                  </div>
                  <div>
                    <strong>Coords:</strong>{' '}
                    <span className="mono">
                      {s.lat.toFixed(5)}, {s.lon.toFixed(5)}
                    </span>
                  </div>
                  <div>
                    <strong>Data confidence:</strong> {s.confidenceLabel} (
                    <span className="mono">{s.score.dataConfidenceScore}/10</span>)
                  </div>
                </div>

                <div className="site-actions">
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={checkedIds.has(s.id)}
                      onChange={() => onToggleChecked(s.id)}
                    />
                    Checked on ground (in-memory)
                  </label>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <a href={s.osmUrl} target="_blank" rel="noopener noreferrer">
                      OSM element
                    </a>
                    <a href={s.mapUrl} target="_blank" rel="noopener noreferrer">
                      Map link
                    </a>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
