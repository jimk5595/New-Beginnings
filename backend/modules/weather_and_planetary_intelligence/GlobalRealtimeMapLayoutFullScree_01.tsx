import React, { useCallback, useEffect, useRef, useState } from 'react';



const GlobalRealtimeMapLayoutFullScree_01:  React.FC = () => {
  const [activeLayers, setActiveLayers] = useState<Record<string, boolean>>({
    earthquakes: true, storms: true, wildfires: true, floods: true, volcanoes: true, iss: true, aurora: false
  });
  const [hazardData, setHazardData] = useState<any>(null);
  const [seismicData, setSeismicData] = useState<any>(null);
  const [spaceData, setSpaceData] = useState<any>(null);
  const [issPos, setIssPos] = useState<{ lat: number; lon: number } | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const mapRef = useRef<any>(null);
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const layerGroupsRef = useRef<Record<string, any>>({});
  const issMarkerRef = useRef<any>(null);
  const auroraLayerRef = useRef<any>(null);

  const BASE = '/api/weather_and_planetary_intelligence';

  const fetchAll = useCallback(async () => {
    try {
      const [hzRes, sqRes, spRes] = await Promise.all([
        fetch(`${BASE}/hazards/summary`).catch(() => null),
        fetch(`${BASE}/seismic/feed`).catch(() => null),
        fetch(`${BASE}/space/current`).catch(() => null)
      ]);
      if (hzRes && hzRes.ok) setHazardData(await hzRes.json());
      if (sqRes && sqRes.ok) setSeismicData(await sqRes.json());
      if (spRes && spRes.ok) setSpaceData(await spRes.json());
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      setLoadError(null);
    } catch (e: any) {
      setLoadError('Live feeds temporarily unavailable — retrying shortly.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchIss = useCallback(async () => {
    try {
      const res = await fetch(`${BASE}/astronomy/iss`);
      if (res.ok) {
        const d = await res.json();
        if (typeof d.lat === 'number' && typeof d.lon === 'number') setIssPos({ lat: d.lat, lon: d.lon });
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchAll();
    fetchIss();
    const t1 = setInterval(fetchAll, 300000);
    const t2 = setInterval(fetchIss, 5000);
    const timeout = setTimeout(() => { setLoading(false); setLoadError(prev => prev ?? 'Data acquisition timed out — check connection.'); }, 10000);
    return () => { clearInterval(t1); clearInterval(t2); clearTimeout(timeout); };
  }, [fetchAll, fetchIss]);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    mapNodeRef.current = node;
    const map = L.map(node, { zoomControl: true, minZoom: 2, maxZoom: 10, worldCopyJump: true }).setView([25, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OpenStreetMap', maxZoom: 19
    }).addTo(map);
    map.setMaxBounds([[-85, -Infinity], [85, Infinity]]);
    ['earthquakes', 'storms', 'wildfires', 'floods', 'volcanoes'].forEach(k => {
      layerGroupsRef.current[k] = L.layerGroup().addTo(map);
    });
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
  }, []);

  const eqColor = (depth: number) => depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';

  useEffect(() => {
    if (!map) return;
    const groups = layerGroupsRef.current;
    Object.values(groups).forEach((g: any) => g.clearLayers());

    const quakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
    quakes.forEach((eq: any) => {
      if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
      const m = L.circleMarker([eq.lat, eq.lon], {
        radius: Math.max(4, (eq.magnitude || 2.5) * 2.2),
        color: eqColor(eq.depth_km || 0), fillColor: eqColor(eq.depth_km || 0),
        fillOpacity: 0.55, weight: 1.5
      });
      m.on('click', () => setSelectedEvent({
        type: 'Earthquake', title: `M${eq.magnitude} — ${eq.place}`,
        rows: [['Magnitude', `M${eq.magnitude}`], ['Depth', `${eq.depth_km} km`], ['Time (UTC)', eq.time_str], ['Coordinates', `${eq.lat.toFixed(2)}, ${eq.lon.toFixed(2)}`]],
        color: eqColor(eq.depth_km || 0)
      }));
      m.bindTooltip(`M${eq.magnitude} · ${eq.place}`, { direction: 'top' });
      m.addTo(groups.earthquakes);
    });

    const storms = Array.isArray(hazardData?.storms) ? hazardData.storms : [];
    storms.forEach((s: any) => {
      if (typeof s.lat !== 'number' || typeof s.lon !== 'number') return;
      m.on('click', () => setSelectedEvent({
        type: 'Tropical Storm', title: s.name || 'Named System',
        rows: [['Category', s.category || s.classification || 'Tropical'], ['Wind', s.wind_speed ? `${s.wind_speed} mph` : 'N/A'], ['Pressure', s.pressure ? `${s.pressure} mb` : 'N/A'], ['Coordinates', `${s.lat.toFixed(1)}, ${s.lon.toFixed(1)}`]],
        color: '#06b6d4'
      }));
      m.bindTooltip(`🌀 ${s.name}`, { direction: 'top' });
      m.addTo(groups.storms);
    });

    const fires = Array.isArray(hazardData?.wildfires) ? hazardData.wildfires : [];
    fires.forEach((f: any) => {
      if (typeof f.lat !== 'number' || typeof f.lon !== 'number') return;
      m.on('click', () => setSelectedEvent({
        type: 'Wildfire', title: f.name || 'Thermal Detection',
        rows: [['Brightness', f.brightness ? `${f.brightness} K` : 'N/A'], ['FRP', f.frp ? `${f.frp} MW` : 'N/A'], ['Detected', f.date || f.acq_date || 'Recent'], ['Source', f.source || 'NASA FIRMS']],
        color: '#dc2626'
      }));
      m.addTo(groups.wildfires);
    });

    const floods = Array.isArray(hazardData?.floods) ? hazardData.floods : [];
    floods.forEach((fl: any) => {
      if (typeof fl.lat !== 'number' || typeof fl.lon !== 'number') return;
      m.on('click', () => setSelectedEvent({
        type: 'Flood Warning', title: fl.name || 'Active Flood Event',
        rows: [['Severity', fl.severity || 'Alert'], ['Date', fl.date || 'Current'], ['Coordinates', `${fl.lat.toFixed(2)}, ${fl.lon.toFixed(2)}`], ['Source', 'GDACS']],
        color: '#3b82f6'
      }));
      m.bindTooltip(`💧 ${fl.name}`, { direction: 'top' });
      m.addTo(groups.floods);
    });

    const volcanoes = Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : [];
    volcanoes.forEach((v: any) => {
      const lvl = String(v.alert_level || 'normal').toLowerCase();
      if (lvl === 'normal' || lvl === 'background') return;
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      m.on('click', () => setSelectedEvent({
        type: 'Volcanic Alert', title: v.name || 'Volcano',
        rows: [['Alert Level', lvl.toUpperCase()], ['Aviation Color', v.color_code || 'N/A'], ['Region', v.region || v.country || 'N/A'], ['Coordinates', `${v.lat.toFixed(2)}, ${v.lon.toFixed(2)}`]],
        color: '#8b5cf6'
      }));
      m.bindTooltip(`🌋 ${v.name} (${lvl})`, { direction: 'top' });
      m.addTo(groups.volcanoes);
    });
  }, [seismicData, hazardData]);

  useEffect(() => {
    if (!map) return;
    Object.entries(activeLayers).forEach(([key, on]) => {
      const g = layerGroupsRef.current[key];
      if (!g) return;
      if (on && !map.hasLayer(g)) map.addLayer(g);
      if (!on && map.hasLayer(g)) map.removeLayer(g);
    });
  }, [activeLayers, seismicData, hazardData]);

  useEffect(() => {
    if (!map || !issPos) return;
    if (!activeLayers.iss) {
      if (issMarkerRef.current) { map.removeLayer(issMarkerRef.current); issMarkerRef.current = null; }
      return;
    }
    const icon = L.divIcon({ html: '<div style="font-size:22px;filter:drop-shadow(0 0 6px #38bdf8)">🛰️</div>', className: '', iconSize: [26, 26], iconAnchor: [13, 13] });
    if (issMarkerRef.current) {
      issMarkerRef.current.setLatLng([issPos.lat, issPos.lon]);
    } else {
      issMarkerRef.current = L.marker([issPos.lat, issPos.lon], { icon, interactive: false }).addTo(map);
    }
  }, [issPos, activeLayers.iss]);

  useEffect(() => {
    if (!map) return;
    if (auroraLayerRef.current) { map.removeLayer(auroraLayerRef.current); auroraLayerRef.current = null; }
    const ovalLat = spaceData?.aurora_oval_lat;
    if (!activeLayers.aurora || typeof ovalLat !== 'number') return;
    const color = ovalLat < 55 ? '#ef4444' : ovalLat < 60 ? '#f97316' : '#8b5cf6';
    const pts: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 5) {
      const lon360 = ((lon % 360) + 360) % 360;
      const offset = (lon360 >= 240 && lon360 <= 300) ? -3 : 0;
      pts.push([ovalLat + offset, lon]);
    }
    auroraLayerRef.current = L.polygon(pts, { color, fillColor: color, fillOpacity: 0.2, weight: 2 }).addTo(map);
  }, [spaceData, activeLayers.aurora]);

  const toggleLayer = (key: string) => setActiveLayers(prev => ({ ...prev, [key]: !prev[key] }));

  const counts = {
    earthquakes: seismicData?.count ?? (Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes.length : 0),
    storms: hazardData?.storm_count ?? (Array.isArray(hazardData?.storms) ? hazardData.storms.length : 0),
    wildfires: hazardData?.wildfire_count ?? (Array.isArray(hazardData?.wildfires) ? hazardData.wildfires.length : 0),
    floods: hazardData?.flood_count ?? (Array.isArray(hazardData?.floods) ? hazardData.floods.length : 0),
    volcanoes: Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes.filter((v: any) => !['normal', 'background'].includes(String(v.alert_level || '').toLowerCase())).length : 0
  };

  const layerDefs = [
    { key: 'earthquakes', label: 'Earthquakes (7-Day M2.5+)', color: '#f97316', count: counts.earthquakes },
    { key: 'storms', label: 'Tropical Storms', color: '#06b6d4', count: counts.storms },
    { key: 'wildfires', label: 'Wildfires', color: '#dc2626', count: counts.wildfires },
    { key: 'floods', label: 'Flood Warnings', color: '#3b82f6', count: counts.floods },
    { key: 'volcanoes', label: 'Volcanic Alerts', color: '#8b5cf6', count: counts.volcanoes },
    { key: 'iss', label: 'ISS Live Track', color: '#38bdf8', count: issPos ? 1 : 0 },
    { key: 'aurora', label: 'Auroral Oval', color: '#a78bfa', count: typeof spaceData?.aurora_oval_lat === 'number' ? 1 : 0 }
  ];

  return (
    <div className="relative w-full h-screen overflow-hidden bg-slate-950 text-slate-200">
      <div ref={mapCallbackRef} style={{ height: '100%', width: '100%', position: 'absolute', inset: 0 }} />

      {loading && (
        <div className="absolute inset-0 z-[1200] flex items-center justify-center bg-slate-950/70 pointer-events-none">
          <div className="flex items-center gap-3 bg-slate-900 border border-slate-700 rounded-lg px-5 py-3">
            <Loader2 className="animate-spin text-cyan-400" size={20} />
            <span className="text-sm">Loading global live feeds...</span>
          </div>
        </div>
      )}

      <button
        onClick={() => setSidebarOpen(p => !p)}
        className="absolute top-4 left-4 z-[1100] bg-slate-900/95 border border-slate-700 rounded-lg p-2 hover:border-cyan-500 transition-colors"
        aria-label="Toggle layers panel"
      >
        {sidebarOpen ? <PanelLeftClose size={18} /> : <Layers size={18} />}
      </button>

      {sidebarOpen && (
        <div className="absolute top-16 left-4 z-[1050] w-72 bg-slate-900/95 backdrop-blur border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe2 size={16} className="text-cyan-400" />
              <h2 className="text-sm font-semibold tracking-wide">Global Real-Time Map</h2>
            </div>
            <button onClick={fetchAll} className="text-slate-400 hover:text-cyan-400 transition-colors" aria-label="Refresh data">
              <RefreshCw size={14} />
            </button>
          </div>
          <div className="p-3 space-y-1.5 max-h-[50vh] overflow-y-auto">
            {layerDefs.map(l => (
              <button
                key={l.key}
                onClick={() => toggleLayer(l.key)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition-colors ${activeLayers[l.key] ? 'border-slate-600 bg-slate-800/80' : 'border-slate-800 bg-slate-900/40 opacity-60'}`}
              >
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: l.color }} />
                  {l.label}
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-slate-400 tabular-nums">{l.count}</span>
                  {activeLayers[l.key] ? <Eye size={13} className="text-cyan-400" /> : <EyeOff size={13} className="text-slate-500" />}
                </span>
              </button>
            ))}
          </div>
          <div className="px-4 py-2.5 border-t border-slate-800 text-[10px] text-slate-500 space-y-1">
            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
              <span><span style={{ color: '#f97316' }}>●</span> Shallow 0–30km</span>
              <span><span style={{ color: '#ef4444' }}>●</span> Mid 30–100km</span>
              <span><span style={{ color: '#a855f7' }}>●</span> Deep &gt;100km</span>
            </div>
            {lastUpdated && <div>Last updated: {lastUpdated} · auto-refresh 5 min</div>}
            {issPos && <div>ISS: {issPos.lat.toFixed(2)}°, {issPos.lon.toFixed(2)}° (live 5s)</div>}
            {loadError && <div className="text-amber-400">{loadError}</div>}
          </div>
        </div>
      )}

      {selectedEvent && (
        <div className="absolute top-0 right-0 h-full w-80 z-[1100] bg-slate-900/97 backdrop-blur border-l border-slate-700 shadow-2xl flex flex-col animate-in slide-in-from-right">
          <div className="px-4 py-3 border-b border-slate-800 flex items-start justify-between">
            <div>
              <span className="text-[10px] uppercase tracking-widest font-bold" style={{ color: selectedEvent.color }}>{selectedEvent.type}</span>
              <h3 className="text-sm font-semibold mt-0.5 leading-snug">{selectedEvent.title}</h3>
            </div>
            <button onClick={() => setSelectedEvent(null)} className="text-slate-400 hover:text-white p-1" aria-label="Close details">
              <X size={16} />
            </button>
          </div>
          <div className="p-4 space-y-3 overflow-y-auto flex-1">
            {(Array.isArray(selectedEvent.rows) ? selectedEvent.rows : []).map((row: any, i: number) => (
              <div key={i} className="flex justify-between items-start text-xs border-b border-slate-800/60 pb-2">
                <span className="text-slate-500">{row[0]}</span>
                <span className="text-slate-200 text-right font-medium max-w-[60%]">{String(row[1] ?? 'N/A')}</span>
              </div>
            ))}
            <div className="pt-2 text-[10px] text-slate-500">
              Click any other marker to inspect it. Data streams refresh automatically from USGS, GDACS, NHC, and NASA sources.
            </div>
          </div>
        </div>
      )}

      {!loading && !seismicData && !hazardData && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1100] bg-slate-900 border border-amber-600/50 rounded-lg px-4 py-2.5 flex items-center gap-3 text-xs">
          <AlertTriangle size={15} className="text-amber-400" />
          <span>Live event feeds unavailable.</span>
          <button onClick={() => { setLoading(true); fetchAll(); }} className="text-cyan-400 hover:underline font-medium">Retry</button>
        </div>
      )}
    </div>
  );
};
export default GlobalRealtimeMapLayoutFullScree_01;