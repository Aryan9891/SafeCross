'use client';

import { useEffect, useRef, useState } from 'react';
import type LType from 'leaflet';
import type { CrossingPointView, RoadSegmentView } from '@/lib/data-loader';
import type { ScreenedSite } from '@/lib/types';

interface MapViewProps {
  bbox: [number, number, number, number];
  roads: RoadSegmentView[];
  crossings: CrossingPointView[];
  sites: ScreenedSite[];
  selectedId: string | null;
  onSelectSite: (id: string) => void;
}

export function MapView({
  bbox,
  roads,
  crossings,
  sites,
  selectedId,
  onSelectSite,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const markersRef = useRef<Map<string, LType.CircleMarker>>(new Map());
  const [tileError, setTileError] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    let cancelled = false;
    let mapInstance: LType.Map | null = null;

    async function init() {
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      const centerLat = (bbox[0] + bbox[2]) / 2;
      const centerLon = (bbox[1] + bbox[3]) / 2;

      mapInstance = L.map(containerRef.current, {
        center: [centerLat, centerLon],
        zoom: 13,
        zoomControl: true,
      });

      const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      });

      tileLayer.on('tileerror', () => {
        setTileError(true);
      });
      tileLayer.on('tileload', () => {
        setTileError(false);
      });

      tileLayer.addTo(mapInstance);
      const group = L.layerGroup().addTo(mapInstance);

      mapRef.current = mapInstance;
      layerGroupRef.current = group;
      setMapReady(true);
    }

    init();

    return () => {
      cancelled = true;
      if (mapInstance) {
        mapInstance.remove();
      }
      mapRef.current = null;
      layerGroupRef.current = null;
      markersRef.current.clear();
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update bounds & layers when area or filtered sites change
  useEffect(() => {
    if (!mapReady || !mapRef.current || !layerGroupRef.current) return;
    let active = true;

    async function renderLayers() {
      const L = (await import('leaflet')).default;
      if (!active || !mapRef.current || !layerGroupRef.current) return;

      const group = layerGroupRef.current;
      group.clearLayers();
      markersRef.current.clear();

      // 1. Draw fast roads
      for (const road of roads) {
        const latlngs = road.geometry.map((pt) => [pt.lat, pt.lon] as [number, number]);
        L.polyline(latlngs, {
          color: '#464950',
          weight: road.roadClass.startsWith('trunk') ? 3 : 2,
          opacity: 0.7,
        }).addTo(group);
      }

      // 2. Draw mapped crossings/signals as small grey squares/ticks
      for (const cr of crossings) {
        L.circleMarker([cr.lat, cr.lon], {
          radius: 3.5,
          color: '#141517',
          weight: 1,
          fillColor: '#8a8d94',
          fillOpacity: 0.9,
        })
          .bindTooltip(`Mapped ${cr.kind}`, { direction: 'top' })
          .addTo(group);
      }

      // 3. Draw screened sites (one signal colour #c8371b for HIGH/MEDIUM, grey for LOW/unflagged)
      for (const s of sites) {
        const isHigh = s.flagged && s.priority === 'HIGH';
        const isMed = s.flagged && s.priority === 'MEDIUM';
        const fill = isHigh ? '#c8371b' : isMed ? '#e88b78' : '#7d8189';
        const radius = s.id === selectedId ? 10 : isHigh ? 7.5 : 6;

        const marker = L.circleMarker([s.lat, s.lon], {
          radius,
          color: '#141517',
          weight: s.id === selectedId ? 2.5 : 1.5,
          fillColor: fill,
          fillOpacity: 0.92,
        });

        const statusText = s.flagged ? 'Candidate gap to verify' : 'Crossing mapped <=100m';
        marker.bindPopup(
          `<div style="font-family:var(--font-sans),sans-serif;font-size:12px;line-height:1.4">
            <strong>${escapeHtml(s.name)}</strong><br/>
            <span>${s.priority} (${s.score.total}/100) · ${statusText}</span><br/>
            <span>Road: ${escapeHtml(s.roadName)} (${s.roadClass}, ${s.speedKmh} km/h)</span><br/>
            <span>Nearest crossing: ${s.nearestCrossingMeters !== null ? s.nearestCrossingMeters + ' m' : 'None in snapshot'}</span>
          </div>`
        );

        marker.on('click', () => {
          onSelectSite(s.id);
        });

        marker.addTo(group);
        markersRef.current.set(s.id, marker);
      }

      mapRef.current.fitBounds(
        [
          [bbox[0], bbox[1]],
          [bbox[2], bbox[3]],
        ],
        { padding: [16, 16] }
      );
    }

    renderLayers();
    return () => {
      active = false;
    };
  }, [mapReady, bbox, roads, crossings, sites, selectedId, onSelectSite]);

  // Pan to selected site when changed from work list
  useEffect(() => {
    if (!mapReady || !mapRef.current || !selectedId) return;
    const marker = markersRef.current.get(selectedId);
    if (marker) {
      mapRef.current.panTo(marker.getLatLng(), { animate: true });
      marker.openPopup();
    }
  }, [mapReady, selectedId]);

  return (
    <section className="panel" aria-label="Survey map">
      <div className="panel-header">
        <h2 className="panel-title">Survey Map</h2>
        <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
          BBox: [{bbox.join(', ')}]
        </span>
      </div>
      <div className="map-wrap">
        {!mapReady && (
          <div className="empty-box" role="status">
            Loading map canvas...
          </div>
        )}
        {tileError && (
          <div className="map-offline-banner" role="status">
            OSM basemap tiles unavailable (offline or blocked). Road geometry and site markers remain active.
          </div>
        )}
        <div
          ref={containerRef}
          style={{ width: '100%', height: '100%' }}
          aria-label="Interactive OpenStreetMap survey view"
        />
      </div>
      <div className="map-legend">
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#c8371b' }} />
          HIGH priority gap
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#e88b78' }} />
          MEDIUM priority gap
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#7d8189' }} />
          LOW / Crossing mapped
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#8a8d94', width: 7, height: 7 }} />
          Mapped crossing/signal
        </span>
      </div>
    </section>
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
