import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OpenWeatherMap } from 'lucide-react';



const GlobalrealtimemapLayerTogglesOce_04:  React.FC = () => {
  const [showSST, setShowSST] = useState(false);
  const [showCurrents, setShowCurrents] = useState(false);
  const [showWaves, setShowWaves] = useState(false);
  const [oceanData, setOceanData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState('North Atlantic');
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const mapRef = useRef<any>(null);
  const sstLayerRef = useRef<any>(null);
  const currentMarkersRef = useRef<any>(null);
  const waveMarkersRef = useRef<any>(null);
  const coordsRef = useRef<{ lat: number; lon: number }>({ lat: 40.0, lon: -40.0 });

  const REGIONS: Record<string, { lat: number; lon: number }> = {
    'North Atlantic': { lat: 40.0, lon: -40.0 },
    'Gulf Stream': { lat: 35.0, lon: -65.0 },
    'Equatorial Pacific': { lat: 0.0, lon: -150.0 },
    'South Atlantic': { lat: -30.0, lon: -20.0 },
    'Indian Ocean': { lat: -20.0, lon: 75.0 },
    'North Pacific': { lat: 40.0, lon: 160.0 },
    'Southern Ocean': { lat: -55.0, lon: 20.0 },
    'Arctic Ocean': { lat: 75.0, lon: 0.0 },
  };

  const fetchOceanData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const d = await res.json();
        setOceanData(d);
        setLastUpdated(new Date().toLocaleTimeString());
      } else {
        setError('Live ocean data temporarily unavailable');
        setOceanData({});
      }
    } catch (e) {
      setError('Network error — retry available');
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(false);
      setError('Data acquisition timed out — tap Retry.');
    }, 10000);
    fetchOceanData(coordsRef.current.lat, coordsRef.current.lon);
    const id = setInterval(() => fetchOceanData(coordsRef.current.lat, coordsRef.current.lon), 300000);
    return () => { clearTimeout(t); clearInterval(id); };
  }, [fetchOceanData]);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat, lon } = coordsRef.current;
    const map = L?.map(node, { zoomControl: true, scrollWheelZoom: false, minZoom: 2, maxZoom: 8 }).setView([lat, lon], 3);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB', zIndex: 100
    }).addTo(map);
    L.tileLayer('https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=', {
      opacity: 0.65, zIndex: 200
    });
    currentMarkersRef.current = L.layerGroup().addTo(map);
    waveMarkersRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
  }, []);

  useEffect(() => {
    if (!mapRef.current || !oceanData?.owm_api_key) return;
    if (sstLayerRef.current && mapRef.current.hasLayer(sstLayerRef.current)) {
      mapRef.current.removeLayer(sstLayerRef.current);
    }
    const owmKey = oceanData.owm_api_key;
    const layer = L.tileLayer(
      `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${owmKey}`,
      { opacity: 0.65, zIndex: 200, attribution: '©OpenWeatherMap' }
    );
    sstLayerRef.current = layer;
    if (showSST) layer.addTo(mapRef.current);
  }, [oceanData, showSST]);

  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showCurrents) return;
    const vectors = Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : [];
    vectors?.forEach((v: any) => {
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      const dir = typeof v.direction_deg === 'number' ? v.direction_deg : 0;
      const spd = typeof v.speed_kt === 'number' ? v.speed_kt : 0;
      const len = Math.max(1.5, Math.min(5, spd * 0.8));
      const rad = (dir * Math.PI) / 180;
      const endLat = v.lat + len * Math.cos(rad);
      const endLon = v.lon + len * Math.sin(rad) / Math.cos(v.lat * Math.PI / 180);
      L.polyline([[v.lat, v.lon], [endLat, endLon]], {
        color: '#38bdf8', weight: 2.5, opacity: 0.85, arrowHead: true
      }).bindPopup(`<b>Current</b><br/>Speed: ${spd.toFixed(1)} kt<br/>Direction: ${dir.toFixed(0)}°`).addTo(layer);
      L.circleMarker([v.lat, v.lon], {
        radius: 4, color: '#38bdf8', fillColor: '#0ea5e9', fillOpacity: 0.7, weight: 1
      }).bindPopup(`<b>Ocean Current</b><br/>${spd.toFixed(1)} kt @ ${dir.toFixed(0)}°`).addTo(layer);
    });
    console.log('[Oceanic] current vectors plotted:', vectors.length);
  }, [oceanData, showCurrents]);

  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showWaves) return;
    const forecasts = Array.isArray(oceanData?.daily_forecast) ? oceanData.daily_forecast : [];
    forecasts.slice(0, 7).forEach((day: any, idx: number) => {
      const baseLat = coordsRef.current.lat + (idx - 3) * 3;
      const baseLon = coordsRef.current.lon + (idx - 3) * 4;
      const wh = typeof day.wave_height_ft === 'number' ? day.wave_height_ft : 0;
      const color = wh > 8 ? '#ef4444' : wh > 4 ? '#f97316' : '#22d3ee';
      L.circleMarker([baseLat, baseLon], {
        radius: Math.max(6, Math.min(18, wh * 2)),
        color, fillColor: color, fillOpacity: 0.5, weight: 1.5
      }).bindPopup(`<b>${day.date || 'Day ' + (idx + 1)}</b><br/>Wave Height: ${wh.toFixed(1)} ft<br/>Period: ${typeof day.wave_period_s === 'number' ? day.wave_period_s.toFixed(1) + 's' : 'N/A'}<br/>Wind: ${typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph.toFixed(0) + ' mph' : 'N/A'}`).addTo(layer);
    });
    console.log('[Oceanic] wave markers plotted:', forecasts.length);
  }, [oceanData, showWaves]);

  const handleRegionChange = (region: string) => {
    setSelectedRegion(region);
    const r = REGIONS[region];
    if (r) {
      coordsRef.current = { lat: r.lat, lon: r.lon };
      if (mapRef.current) mapRef.current.setView([r.lat, r.lon], 4);
      fetchOceanData(r.lat, r.lon);
    }
  };

  const toggleSST = () => {
    setShowSST(prev => {
      const next = !prev;
      if (mapRef.current && sstLayerRef.current) {
        next ? sstLayerRef.current.addTo(mapRef.current) : mapRef.current.removeLayer(sstLayerRef.current);
      }
      return next;
    });
  };

  const toggleCurrents = () => {
    setShowCurrents(prev => {
      if (mapRef.current && currentMarkersRef.current) {
        next ? mapRef.current.addLayer(currentMarkersRef.current) : mapRef.current.removeLayer(currentMarkersRef.current);
      }
      return next;
    });
  };

  const toggleWaves = () => {
    setShowWaves(prev => {
      if (mapRef.current && waveMarkersRef.current) {
        next ? mapRef.current.addLayer(waveMarkersRef.current) : mapRef.current.removeLayer(waveMarkersRef.current);
      }
      return next;
    });
  };

  const sstVal = typeof oceanData?.sea_surface_temp === 'number' ? oceanData.sea_surface_temp : null;
  const waveHt = typeof oceanData?.wave_height === 'number' ? oceanData.wave_height : null;
  const swellHt = typeof oceanData?.swell_height === 'number' ? oceanData.swell_height : null;
  const swellDir = typeof oceanData?.swell_direction_label === 'string' ? oceanData.swell_direction_label : 'N/A';
  const curSpd = typeof oceanData?.current_speed === 'number' ? oceanData.current_speed : null;
  const curDir = typeof oceanData?.current_direction === 'number' ? oceanData.current_direction : null;
  const wavePer = typeof oceanData?.wave_period === 'number' ? oceanData.wave_period : null;

  return (
    <div className="w-full" style={{ minHeight: '100vh', overflowY: 'auto', background: '#0f172a' }}>
      {/* Header */}
      <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #1e293b' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Globe2 size={22} style={{ color: '#38bdf8' }} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>Ocean Layer Controls</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <select
              value={selectedRegion}
              onChange={(e) => handleRegionChange(e.target.value)}
              style={{ background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: 6, padding: '0.4rem 0.75rem', fontSize: '0.85rem', cursor: 'pointer' }}
            >
              {Object.keys(REGIONS).map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <button onClick={() => fetchOceanData(coordsRef.current.lat, coordsRef.current.lon)} style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155', borderRadius: 6, padding: '0.4rem 0.6rem', cursor: 'pointer' }}>
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
        {lastUpdated && <p style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem' }}>Last updated: {lastUpdated}</p>}
      </div>

      {/* Error Banner */}
      {error && (
        <div style={{ margin: '0.75rem 1.5rem', padding: '0.6rem 1rem', background: '#7f1d1d', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{error}</span>
          <button onClick={() => fetchOceanData(coordsRef.current.lat, coordsRef.current.lon)} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: 4, padding: '0.3rem 0.7rem', cursor: 'pointer', fontSize: '0.8rem' }}>Retry</button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div style={{ margin: '0.75rem 1.5rem', padding: '0.6rem 1rem', background: '#1e293b', borderRadius: 8, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Loader2 size={16} style={{ color: '#38bdf8', animation: 'spin 1s linear infinite' }} />
          <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Acquiring ocean telemetry...</span>
        </div>
      )}

      {/* Stat Cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', padding: '0.75rem 1.5rem' }}>
        {[
          { label: 'Sea Surface Temp', value: sstVal !== null ? `${sstVal.toFixed(1)}°F` : '--', icon: <Activity size={16} />, color: '#f97316' },
          { label: 'Wave Height', value: waveHt !== null ? `${waveHt.toFixed(1)} m` : '--', icon: <Waves size={16} />, color: '#22d3ee' },
          { label: 'Swell Height', value: swellHt !== null ? `${swellHt.toFixed(1)} m` : '--', icon: <Waves size={16} />, color: '#06b6d4' },
          { label: 'Swell Direction', value: swellDir, icon: <Navigation2 size={16} />, color: '#8b5cf6' },
          { label: 'Current Speed', value: curSpd !== null ? `${curSpd.toFixed(1)} kt` : '--', icon: <Wind size={16} />, color: '#38bdf8' },
          { label: 'Current Direction', value: curDir !== null ? `${curDir.toFixed(0)}°` : '--', icon: <Compass size={16} />, color: '#10b981' },
          { label: 'Wave Period', value: wavePer !== null ? `${wavePer.toFixed(1)}s` : '--', icon: <Timer size={16} />, color: '#f59e0b' },
        ].map((card, i) => (
          <div key={i} style={{ flex: '1 1 140px', minWidth: 140, background: '#1e293b', borderRadius: 10, padding: '0.75rem', border: '1px solid #334155' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
              <span style={{ color: card.color }}>{card.icon}</span>
              <span style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{card.label}</span>
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f1f5f9' }}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Map Container */}
      <div style={{ position: 'relative', margin: '0 1.5rem', borderRadius: 12, overflow: 'hidden', border: '1px solid #334155' }}>
        <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />

        {/* On-Map Legend */}
        <div style={{ position: 'absolute', bottom: 12, left: 12, zIndex: 1000, pointerEvents: 'none', background: 'rgba(15,23,42,0.92)', borderRadius: 8, padding: '0.6rem 0.8rem', border: '1px solid #334155' }}>
          <p style={{ fontSize: '0.65rem', color: '#94a3b8', margin: '0 0 0.35rem 0', fontWeight: 600, textTransform: 'uppercase' }}>Ocean Layers</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f97316', display: 'inline-block' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>SST Gradient (OWM)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#38bdf8', display: 'inline-block' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>Current Vector</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#22d3ee', display: 'inline-block' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>Wave Height</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>High Wave (&gt;8ft)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Layer Toggle Buttons */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '1rem 1.5rem' }}>
        <button
          onClick={toggleSST}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.5rem 1rem', borderRadius: 8, border: '1px solid',
            borderColor: showSST ? '#f97316' : '#334155',
            background: showSST ? 'rgba(249,115,22,0.15)' : '#1e293b',
            color: showSST ? '#fb923c' : '#94a3b8',
            cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, transition: 'all 0.15s ease'
          }}
        >
          <Flame size={14} />
          SST Overlay
          <span style={{ fontSize: '0.65rem', background: showSST ? '#f97316' : '#475569', color: '#fff', borderRadius: 10, padding: '0.1rem 0.4rem', marginLeft: '0.25rem' }}>
            {showSST ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          onClick={toggleCurrents}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.5rem 1rem', borderRadius: 8, border: '1px solid',
            borderColor: showCurrents ? '#38bdf8' : '#334155',
            background: showCurrents ? 'rgba(56,189,248,0.15)' : '#1e293b',
            color: showCurrents ? '#38bdf8' : '#94a3b8',
            cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, transition: 'all 0.15s ease'
          }}
        >
          <Wind size={14} />
          Currents
          <span style={{ fontSize: '0.65rem', background: showCurrents ? '#38bdf8' : '#475569', color: '#fff', borderRadius: 10, padding: '0.1rem 0.4rem', marginLeft: '0.25rem' }}>
            {showCurrents ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          onClick={toggleWaves}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            padding: '0.5rem 1rem', borderRadius: 8, border: '1px solid',
            borderColor: showWaves ? '#22d3ee' : '#334155',
            background: showWaves ? 'rgba(34,211,238,0.15)' : '#1e293b',
            color: showWaves ? '#22d3ee' : '#94a3b8',
            cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, transition: 'all 0.15s ease'
          }}
        >
          <Waves size={14} />
          Wave Height
          <span style={{ fontSize: '0.65rem', background: showWaves ? '#22d3ee' : '#475569', color: '#fff', borderRadius: 10, padding: '0.1rem 0.4rem', marginLeft: '0.25rem' }}>
            {showWaves ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* 7-Day Marine Forecast Strip */}
      <div style={{ padding: '0 1.5rem 1.5rem' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#e2e8f0', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Calendar size={16} style={{ color: '#38bdf8' }} />
          7-Day Marine Forecast
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {(Array.isArray(oceanData?.daily_forecast) ? oceanData.daily_forecast : []).slice(0, 7).map((day: any, idx: number) => (
            <div key={idx} style={{ flex: '1 1 120px', minWidth: 120, background: '#1e293b', borderRadius: 10, padding: '0.7rem', border: '1px solid #334155' }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 700, color: '#e2e8f0', margin: '0 0 0.4rem 0' }}>{day.date || `Day ${idx + 1}`}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.7rem', color: '#94a3b8' }}>
                <span>🌊 {typeof day.wave_height_ft === 'number' ? day.wave_height_ft.toFixed(1) : '--'} ft</span>
                <span>⏱ {typeof day.wave_period_s === 'number' ? day.wave_period_s.toFixed(1) : '--'}s period</span>
                <span>💨 {typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph.toFixed(0) : '--'} mph wind</span>
                <span>👁 {typeof day.visibility_mi === 'number' ? day.visibility_mi.toFixed(1) : '--'} mi vis</span>
                {typeof day.temp_f === 'number' && <span>🌡 {day.temp_f.toFixed(0)}°F</span>}
              </div>
            </div>
          ))}
          {(!Array.isArray(oceanData?.daily_forecast) || oceanData.daily_forecast.length === 0) && (
            <div style={{ flex: '1 1 100%', textAlign: 'center', padding: '1.5rem', color: '#64748b', fontSize: '0.85rem' }}>
              Awaiting 7-day extended marine forecast telemetry
            </div>
          )}
        </div>
      </div>

      {/* Current Vectors Detail Table */}
      {Array.isArray(oceanData?.current_vectors) && oceanData.current_vectors.length > 0 && (
        <div style={{ padding: '0 1.5rem 1.5rem' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#e2e8f0', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Navigation2 size={16} style={{ color: '#38bdf8' }} />
            Ocean Basin Current Readings
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #334155' }}>
                  <th style={{ padding: '0.5rem', textAlign: 'left', color: '#94a3b8' }}>Basin</th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', color: '#94a3b8' }}>Lat</th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', color: '#94a3b8' }}>Lon</th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', color: '#94a3b8' }}>Speed (kt)</th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', color: '#94a3b8' }}>Direction</th>
                </tr>
              </thead>
              <tbody>
                {oceanData.current_vectors?.map((v: any, i: number) => {
                  const basins = ['North Atlantic', 'Gulf Stream', 'Equatorial Pacific', 'South Atlantic', 'Indian Ocean', 'North Pacific'];
                  return (
                    <tr key={i} style={{ borderBottom: '1px solid #1e293b' }}>
                      <td style={{ padding: '0.5rem', color: '#e2e8f0' }}>{basins[i] || `Point ${i + 1}`}</td>
                      <td style={{ padding: '0.5rem', color: '#94a3b8' }}>{typeof v.lat === 'number' ? v.lat.toFixed(1) : '--'}</td>
                      <td style={{ padding: '0.5rem', color: '#94a3b8' }}>{typeof v.lon === 'number' ? v.lon.toFixed(1) : '--'}</td>
                      <td style={{ padding: '0.5rem', color: '#38bdf8', fontWeight: 600 }}>{typeof v.speed_kt === 'number' ? v.speed_kt.toFixed(2) : '--'}</td>
                      <td style={{ padding: '0.5rem', color: '#94a3b8' }}>{typeof v.direction_deg === 'number' ? `${v.direction_deg.toFixed(0)}°` : '--'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Persona Analysis Panel */}
      {oceanData?.persona_analysis && (
        <div style={{ margin: '0 1.5rem 1.5rem', padding: '1rem', background: '#1e293b', borderRadius: 10, border: '1px solid #334155' }}>
          <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#38bdf8', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Anchor size={14} />
            Marin Kai — Oceanic Intelligence Briefing
          </h4>
          <p style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {typeof oceanData.persona_analysis === 'string' ? oceanData.persona_analysis : ''}
          </p>
        </div>
      )}
    </div>
  );
};
export default GlobalrealtimemapLayerTogglesOce_04;