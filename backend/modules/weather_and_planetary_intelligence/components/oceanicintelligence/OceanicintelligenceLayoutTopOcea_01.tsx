import React, { useCallback, useEffect, useRef, useState } from 'react';



const OceanicintelligenceLayoutTopOcea_01:  React.FC = () => {
  const OCEAN_REGIONS = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 }
  ];

  const [region, setRegion] = useState(OCEAN_REGIONS[0]);
  const [oceanData, setOceanData] = useState<any>(null);
  const [forecast, setForecast] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSST, setShowSST] = useState(true);
  const [showCurrents, setShowCurrents] = useState(true);

  const mapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const vectorLayerRef = useRef<any>(null);
  const sstLayerRef = useRef<any>(null);
  const coordsRef = useRef({ lat: 40.0, lon: -40.0 });

  const fetchOceanData = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOceanData(data);
      setForecast(Array.isArray(data?.daily_forecast) ? data.daily_forecast : []);
    } catch (e: any) {
      setError(e.message || 'Marine telemetry unavailable');
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      if (loading) {
        setLoading(false);
        setError('Marine telemetry timed out — retry or select another region.');
      }
    }, 10000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!region) return;
    coordsRef.current = { lat: region.lat, lon: region.lon };
    fetchOceanData(region.lat, region.lon);
  }, [region, fetchOceanData]);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat, lon } = coordsRef.current;
    const m = L?.map(node, { minZoom: 2, maxZoom: 8, worldCopyJump: true }).setView([lat, lon], 3);
    m.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      zIndex: 100, opacity: 1.0, attribution: '©CartoDB'
    }).addTo(m);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png', {
      zIndex: 500, opacity: 1.0
    }).addTo(m);
    markerLayerRef.current = L.layerGroup().addTo(m);
    vectorLayerRef.current = L.layerGroup().addTo(m);
    mapRef.current = m;
    setTimeout(() => m.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    if (mapRef.current && region) {
      mapRef.current.setView([region.lat, region.lon], 3);
      mapRef.current.invalidateSize();
    }
  }, [region]);

  useEffect(() => {
    if (!mapRef.current || !oceanData?.owm_api_key) return;
    const owmKey = oceanData.owm_api_key;
    sstLayerRef.current = L.tileLayer(
      `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${owmKey}`,
      { opacity: 0.65, zIndex: 200 }
    );
    if (showSST) sstLayerRef.current.addTo(mapRef.current);
  }, [oceanData]);

  useEffect(() => {
    if (!mapRef.current || !sstLayerRef.current) return;
    if (showSST) sstLayerRef.current.addTo(mapRef.current);
    else mapRef.current.removeLayer(sstLayerRef.current);
  }, [showSST]);

  useEffect(() => {
    if (!mapRef.current || !vectorLayerRef.current) return;
    vectorLayerRef.current.clearLayers();
    if (!showCurrents) return;
    const vectors = Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : [];
    vectors?.forEach((v: any) => {
      const rad = ((v.direction_deg || 0) - 90) * Math.PI / 180;
      const len = 0.8 + (v.speed_kt || 0) * 1.2;
      const endLat = v.lat + Math.sin(-rad) * len * 0.6;
      const endLon = v.lon + Math.cos(rad) * len;
      L.polyline([[v.lat, v.lon], [endLat, endLon]], {
        color: '#22d3ee', weight: Math.max(1.5, (v.speed_kt || 0) * 2), opacity: 0.85
      }).bindPopup(`${typeof v.speed_kt === 'number' ? v.speed_kt.toFixed(2) : '--'} kt @ ${Math.round(v.direction_deg || 0)}°`).addTo(vectorLayerRef.current);
    });
  }, [oceanData, showCurrents]);

  const handleRegionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = OCEAN_REGIONS?.find(r => r.name === e.target.value);
    if (selected) {
      coordsRef.current = { lat: selected.lat, lon: selected.lon };
      setRegion(selected);
    }
  };

  const statCard = (label: string, value: string, icon: React.ReactNode, sub?: string) => (
    <div style={{ flex: '1 1 160px', minWidth: '160px', background: 'rgba(15,23,42,0.8)', borderRadius: '12px', padding: '1rem', border: '1px solid rgba(51,65,85,0.5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <span style={{ color: '#94a3b8' }}>{icon}</span>
        <span style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      </div>
      <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#f1f5f9' }}>{value}</div>
      {sub && <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem' }}>{sub}</div>}
    </div>
  );

  if (loading) {
    return (
      <div className="w-full min-h-screen overflow-y-auto" style={{ background: '#0f172a', padding: '2rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '400px', gap: '1rem' }}>
          <RefreshCw size={32} style={{ color: '#22d3ee', animation: 'spin 1s linear infinite' }} />
          <p style={{ color: '#94a3b8', fontSize: '1rem' }}>Loading Oceanic Intelligence...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen overflow-y-auto" style={{ background: '#0f172a', padding: '1.5rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#f1f5f9', margin: 0 }}>Ocean Conditions Dashboard</h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '0.25rem 0 0' }}>Real-time marine telemetry for {region.name}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <select
            value={region.name}
            onChange={handleRegionChange}
            style={{ background: '#1e293b', color: '#f1f5f9', border: '1px solid #334155', borderRadius: '8px', padding: '0.5rem 1rem', fontSize: '0.875rem', cursor: 'pointer' }}
          >
            {(Array.isArray(OCEAN_REGIONS) ? OCEAN_REGIONS : []).map(r => (
              <option key={r.name} value={r.name}>{r.name}</option>
            ))}
          </select>
          <button
            onClick={() => { coordsRef.current = { lat: region.lat, lon: region.lon }; fetchOceanData(region.lat, region.lon); }}
            style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px', padding: '0.5rem', cursor: 'pointer', color: '#22d3ee' }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{error}</span>
          <button onClick={() => fetchOceanData(region.lat, region.lon)} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', padding: '0.4rem 0.8rem', cursor: 'pointer', fontSize: '0.8rem' }}>Retry</button>
        </div>
      )}

      {/* Stat Cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem' }}>
        {statCard('Sea Surface Temp', typeof oceanData?.sea_surface_temp === 'number' ? `${oceanData.sea_surface_temp.toFixed(1)}°F` : '--', <Thermometer size={16} />, 'Surface temperature')}
        {statCard('Wave Height', typeof oceanData?.wave_height === 'number' ? `${oceanData.wave_height.toFixed(1)} m` : '--', <Waves size={16} />, typeof oceanData?.wave_period === 'number' ? `Period: ${oceanData.wave_period.toFixed(1)}s` : undefined)}
        {statCard('Swell Height', typeof oceanData?.swell_height === 'number' ? `${oceanData.swell_height.toFixed(1)} m` : '--', <Activity size={16} />, oceanData?.swell_direction_label ? `Direction: ${oceanData.swell_direction_label}` : undefined)}
        {statCard('Current Speed', typeof oceanData?.current_speed === 'number' ? `${oceanData.current_speed.toFixed(2)} kt` : '--', <Wind size={16} />, typeof oceanData?.current_direction === 'number' ? `Dir: ${Math.round(oceanData.current_direction)}°` : undefined)}
        {statCard('Coordinates', `${region.lat.toFixed(1)}°, ${region.lon.toFixed(1)}°`, <Compass size={16} />, region.name)}
      </div>

      {/* Map Controls */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <button
          onClick={() => setShowSST(p => !p)}
          style={{
            background: showSST ? 'rgba(34,211,238,0.15)' : '#1e293b',
            border: `1px solid ${showSST ? '#22d3ee' : '#334155'}`,
            borderRadius: '6px', padding: '0.4rem 0.8rem', cursor: 'pointer',
            color: showSST ? '#22d3ee' : '#94a3b8', fontSize: '0.8rem', fontWeight: 600
          }}
        >
          SST {showSST ? 'ON' : 'OFF'}
        </button>
        <button
          onClick={() => setShowCurrents(p => !p)}
          style={{
            background: showCurrents ? 'rgba(34,211,238,0.15)' : '#1e293b',
            border: `1px solid ${showCurrents ? '#22d3ee' : '#334155'}`,
            borderRadius: '6px', padding: '0.4rem 0.8rem', cursor: 'pointer',
            color: showCurrents ? '#22d3ee' : '#94a3b8', fontSize: '0.8rem', fontWeight: 600
          }}
        >
          Currents {showCurrents ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Map */}
      <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh', borderRadius: '12px', overflow: 'hidden', border: '1px solid #1e293b', marginBottom: '1rem' }} />

      {/* SST Legend */}
      {showSST && (
        <div style={{ position: 'relative', marginTop: '-3rem', marginLeft: 'auto', marginRight: '1rem', width: 'fit-content', pointerEvents: 'none', zIndex: 1000, background: 'rgba(15,23,42,0.9)', borderRadius: '8px', padding: '0.5rem 0.75rem', border: '1px solid #334155' }}>
          <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Sea Surface Temperature</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <div style={{ width: '60px', height: '10px', borderRadius: '3px', background: 'linear-gradient(to right, #3b82f6, #22d3ee, #fbbf24, #ef4444)' }} />
            <span style={{ fontSize: '0.65rem', color: '#cbd5e1' }}>32°F → 86°F</span>
          </div>
        </div>
      )}

      {/* Current Data Unavailable Overlay */}
      {(!Array.isArray(oceanData?.current_vectors) || oceanData.current_vectors.length === 0) && showCurrents && (
        <div style={{ background: 'rgba(100,116,139,0.1)', border: '1px solid #334155', borderRadius: '8px', padding: '0.5rem 1rem', marginBottom: '1rem', color: '#94a3b8', fontSize: '0.8rem' }}>
          Current vector data unavailable for this region
        </div>
      )}

      {/* Persona Briefing */}
      {oceanData?.briefing && (
        <div style={{ background: 'rgba(30,41,59,0.6)', border: '1px solid #334155', borderRadius: '12px', padding: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <Droplets size={16} style={{ color: '#22d3ee' }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#22d3ee' }}>Marin Kai — Ocean Briefing</span>
          </div>
          <p style={{ fontSize: '0.85rem', color: '#cbd5e1', lineHeight: 1.6, margin: 0 }}>{oceanData.briefing}</p>
        </div>
      )}

      {/* 7-Day Marine Forecast */}
      <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#f1f5f9', margin: '0 0 0.75rem' }}>7-Day Marine Forecast</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.5rem' }}>
        {(Array.isArray(forecast) ? forecast : []).slice(0, 7).map((day: any, idx: number) => (
          <div key={idx} style={{ flex: '1 1 120px', minWidth: '120px', background: 'rgba(15,23,42,0.8)', borderRadius: '10px', padding: '0.75rem', border: '1px solid rgba(51,65,85,0.5)', textAlign: 'center' }}>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.5rem', fontWeight: 600 }}>
              {day.date || day.day || `Day ${idx + 1}`}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.75rem', color: '#cbd5e1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Wave</span>
                <span>{typeof day.wave_height_ft === 'number' ? `${day.wave_height_ft.toFixed(1)} ft` : typeof day.wave_height_m === 'number' ? `${day.wave_height_m.toFixed(1)} m` : '--'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Period</span>
                <span>{typeof day.wave_period_s === 'number' ? `${day.wave_period_s.toFixed(0)}s` : '--'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Wind</span>
                <span>{typeof day.wind_speed_mph === 'number' ? `${Math.round(day.wind_speed_mph)} mph` : '--'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Vis</span>
                <span>{typeof day.visibility_mi === 'number' ? `${day.visibility_mi.toFixed(1)} mi` : '--'}</span>
              </div>
              {typeof day.swell_direction_deg === 'number' && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Swell</span>
                  <span>{Math.round(day.swell_direction_deg)}°</span>
                </div>
              )}
            </div>
          </div>
        ))}
        {(!Array.isArray(forecast) || forecast.length === 0) && (
          <div style={{ flex: '1 1 100%', textAlign: 'center', color: '#64748b', padding: '1rem', fontSize: '0.85rem' }}>
            No forecast data available for this region
          </div>
        )}
      </div>

      {/* Tide Prediction Section */}
      <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#f1f5f9', margin: '0 0 0.75rem' }}>Tide Prediction — Next 7 Days</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {(Array.isArray(forecast) ? forecast : []).slice(0, 7).map((day: any, idx: number) => (
          <div key={`tide-${idx}`} style={{ flex: '1 1 120px', minWidth: '120px', background: 'rgba(15,23,42,0.8)', borderRadius: '10px', padding: '0.75rem', border: '1px solid rgba(51,65,85,0.5)' }}>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.5rem', fontWeight: 600, textAlign: 'center' }}>
              {day.date || day.day || `Day ${idx + 1}`}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.7rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span style={{ color: '#64748b' }}>High</span>
                <span>{day.high_tide || '--'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span style={{ color: '#64748b' }}>Low</span>
                <span>{day.low_tide || '--'}</span>
              </div>
              {typeof day.tide_height_ft === 'number' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                  <span style={{ color: '#64748b' }}>Range</span>
                  <span>{day.tide_height_ft.toFixed(1)} ft</span>
                </div>
              )}
            </div>
          </div>
        ))}
        {(!Array.isArray(forecast) || forecast.length === 0) && (
          <div style={{ flex: '1 1 100%', textAlign: 'center', color: '#64748b', padding: '1rem', fontSize: '0.85rem' }}>
            Tide data unavailable — select a coastal region
          </div>
        )}
      </div>

      {/* Spin animation for refresh icon */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};
export default OceanicintelligenceLayoutTopOcea_01;