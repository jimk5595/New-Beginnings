import React, { useCallback, useEffect, useRef, useState } from 'react';
const OceanicLayoutCenterOceanMap_02:  React.FC = () => {
  const mapRef = React.useRef<any>(null);
  const markerLayerRef = React.useRef<any>(null);
  const sstLayerRef = React.useRef<any>(null);
  const currentArrowsRef = React.useRef<any[]>([]);
  const coordsRef = React.useRef<{ lat: number; lon: number }>({ lat: 40.0, lon: -40.0 });

  const [oceanData, setOceanData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [showSST, setShowSST] = React.useState(true);
  const [showCurrents, setShowCurrents] = React.useState(true);
  const [showWaves, setShowWaves] = React.useState(false);
  const [showWarnings, setShowWarnings] = React.useState(false);
  const [selectedRegion, setSelectedRegion] = React.useState('North Atlantic');
  const [legendVisible, setLegendVisible] = React.useState(true);

  const regions: Record<string, { lat: number; lon: number }> = {
    'North Atlantic': { lat: 40.0, lon: -40.0 },
    'Gulf Stream': { lat: 35.0, lon: -65.0 },
    'Equatorial Pacific': { lat: 0.0, lon: -150.0 },
    'South Atlantic': { lat: -30.0, lon: -20.0 },
    'Indian Ocean': { lat: -20.0, lon: 75.0 },
    'North Pacific': { lat: 40.0, lon: 160.0 },
    'Mediterranean Sea': { lat: 35.0, lon: 18.0 },
    'Caribbean Sea': { lat: 15.0, lon: -75.0 },
    'Bering Sea': { lat: 55.0, lon: -175.0 },
    'Coral Sea': { lat: -15.0, lon: 150.0 }
  };

  const fetchOceanData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`API returned ${res.status}`);
      const data = await res.json();
      setOceanData(data);
    } catch (e: any) {
      setError(e?.message || 'Failed to fetch ocean data');
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const region = regions[selectedRegion];
    if (region) {
      coordsRef.current = { lat: region.lat, lon: region.lon };
      fetchOceanData(region.lat, region.lon);
    }
  }, [selectedRegion, fetchOceanData]);

  const initMap = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat, lon } = coordsRef.current;
    const map = L.map(node, {
      zoomControl: true,
      scrollWheelZoom: true,
      minZoom: 2,
      maxZoom: 10
    }).setView([lat, lon], 4);
    map.setMaxBounds([[-85, -180], [85, 180]]);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      zIndex: 100
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
  }, []);

  React.useEffect(() => {
    if (!mapRef.current || !oceanData?.owm_api_key) return;
    if (sstLayerRef.current) {
      mapRef.current.removeLayer(sstLayerRef.current);
      sstLayerRef.current = null;
    }
    if (showSST && oceanData.owm_api_key) {
      const sstLayer = L.tileLayer(
        `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${oceanData.owm_api_key}`,
        { opacity: 0.65, zIndex: 200, attribution: '©OpenWeatherMap' }
      ).addTo(mapRef.current);
      sstLayerRef.current = sstLayer;
    }
  }, [showSST, oceanData]);

  React.useEffect(() => {
    if (!mapRef.current || !markerLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    currentArrowsRef.current.forEach(a => { try { mapRef.current?.removeLayer(a); } catch {} });
    currentArrowsRef.current = [];

    const vectors = Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : [];
    if (showCurrents && vectors.length > 0) {
      vectors.forEach((v: any) => {
        if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
        const dirRad = ((v.direction_deg || 0) * Math.PI) / 180;
        const speedScale = Math.max(0.5, Math.min(4, (v.speed_kt || 0) * 0.8));
        const dLat = Math.cos(dirRad) * speedScale;
        const dLon = Math.sin(dirRad) * speedScale / Math.cos(v.lat * Math.PI / 180);
        const arrow = L.polyline(
          [[v.lat, v.lon], [v.lat + dLat, v.lon + dLon]],
          { color: '#38bdf8', weight: 3, opacity: 0.85, dashArray: '6 4' }
        ).addTo(mapRef.current!);
        arrow.bindPopup(`<b>Current</b><br>Speed: ${(v.speed_kt || 0).toFixed(1)} kt<br>Dir: ${Math.round(v.direction_deg || 0)}°`);
        currentArrowsRef.current.push(arrow);
      });
    }

    if (showWaves && oceanData?.wave_height) {
      const waveMarker = L.circleMarker([coordsRef.current.lat, coordsRef.current.lon], {
        radius: 12, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.3, weight: 2
      }).addTo(markerLayerRef.current);
      waveMarker.bindPopup(`<b>Wave Height</b><br>${(oceanData.wave_height || 0).toFixed(1)} m<br>Period: ${(oceanData.wave_period || 0).toFixed(1)} s`);
    }

    if (showWarnings && Array.isArray(oceanData?.warnings)) {
      oceanData.warnings.forEach((w: any) => {
        if (typeof w.lat === 'number' && typeof w.lon === 'number') {
          const marker = L.circleMarker([w.lat, w.lon], {
            radius: 10, color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.4, weight: 2
          }).addTo(markerLayerRef.current);
          marker.bindPopup(`<b>⚠ Marine Warning</b><br>${w.type || 'Warning'}<br>${w.description || ''}`);
        }
      });
    }
  }, [oceanData, showCurrents, showWaves, showWarnings]);

  const compassLabel = (deg: number): string => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  const statCards = [
    { label: 'Sea Surface Temp', value: oceanData?.sea_surface_temp != null ? `${Number(oceanData.sea_surface_temp).toFixed(1)}°F` : '--', icon: '🌡️' },
    { label: 'Wave Height', value: oceanData?.wave_height != null ? `${Number(oceanData.wave_height).toFixed(1)} m` : '--', icon: '🌊' },
    { label: 'Wave Period', value: oceanData?.wave_period != null ? `${Number(oceanData.wave_period).toFixed(1)} s` : '--', icon: '⏱️' },
    { label: 'Swell Height', value: oceanData?.swell_height != null ? `${Number(oceanData.swell_height).toFixed(1)} m` : '--', icon: '📐' },
    { label: 'Swell Direction', value: oceanData?.swell_direction_label || (oceanData?.swell_direction != null ? compassLabel(Number(oceanData.swell_direction)) : '--'), icon: '🧭' },
    { label: 'Current Speed', value: oceanData?.current_speed != null ? `${Number(oceanData.current_speed).toFixed(1)} kt` : '--', icon: '💨' },
    { label: 'Current Dir', value: oceanData?.current_direction != null ? `${compassLabel(Number(oceanData.current_direction))} (${Math.round(Number(oceanData.current_direction))}°)` : '--', icon: '➡️' },
    { label: 'Water Temp', value: oceanData?.water_temp != null ? `${Number(oceanData.water_temp).toFixed(1)}°F` : '--', icon: '🌡️' }
  ];

  const toggleBtnStyle = (active: boolean): React.CSSProperties => ({
    padding: '6px 14px',
    borderRadius: '6px',
    border: active ? '1px solid #38bdf8' : '1px solid #334155',
    background: active ? 'rgba(56,189,248,0.15)' : 'rgba(30,41,59,0.6)',
    color: active ? '#38bdf8' : '#94a3b8',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
    transition: 'all 0.2s'
  });

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', background: 'rgba(15,23,42,0.8)', borderRadius: '8px', border: '1px solid #1e293b' }}>
        <span style={{ color: '#e2e8f0', fontWeight: 700, fontSize: '14px', marginRight: '0.5rem' }}>🌍 Oceanic Intelligence</span>
        <select
          value={selectedRegion}
          onChange={(e) => setSelectedRegion(e.target.value)}
          style={{ padding: '6px 12px', borderRadius: '6px', background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', fontSize: '13px', cursor: 'pointer' }}
        >
          {Object.keys(regions).map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <div style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto', flexWrap: 'wrap' }}>
          <button style={toggleBtnStyle(showSST)} onClick={() => setShowSST(prev => !prev)}>SST</button>
          <button style={toggleBtnStyle(showCurrents)} onClick={() => setShowCurrents(prev => !prev)}>Currents</button>
          <button style={toggleBtnStyle(showWaves)} onClick={() => setShowWaves(prev => !prev)}>Waves</button>
          <button style={toggleBtnStyle(showWarnings)} onClick={() => setShowWarnings(prev => !prev)}>Warnings</button>
        </div>
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {(Array.isArray(statCards) ? statCards : []).map((card, i) => (
          <div key={i} style={{ flex: '1 1 140px', minWidth: '130px', background: 'rgba(15,23,42,0.9)', borderRadius: '8px', padding: '10px 12px', border: '1px solid #1e293b' }}>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '4px' }}>{card.icon} {card.label}</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#e2e8f0' }}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Map Container */}
      <div style={{ position: 'relative', borderRadius: '10px', overflow: 'hidden', border: '1px solid #1e293b' }}>
        {loading && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15,23,42,0.85)' }}>
            <div style={{ textAlign: 'center', color: '#94a3b8' }}>
              <div style={{ fontSize: '24px', marginBottom: '8px' }}>🔄</div>
              <div style={{ fontSize: '13px' }}>Loading ocean intelligence...</div>
            </div>
          </div>
        )}
        {error && !loading && (
          <div style={{ position: 'absolute', top: '10px', left: '10px', right: '10px', zIndex: 1000, background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', borderRadius: '6px', padding: '8px 12px', color: '#fca5a5', fontSize: '12px' }}>
            ⚠ {error} — showing base map only
          </div>
        )}
        <div ref={initMap} style={{ height: '520px', width: '100%', maxHeight: '70vh' }} />

        {/* Map Legend */}
        {legendVisible && (
          <div style={{ position: 'absolute', bottom: '16px', left: '16px', zIndex: 1000, background: 'rgba(15,23,42,0.92)', borderRadius: '8px', padding: '10px 14px', border: '1px solid #334155', pointerEvents: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span style={{ color: '#e2e8f0', fontSize: '11px', fontWeight: 700 }}>LEGEND</span>
              <button onClick={() => setLegendVisible(false)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '14px', padding: '0 2px' }}>×</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px' }}>
              {showSST && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ width: '40px', height: '8px', borderRadius: '2px', background: 'linear-gradient(to right, #3b82f6, #22d3ee, #facc15, #f97316, #ef4444)' }} />
                  <span style={{ color: '#94a3b8' }}>SST (-10°F → 90°F)</span>
                </div>
              )}
              {showCurrents && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ width: '20px', height: '2px', background: '#38bdf8', borderTop: '2px dashed #38bdf8' }} />
                  <span style={{ color: '#94a3b8' }}>Ocean Current (kt)</span>
                </div>
              )}
              {showWaves && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', border: '2px solid #06b6d4', background: 'rgba(6,182,212,0.3)' }} />
                  <span style={{ color: '#94a3b8' }}>Wave Measurement</span>
                </div>
              )}
              {showWarnings && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', border: '2px solid #ef4444', background: 'rgba(239,68,68,0.3)' }} />
                  <span style={{ color: '#94a3b8' }}>Marine Warning</span>
                </div>
              )}
            </div>
          </div>
        )}
        {!legendVisible && (
          <button
            onClick={() => setLegendVisible(true)}
            style={{ position: 'absolute', bottom: '16px', left: '16px', zIndex: 1000, background: 'rgba(15,23,42,0.9)', border: '1px solid #334155', borderRadius: '6px', color: '#94a3b8', fontSize: '11px', padding: '4px 10px', cursor: 'pointer' }}
          >
            Show Legend
          </button>
        )}
      </div>

      {/* Persona Analysis */}
      {oceanData?.persona_analysis && (
        <div style={{ background: 'rgba(15,23,42,0.9)', borderRadius: '8px', padding: '14px 16px', border: '1px solid #1e293b' }}>
          <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700, marginBottom: '6px' }}>🧜 Marin Kai — Ocean Briefing</div>
          <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {String(oceanData.persona_analysis).replace(/\*\*(.*?)\*\*/g, '$1').replace(/\*(.*?)\*/g, '$1').replace(/^#{1,6}\s+/gm, '')}
          </div>
        </div>
      )}

      {/* 7-Day Marine Forecast */}
      {Array.isArray(oceanData?.daily_forecast) && oceanData.daily_forecast.length > 0 && (
        <div style={{ background: 'rgba(15,23,42,0.9)', borderRadius: '8px', padding: '14px 16px', border: '1px solid #1e293b' }}>
          <div style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 700, marginBottom: '10px' }}>7-Day Marine Forecast</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {(Array.isArray(oceanData.daily_forecast) ? oceanData.daily_forecast : []).slice(0, 7).map((day: any, i: number) => (
              <div key={i} style={{ flex: '1 1 120px', minWidth: '120px', background: 'rgba(30,41,59,0.7)', borderRadius: '8px', padding: '10px', border: '1px solid #334155', textAlign: 'center' }}>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '4px', fontWeight: 600 }}>{day.date || `Day ${i + 1}`}</div>
                <div style={{ fontSize: '18px', color: '#38bdf8', fontWeight: 700 }}>{day.wave_height_ft != null ? `${Number(day.wave_height_ft).toFixed(1)} ft` : '--'}</div>
                <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>Wave Height</div>
                <div style={{ marginTop: '6px', fontSize: '11px', color: '#cbd5e1' }}>
                  <div>Period: {day.wave_period_s != null ? `${Number(day.wave_period_s).toFixed(0)}s` : '--'}</div>
                  <div>Wind: {day.wind_speed_mph != null ? `${Number(day.wind_speed_mph).toFixed(0)} mph` : '--'}</div>
                  <div>Vis: {day.visibility_mi != null ? `${Number(day.visibility_mi).toFixed(1)} mi` : '--'}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default OceanicLayoutCenterOceanMap_02;