import React, { useEffect, useRef, useState } from 'react';
const GlobalmapPremiumDarkThemeDefa_03:  React.FC = () => {
  const [hazards, setHazards] = useState<any>(null);
  const [weather, setWeather] = useState<any>(null);
  const [seismic, setSeismic] = useState<any>(null);
  const [space, setSpace] = useState<any>(null);
  const [ocean, setOcean] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'hazards' | 'weather' | 'seismic' | 'space' | 'ocean'>('overview');
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      fetch('/api/weather_and_planetary_intelligence/hazards/summary').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/weather_and_planetary_intelligence/weather/current?lat=40.7128&lon=-74.006').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/weather_and_planetary_intelligence/seismic/feed').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/weather_and_planetary_intelligence/space/current').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/weather_and_planetary_intelligence/ocean/current?lat=40&lon=-40').then(r => r.ok ? r.json() : null).catch(() => null)
    ]);
    setHazards(results[0].status === 'fulfilled' ? results[0].value : null);
    setWeather(results[1].status === 'fulfilled' ? results[1].value : null);
    setSeismic(results[2].status === 'fulfilled' ? results[2].value : null);
    setSpace(results[3].status === 'fulfilled' ? results[3].value : null);
    setOcean(results[4].status === 'fulfilled' ? results[4].value : null);
    const failCount = results.filter(r => r.status === 'rejected' || !r.value).length;
    if (failCount === results.length) setError('All data sources unavailable — showing offline state.');
    else if (failCount > 0) setError(`${failCount} source(s) temporarily unavailable.`);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, []);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([25, 0], 3);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM', maxZoom: 12
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 200);
    mapInstanceRef.current = map;
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    const L = (window as any).L;
    layer.clearLayers();
    if (Array.isArray(seismic?.earthquakes)) {
      seismic.earthquakes.forEach((eq: any) => {
        if (eq.lat == null || eq.lon == null) return;
        const depth = eq.depth_km ?? 0;
        const color = depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
        L.circleMarker([eq.lat, eq.lon], { radius: Math.max(4, (eq.magnitude ?? 2) * 2.5), color, fillColor: color, fillOpacity: 0.6, weight: 1 })
          .bindPopup(`<b>M${eq.magnitude?.toFixed(1)}</b> — ${eq.place ?? 'Unknown'}<br/>Depth: ${depth.toFixed(1)} km<br/>${eq.time_str ?? ''}`)
          .addTo(layer);
      });
    }
    if (Array.isArray(hazards?.volcanoes)) {
      hazards.volcanoes.forEach((v: any) => {
        if (v.lat == null || v.lon == null) return;
        const al = (v.alert_level ?? '').toLowerCase();
        if (al !== 'normal' && al !== 'background') {
          L.circleMarker([v.lat, v.lon], { radius: 8, color: '#eab308', fillColor: '#eab308', fillOpacity: 0.5, weight: 2 })
            .bindPopup(`<b>${v.name}</b><br/>Alert: ${v.alert_level}<br/>Status: ${v.status ?? 'Monitoring'}`)
            .addTo(layer);
        }
      });
    }
    if (Array.isArray(hazards?.storms)) {
      hazards.storms.forEach((s: any) => {
        if (s.lat == null || s.lon == null) return;
        L.circleMarker([s.lat, s.lon], { radius: 10, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.4, weight: 2 })
          .bindPopup(`<b>${s.name ?? 'Tropical System'}</b><br/>Category: ${s.category ?? 'Unknown'}<br/>Wind: ${s.wind_mph ?? '?'} mph`)
          .addTo(layer);
      });
    }
    if (Array.isArray(hazards?.wildfires)) {
      hazards.wildfires.forEach((w: any) => {
        if (w.lat == null || w.lon == null) return;
        L.circleMarker([w.lat, w.lon], { radius: 7, color: '#dc2626', fillColor: '#dc2626', fillOpacity: 0.5, weight: 1 })
          .bindPopup(`<b>${w.name ?? 'Fire Event'}</b><br/>Confidence: ${w.confidence ?? 'N/A'}`)
          .addTo(layer);
      });
    }
    if (Array.isArray(hazards?.floods)) {
      hazards.floods.forEach((f: any) => {
        if (f.lat == null || f.lon == null) return;
        L.circleMarker([f.lat, f.lon], { radius: 9, color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, weight: 2 })
          .bindPopup(`<b>${f.name ?? 'Flood Zone'}</b><br/>Severity: ${f.severity ?? 'Moderate'}<br/>Date: ${f.date ?? 'Recent'}`)
          .addTo(layer);
      });
    }
    if (typeof space?.aurora_oval_lat === 'number') {
      const ovalPts: [number, number][] = [];
      for (let lon = -180; lon <= 180; lon += 5) {
        let lat = space.aurora_oval_lat;
        if (lon >= 240 - 360 && lon <= 300 - 360) lat -= 3;
        ovalPts.push([lat, lon]);
      }
      for (let lon = 180; lon >= -180; lon -= 5) {
        let lat = space.aurora_oval_lat + 8;
        if (lon >= -120 && lon <= -60) lat -= 3;
        ovalPts.push([lat, lon]);
      }
      const auroraColor = space.aurora_oval_lat < 55 ? '#ef4444' : space.aurora_oval_lat < 60 ? '#f97316' : '#8b5cf6';
      L.polygon(ovalPts, { color: auroraColor, fillColor: auroraColor, fillOpacity: 0.12, weight: 2, dashArray: '6 4' }).addTo(layer);
    }
  }, [seismic, hazards, space]);

  const statCard = (label: string, value: string, description: string, accent: string) => (
    <div style={{ background: 'rgba(30,41,59,0.7)', borderRadius: 12, padding: '1rem 1.25rem', border: `1px solid ${accent}33`, flex: '1 1 180px', minWidth: 180 }}>
      <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: '1.5rem', fontWeight: 700, color: accent }}>{value}</div>
      <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: 6, lineHeight: 1.4 }}>{description}</div>
    </div>
  );

  const tabs: Array<{ key: typeof activeTab; label: string }> = [
    { key: 'overview', label: 'Overview' },
    { key: 'hazards', label: 'Hazards' },
    { key: 'weather', label: 'Weather' },
    { key: 'seismic', label: 'Seismic' },
    { key: 'space', label: 'Space Weather' },
    { key: 'ocean', label: 'Ocean' }
  ];

  const quakeCount = Array.isArray(seismic?.earthquakes) ? seismic.earthquakes.length : 0;
  const stormCount = Array.isArray(hazards?.storms) ? hazards.storms.length : 0;
  const floodCount = Array.isArray(hazards?.floods) ? hazards.floods.length : 0;
  const fireCount = Array.isArray(hazards?.wildfires) ? hazards.wildfires.length : 0;
  const volcanoActive = Array.isArray(hazards?.volcanoes) ? hazards.volcanoes.filter((v: any) => { const a = (v.alert_level ?? '').toLowerCase(); return a !== 'normal' && a !== 'background'; }).length : 0;

  return (
    <div className="w-full" style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#e2e8f0', fontFamily: "'Inter', system-ui, sans-serif", overflowY: 'auto' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0, background: 'linear-gradient(90deg, #60a5fa, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Global Intelligence Map</h1>
            <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '4px 0 0' }}>Real-time planetary monitoring — earthquakes, storms, volcanoes, ocean conditions, and space weather</p>
          </div>
          <button onClick={fetchAll} disabled={loading} style={{ background: loading ? '#334155' : '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, padding: '0.5rem 1.25rem', cursor: loading ? 'wait' : 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
            {loading ? 'Refreshing…' : '↻ Refresh All Sources'}
          </button>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.82rem', color: '#fca5a5' }}>
            ⚠ {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
          {tabs.map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)} style={{
              background: activeTab === t.key ? '#3b82f6' : 'rgba(51,65,85,0.6)',
              color: activeTab === t.key ? '#fff' : '#94a3b8',
              border: 'none', borderRadius: 8, padding: '0.45rem 1rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, transition: 'all 0.2s'
            }}>{t.label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
          {statCard('Earthquakes (7-Day)', `${quakeCount}`, `M2.5+ events detected globally this week by USGS monitoring network`, '#f97316')}
          {statCard('Active Storms', `${stormCount}`, stormCount > 0 ? `${stormCount} named tropical system(s) currently tracked worldwide` : 'No active tropical systems in any ocean basin', '#06b6d4')}
          {statCard('Volcanic Alerts', `${volcanoActive}`, volcanoActive > 0 ? `${volcanoActive} volcano(s) at elevated alert level` : 'All monitored volcanoes at normal/background status', '#eab308')}
          {statCard('Flood Events', `${floodCount}`, floodCount > 0 ? `${floodCount} active flood warning zone(s) from GDACS feed` : 'No active flood alerts from global disaster feed', '#3b82f6')}
          {statCard('Wildfire Reports', `${fireCount}`, fireCount > 0 ? `${fireCount} thermal anomaly detection(s) flagged` : 'No significant thermal anomalies detected', '#ef4444')}
          {statCard('Kp Index', typeof space?.kp_index === 'number' ? space.kp_index.toFixed(1) : '--', typeof space?.kp_index === 'number' ? `Geomagnetic activity: ${space.kp_index >= 5 ? 'Storm-level — aurora visible at mid-latitudes' : space.kp_index >= 3 ? 'Unsettled — minor aurora possible near poles' : 'Quiet — no geomagnetic disturbance expected'}` : 'Awaiting NOAA SWPC telemetry', '#a78bfa')}
        </div>

        <div ref={mapRef} style={{ height: 520, width: '100%', maxHeight: '70vh', borderRadius: 12, border: '1px solid #334155', marginBottom: '1.25rem', position: 'relative' }}>
          {!loading && !hazards && !seismic && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15,23,42,0.85)', borderRadius: 12, zIndex: 800, color: '#64748b', fontSize: '0.9rem' }}>
              Loading map tiles and data layers…
            </div>
          )}
          <div style={{ position: 'absolute', bottom: 12, left: 12, zIndex: 1000, background: 'rgba(15,23,42,0.9)', borderRadius: 8, padding: '0.6rem 0.8rem', fontSize: '0.7rem', lineHeight: 1.6, pointerEvents: 'none' }}>
            <div style={{ fontWeight: 700, marginBottom: 4, color: '#cbd5e1' }}>Map Legend</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#f97316', marginRight: 6 }} />Shallow EQ (0–30 km)</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#ef4444', marginRight: 6 }} />Intermediate EQ (30–100 km)</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#a855f7', marginRight: 6 }} />Deep EQ (&gt;100 km)</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#06b6d4', marginRight: 6 }} />Tropical Storm</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#eab308', marginRight: 6 }} />Volcanic Alert</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#3b82f6', marginRight: 6 }} />Flood Zone</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#dc2626', marginRight: 6 }} />Wildfire</div>
            <div><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#8b5cf6', marginRight: 6 }} />Aurora Oval Boundary</div>
          </div>
        </div>

        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#60a5fa' }}>Current Conditions Snapshot</h3>
              {weather ? (
                <div style={{ fontSize: '0.85rem', lineHeight: 1.8, color: '#cbd5e1' }}>
                  <div><strong style={{ color: '#e2e8f0' }}>Location:</strong> {weather.city ?? weather.location ?? 'Auto-detected'}, {weather.state ?? weather.country ?? ''}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Temperature:</strong> {typeof weather.temp === 'number' ? `${Math.round(weather.temp)}°F` : '--'} — {weather.description ?? 'Conditions data pending'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Wind:</strong> {typeof weather.wind_speed_mph === 'number' ? `${Math.round(weather.wind_speed_mph)} mph` : '--'} from {typeof weather.wind_deg === 'number' ? `${weather.wind_deg}°` : 'unknown direction'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Humidity:</strong> {typeof weather.humidity === 'number' ? `${weather.humidity}%` : '--'} relative humidity</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Confidence:</strong> {weather.confidence ?? 'N/A'} ensemble confidence across {weather.model_count ?? '?'} models</div>
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Weather data unavailable — API may be temporarily unreachable.</div>
              )}
            </div>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#a78bfa' }}>Space Weather Status</h3>
              {space ? (
                <div style={{ fontSize: '0.85rem', lineHeight: 1.8, color: '#cbd5e1' }}>
                  <div><strong style={{ color: '#e2e8f0' }}>Solar Wind Speed:</strong> {typeof space.solar_wind_speed === 'number' ? `${Math.round(space.solar_wind_speed)} km/s` : '--'} — {typeof space.solar_wind_speed === 'number' ? (space.solar_wind_speed > 600 ? 'High-speed stream — enhanced geomagnetic coupling likely' : space.solar_wind_speed > 400 ? 'Nominal solar wind flow' : 'Slow wind — quiet heliospheric conditions') : 'Sensor offline'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>IMF Bz:</strong> {typeof space.imf_bz === 'number' ? `${space.imf_bz.toFixed(1)} nT` : '--'} — {typeof space.imf_bz === 'number' ? (space.imf_bz < -5 ? 'Strong southward — substorm potential elevated' : space.imf_bz < 0 ? 'Southward component present' : 'Northward — magnetosphere shielded') : 'Awaiting magnetometer data'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Plasma Density:</strong> {typeof space.plasma_density === 'number' ? `${space.plasma_density.toFixed(1)} particles/cm³` : '--'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Radio Flux (10.7cm):</strong> {typeof space.radio_flux_sfu === 'number' ? `${Math.round(space.radio_flux_sfu)} sfu` : '--'} — ionospheric ionization indicator</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Solar Flares (24h):</strong> X:{space.solar_flares_24h?.X ?? 0} M:{space.solar_flares_24h?.M ?? 0} C:{space.solar_flares_24h?.C ?? 0}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Aurora Visibility:</strong> {typeof space.aurora_oval_lat === 'number' ? `Below ~${space.aurora_oval_lat}° latitude` : '--'}</div>
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Space weather telemetry unavailable.</div>
              )}
            </div>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#06b6d4' }}>Oceanic Conditions</h3>
              {ocean ? (
                <div style={{ fontSize: '0.85rem', lineHeight: 1.8, color: '#cbd5e1' }}>
                  <div><strong style={{ color: '#e2e8f0' }}>Sea Surface Temp:</strong> {typeof ocean.sea_surface_temp === 'number' ? `${Math.round(ocean.sea_surface_temp)}°F` : '--'} — marine heat index</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Wave Height:</strong> {typeof ocean.wave_height === 'number' ? `${ocean.wave_height.toFixed(1)} m (${(ocean.wave_height * 3.281).toFixed(1)} ft)` : '--'} — significant wave height</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Swell Direction:</strong> {ocean.swell_direction_label ?? '--'} ({typeof ocean.swell_direction === 'number' ? `${Math.round(ocean.swell_direction)}°` : '--'})</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Current Speed:</strong> {typeof ocean.current_speed === 'number' ? `${ocean.current_speed.toFixed(1)} kt` : '--'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Current Direction:</strong> {typeof ocean.current_direction === 'number' ? `${Math.round(ocean.current_direction)}°` : '--'}</div>
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Ocean data unavailable.</div>
              )}
            </div>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#f97316' }}>Seismic Activity Summary</h3>
              {seismic && Array.isArray(seismic.earthquakes) && seismic.earthquakes.length > 0 ? (
                <div style={{ fontSize: '0.85rem', lineHeight: 1.8, color: '#cbd5e1' }}>
                  <div><strong style={{ color: '#e2e8f0' }}>Total Events:</strong> {seismic.count ?? seismic.earthquakes.length} earthquakes M2.5+ in the past 7 days</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Latest Event:</strong> M{seismic.earthquakes[0]?.magnitude?.toFixed(1) ?? '?'} — {seismic.earthquakes[0]?.place ?? 'Location pending'} at {seismic.earthquakes[0]?.time_str ?? 'unknown time'}</div>
                  <div><strong style={{ color: '#e2e8f0' }}>Deepest Recent:</strong> {Math.max(...seismic.earthquakes.slice(0, 20).map((e: any) => e.depth_km ?? 0)).toFixed(0)} km depth — indicates subduction zone or deep continental root</div>
                  <div style={{ marginTop: 8, fontSize: '0.78rem', color: '#94a3b8' }}>Data source: USGS Earthquake Hazards Program — all magnitudes are moment magnitude (Mww).</div>
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>No recent M2.5+ earthquakes detected globally.</div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'hazards' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#06b6d4' }}>Active Tropical Systems</h3>
              {Array.isArray(hazards?.storms) && hazards.storms.length > 0 ? hazards.storms.map((s: any, i: number) => (
                <div key={i} style={{ borderBottom: '1px solid #334155', padding: '0.6rem 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
                  <div style={{ fontWeight: 600, color: '#e2e8f0' }}>{s.name ?? `System ${i + 1}`}</div>
                  <div>Category: {s.category ?? 'Tropical Depression'} | Winds: {s.wind_mph ?? '?'} mph</div>
                  <div>Position: {typeof s.lat === 'number' ? s.lat.toFixed(1) : '?'}°N, {typeof s.lon === 'number' ? Math.abs(s.lon).toFixed(1) : '?'}°{s.lon >= 0 ? 'E' : 'W'}</div>
                </div>
              )) : <div style={{ fontSize: '0.85rem', color: '#64748b' }}>No active named storms in any basin.</div>}
            </div>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#eab308' }}>Volcanic Alerts</h3>
              {Array.isArray(hazards?.volcanoes) && hazards.volcanoes.some((v: any) => { const a = (v.alert_level ?? '').toLowerCase(); return a !== 'normal' && a !== 'background'; }) ? hazards.volcanoes.filter((v: any) => { const a = (v.alert_level ?? '').toLowerCase(); return a !== 'normal' && a !== 'background'; }).map((v: any, i: number) => (
                <div key={i} style={{ borderBottom: '1px solid #334155', padding: '0.6rem 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
                  <div style={{ fontWeight: 600, color: '#e2e8f0' }}>{v.name ?? `Volcano ${i + 1}`}</div>
                  <div>Alert Level: <span style={{ color: '#eab308', fontWeight: 600 }}>{v.alert_level ?? 'Unknown'}</span></div>
                  <div>Status: {v.status ?? 'Under observation'}</div>
                </div>
              )) : <div style={{ fontSize: '0.85rem', color: '#64748b' }}>All monitored volcanoes at normal or background alert level.</div>}
            </div>
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.75rem', color: '#3b82f6' }}>Flood Warnings</h3>
              {Array.isArray(hazards?.floods) && hazards.floods.length > 0 ? hazards.floods.map((f: any, i: number) => (
                <div key={i} style={{ borderBottom: '1px solid #334155', padding: '0.6rem 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
                  <div style={{ fontWeight: 600, color: '#e2e8f0' }}>{f.name ?? `Flood Zone ${i + 1}`}</div>
                  <div>Severity: {f.severity ?? 'Moderate'} | Date: {f.date ?? 'Recent'}</div>
                </div>
              )) : <div style={{ fontSize: '0.85rem', color: '#64748b' }}>No active flood warnings from GDACS.</div>}
            </div>
          </div>
        )}

        {activeTab === 'weather' && weather && (
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.5rem', border: '1px solid #334155' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 1rem', color: '#60a5fa' }}>Detailed Current Weather</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              {statCard('Temperature', typeof weather.temp === 'number' ? `${Math.round(weather.temp)}°F` : '--', `Feels like ${typeof weather.feels_like === 'number' ? Math.round(weather.feels_like) + '°F' : '--'}`, '#f97316')}
              {statCard('Wind Speed', typeof weather.wind_speed_mph === 'number' ? `${Math.round(weather.wind_speed_mph)} mph` : '--', `Gusts: ${typeof weather.wind_gust_mph === 'number' ? Math.round(weather.wind_gust_mph) + ' mph' : 'N/A'} | Direction: ${typeof weather.wind_deg === 'number' ? weather.wind_deg + '°' : '--'}`, '#06b6d4')}
              {statCard('Humidity', typeof weather.humidity === 'number' ? `${weather.humidity}%` : '--', `Dew point: ${typeof weather.dew_point === 'number' ? Math.round(weather.dew_point) + '°F' : '--'}`, '#3b82f6')}
              {statCard('Pressure', typeof weather.pressure === 'number' ? `${weather.pressure} hPa` : '--', weather.pressure_trend ?? 'Steady pressure trend', '#a78bfa')}
              {statCard('Visibility', typeof weather.visibility === 'number' ? `${(weather.visibility / 1609).toFixed(1)} mi` : '--', weather.visibility && weather.visibility < 1600 ? 'Reduced visibility — fog or precipitation likely' : 'Good visibility conditions', '#22c55e')}
              {statCard('UV Index', typeof weather.uvi === 'number' ? weather.uvi.toFixed(0) : '--', typeof weather.uvi === 'number' ? (weather.uvi >= 8 ? 'Very High — avoid direct sun 10am-4pm' : weather.uvi >= 6 ? 'High — sunscreen recommended' : weather.uvi >= 3 ? 'Moderate — limited exposure risk' : 'Low — minimal UV concern') : 'UV data unavailable', '#eab308')}
            </div>
            {weather.persona_analysis && (
              <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(59,130,246,0.08)', borderRadius: 8, border: '1px solid rgba(59,130,246,0.2)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#60a5fa', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Meteorologist Analysis</div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{weather.persona_analysis}</div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'seismic' && (
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.5rem', border: '1px solid #334155' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 1rem', color: '#f97316' }}>Recent Earthquakes (M2.5+, Past 7 Days)</h3>
            {Array.isArray(seismic?.earthquakes) && seismic.earthquakes.length > 0 ? (
              <div style={{ maxHeight: 500, overflowY: 'auto' }}>
                {(Array.isArray(seismic.earthquakes) ? seismic.earthquakes : []).slice(0, 50).map((eq: any, i: number) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.6rem 0', borderBottom: '1px solid rgba(51,65,85,0.5)', fontSize: '0.82rem' }}>
                    <div style={{ minWidth: 50, textAlign: 'center', fontWeight: 700, color: (eq.magnitude ?? 0) >= 5 ? '#ef4444' : (eq.magnitude ?? 0) >= 4 ? '#f97316' : '#eab308', fontSize: '1rem' }}>
                      M{(eq.magnitude ?? 0).toFixed(1)}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: '#e2e8f0', fontWeight: 500 }}>{eq.place ?? 'Location TBD'}</div>
                      <div style={{ color: '#94a3b8', fontSize: '0.75rem' }}>Depth: {(eq.depth_km ?? 0).toFixed(1)} km | {eq.time_str ?? 'Time unknown'}</div>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', textAlign: 'right', minWidth: 80 }}>
                      {(eq.depth_km ?? 0) <= 30 ? '🟠 Shallow' : (eq.depth_km ?? 0) <= 100 ? '🔴 Intermediate' : '🟣 Deep'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>No M2.5+ earthquakes reported in the past 7 days.</div>
            )}
            <div style={{ marginTop: '0.75rem', fontSize: '0.72rem', color: '#64748b' }}>Source: USGS Earthquake Hazards Program — M2.5+ filter applied for significance.</div>
          </div>
        )}

        {activeTab === 'space' && (
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.5rem', border: '1px solid #334155' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 1rem', color: '#a78bfa' }}>Space Weather Dashboard</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              {statCard('Kp Index', typeof space?.kp_index === 'number' ? space.kp_index.toFixed(1) : '--', typeof space?.kp_index === 'number' ? (space.kp_index >= 7 ? 'Severe geomagnetic storm — HF radio blackout possible' : space.kp_index >= 5 ? 'Minor storm — power grid fluctuations possible at high latitudes' : space.kp_index >= 3 ? 'Active conditions — aurora visible at high latitudes' : 'Quiet geomagnetic field') : 'NOAA SWPC data unavailable', '#a78bfa')}
              {statCard('Solar Wind Speed', typeof space?.solar_wind_speed === 'number' ? `${Math.round(space.solar_wind_speed)} km/s` : '--', typeof space?.solar_wind_speed === 'number' ? (space.solar_wind_speed > 700 ? 'Very fast — coronal hole high-speed stream' : space.solar_wind_speed > 500 ? 'Elevated — CME passage or stream interface' : 'Normal range (300–500 km/s typical)') : 'Sensor offline', '#06b6d4')}
              {statCard('IMF Bz Component', typeof space?.imf_bz === 'number' ? `${space.imf_bz.toFixed(1)} nT` : '--', typeof space?.imf_bz === 'number' ? (space.imf_bz < -10 ? 'Strongly southward — major substorm risk' : space.imf_bz < -3 ? 'Southward — energy transfer to magnetosphere active' : space.imf_bz < 0 ? 'Slightly southward — minor coupling' : 'Northward — protective configuration') : 'Magnetometer data pending', '#22c55e')}
              {statCard('Plasma Density', typeof space?.plasma_density === 'number' ? `${space.plasma_density.toFixed(1)} p/cm³` : '--', typeof space?.plasma_density === 'number' ? (space.plasma_density > 20 ? 'Very dense — ICME sheath likely' : space.plasma_density > 10 ? 'Enhanced density — shock compression' : 'Typical solar wind density (3–10 p/cm³)') : 'Density sensor offline', '#eab308')}
              {statCard('Radio Flux F10.7', typeof space?.radio_flux_sfu === 'number' ? `${Math.round(space.radio_flux_sfu)} sfu` : '--', typeof space?.radio_flux_sfu === 'number' ? (space.radio_flux_sfu > 200 ? 'Very high solar activity — strong ionization' : space.radio_flux_sfu > 150 ? 'Above average — active sunspot regions' : space.radio_flux_sfu > 100 ? 'Moderate flux levels' : 'Low flux — quiet solar disk') : 'Radio telescope data unavailable', '#f97316')}
              {statCard('Aurora Boundary', typeof space?.aurora_oval_lat === 'number' ? `~${space.aurora_oval_lat}°N` : '--', typeof space?.aurora_oval_lat === 'number' ? `Aurora potentially visible below ${Math.round(space.aurora_oval_lat)}° latitude tonight` : 'Oval calculation pending Kp data', '#8b5cf6')}
            </div>
            {space?.persona_analysis && (
              <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(139,92,246,0.08)', borderRadius: 8, border: '1px solid rgba(139,92,246,0.2)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#a78bfa', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Heliophysicist Assessment</div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{space.persona_analysis}</div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'ocean' && (
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '1.5rem', border: '1px solid #334155' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 1rem', color: '#06b6d4' }}>Oceanic Intelligence — North Atlantic Reference Point</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              {statCard('Sea Surface Temperature', typeof ocean?.sea_surface_temp === 'number' ? `${Math.round(ocean.sea_surface_temp)}°F` : '--', typeof ocean?.sea_surface_temp === 'number' ? (ocean.sea_surface_temp > 80 ? 'Tropical waters — hurricane fuel available' : ocean.sea_surface_temp > 60 ? 'Warm temperate — marine layer development possible' : 'Cool waters — typical mid-latitude conditions') : 'SST sensor unavailable', '#ef4444')}
              {statCard('Significant Wave Height', typeof ocean?.wave_height === 'number' ? `${ocean.wave_height.toFixed(1)} m` : '--', typeof ocean?.wave_height === 'number' ? `${(ocean.wave_height * 3.281).toFixed(1)} ft — ${ocean.wave_height > 4 ? 'Very rough — small craft hazard' : ocean.wave_height > 2 ? 'Rough — navigation caution advised' : ocean.wave_height > 0.5 ? 'Moderate seas' : 'Calm or slight'}` : 'Wave buoy data unavailable', '#06b6d4')}
              {statCard('Wave Period', typeof ocean?.wave_period === 'number' ? `${ocean.wave_period.toFixed(0)} s` : '--', typeof ocean?.wave_period === 'number' ? (ocean.wave_period > 10 ? 'Long-period swell — distant storm origin' : 'Short-period wind waves — local generation') : 'Period data unavailable', '#3b82f6')}
              {statCard('Swell Direction', ocean?.swell_direction_label ?? '--', `From ${typeof ocean?.swell_direction === 'number' ? Math.round(ocean.swell_direction) + '°' : '--'} — ${typeof ocean?.swell_height === 'number' ? 'swell height ' + ocean.swell_height.toFixed(1) + ' m' : 'swell height N/A'}`, '#a78bfa')}
              {statCard('Current Speed', typeof ocean?.current_speed === 'number' ? `${ocean.current_speed.toFixed(1)} kt` : '--', typeof ocean?.current_speed === 'number' ? (ocean.current_speed > 4 ? 'Strong current — Gulf Stream core or tidal race' : ocean.current_speed > 1 ? 'Moderate surface current' : 'Slack water or weak drift') : 'Current meter offline', '#22c55e')}
              {statCard('Current Direction', typeof ocean?.current_direction === 'number' ? `${Math.round(ocean.current_direction)}°` : '--', typeof ocean?.current_direction === 'number' ? `Flowing toward ${['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(ocean.current_direction / 22.5) % 16]}` : 'Direction unavailable', '#eab308')}
            </div>
            {Array.isArray(ocean?.daily_forecast) && ocean.daily_forecast.length > 0 && (
              <div style={{ marginTop: '1.25rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#94a3b8', marginBottom: '0.75rem' }}>7-Day Marine Forecast</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {ocean.daily_forecast.map((d: any, i: number) => (
                    <div key={i} style={{ flex: '1 1 120px', minWidth: 120, background: 'rgba(15,23,42,0.6)', borderRadius: 8, padding: '0.75rem', border: '1px solid #334155', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 4 }}>{d.date ?? `Day ${i + 1}`}</div>
                      <div style={{ fontSize: '1rem', fontWeight: 700, color: '#e2e8f0' }}>{typeof d.wave_height_ft === 'number' ? `${d.wave_height_ft.toFixed(1)} ft` : '--'}</div>
                      <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Wave Height</div>
                      {typeof d.wind_speed_mph === 'number' && <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: 4 }}>Wind: {Math.round(d.wind_speed_mph)} mph</div>}
                      {typeof d.visibility_mi === 'number' && <div style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>Vis: {d.visibility_mi.toFixed(1)} mi</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {ocean?.persona_analysis && (
              <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(6,182,212,0.08)', borderRadius: 8, border: '1px solid rgba(6,182,212,0.2)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#06b6d4', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Oceanographer Briefing</div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{ocean.persona_analysis}</div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: '1.5rem', padding: '0.75rem 1rem', background: 'rgba(30,41,59,0.4)', borderRadius: 8, border: '1px solid #1e293b', fontSize: '0.7rem', color: '#475569', textAlign: 'center' }}>
          Data sources: USGS Earthquake Hazards · NOAA SWPC · Open-Meteo Marine · GDACS · NHC/JTWC · OpenWeatherMap · CartoDB Tiles · All readings updated on refresh. Last fetch: {new Date().toLocaleTimeString()}
        </div>
      </div>
    </div>
  );
};
export default GlobalmapPremiumDarkThemeDefa_03;