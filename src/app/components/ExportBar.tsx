'use client';

import { buildSurveyCsv, buildSurveyGeoJson, triggerDownload } from '@/lib/export';
import type { ScreenedSite } from '@/lib/types';

interface ExportBarProps {
  areaId: string;
  sites: ScreenedSite[];
  checkedIds: Set<string>;
}

export function ExportBar({ areaId, sites, checkedIds }: ExportBarProps) {
  const handleCsv = () => {
    const csv = buildSurveyCsv(sites, checkedIds);
    triggerDownload(`safecross-${areaId}-survey.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleGeoJson = () => {
    const gj = buildSurveyGeoJson(sites, checkedIds);
    triggerDownload(
      `safecross-${areaId}-survey.geojson`,
      gj,
      'application/geo+json;charset=utf-8'
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      <button type="button" className="btn" onClick={handleCsv} disabled={sites.length === 0}>
        Export CSV
      </button>
      <button
        type="button"
        className="btn"
        onClick={handleGeoJson}
        disabled={sites.length === 0}
      >
        Export GeoJSON
      </button>
      <button
        type="button"
        className="btn btn-primary"
        onClick={handlePrint}
        disabled={sites.length === 0}
      >
        Print / Save PDF Sheet
      </button>
    </div>
  );
}
