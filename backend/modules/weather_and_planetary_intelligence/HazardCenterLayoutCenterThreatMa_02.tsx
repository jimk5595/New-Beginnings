import React, { useCallback, useEffect, useRef, useState } from 'react';



const HazardCenterLayoutCenterThreatMa_02:  React.FC = () => {
  const [hazardData, setHazardData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [layers, setLayers] = useState<Record<string, boolean>>({ earthquakes: true, wildfires: true, storms: true, floods: true, volcanoes: true });
  const mapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const containerRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const map = L.map(node, { zoomControl: true, scrollWheelZoom: true, minZoom: 2, maxZoom: 10 }).setView([20, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '©CartoDB ©OpenStreetMap', maxZoom: 19 }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
  }, []);

  const fetchHazards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (res.ok) { const d = await res.json(); setHazardData(d); setError(null); }
      else { setError('Live hazard data temporarily unavailable'); }
    } catch { setError('Network error — retry shortly'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchHazards(); const iv = setInterval(fetchHazards, 300000); return () => clearInterval(iv); }, [fetchHazards]);
  useEffect(() => { const t = setTimeout(() => { if (loading) { setLoading(false); setError('Data acquisition timed out'); } }, 10000); return () => clearTimeout(t); }, [loading]);

  useEffect(() => {
    if (!mapRef.current || !markerLayerRef.current || !hazardData) return;
    markerLayerRef.current.clearLayers();
    const eqs = Array.isArray(hazardData.earthquakes) ? hazardData.earthquakes : [];
    const fires = Array.isArray(hazardData.wildfires) ? hazardData.wildfires : [];
    const storms = Array.isArray(hazardData.storms) ? hazardData.storms : [];
    const floods = Array.isArray(hazardData.floods) ? hazardData.floods : [];
    const volcanoes = Array.isArray(hazardData.volcanoes) ? hazardData.volcanoes : [];
    if (layers.earthquakes) eqs.forEach((eq: any) => {
      const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 10;
      const color = depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
      const mag = typeof eq.magnitude === 'number' ? eq.magnitude : 2.5;
      L.circleMarker([eq.lat, eq.lon], { radius: Math.max(4, mag * 2), color, fillColor: color, fillOpacity: 0.6, weight: 1 })
        .bindPopup(`<b>M${mag.toFixed(1)} Earthquake</b><br/>${eq.place || 'Unknown'}<br/>Depth: ${depth} km<br/>${eq.time_str || ''}`)
        .on('click', () => setSelected({ type: 'Earthquake', ...eq })).addTo(markerLayerRef.current);
    });
    if (layers.wildfires) fires.forEach((f: any) => {
      L.circleMarker([f.lat, f.lon], { radius: 6, color: '#dc2626', fillColor: '#dc2626', fillOpacity: 0.7, weight: 1 })
        .bindPopup(`<b>Wildfire</b><br/>${f.name || f.location || 'Active fire'}<br/>${f.date || ''}`)
        .on('click', () => setSelected({ type: 'Wildfire', ...f })).addTo(markerLayerRef.current);
    });
    if (layers.storms) storms.forEach((s: any) => {
      L.circleMarker([s.lat, s.lon], { radius: 10, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, weight: 2 })
        .bindPopup(`<b>${s.name || 'Tropical System'}</b><br/>${s.severity || s.category || ''}<br/>${s.date || ''}`)
        .on('click', () => setSelected({ type: 'Storm', ...s })).addTo(markerLayerRef.current);
    });
    if (layers.floods) floods.forEach((fl: any) => {
      L.circle([fl.lat, fl.lon], { radius: 50000, color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, weight: 1 })
        .bindPopup(`<b>Flood Alert</b><br/>${fl.name || 'Flood event'}<br/>Severity: ${fl.severity || 'N/A'}<br/>${fl.date || ''}`)
        .on('click', () => setSelected({ type: 'Flood', ...fl })).addTo(markerLayerRef.current);
    });
    if (layers.volcanoes) volcanoes.filter((v: any) => { const al = (v.alert_level || '').toLowerCase(); return al !== 'normal' && al !== 'background' && al !== ''; }).forEach((v: any) => {
      L.circleMarker([v.lat, v.lon], { radius: 8, color: '#8b5cf6', fillColor: '#8b5cf6', fillOpacity: 0.6, weight: 2 })
        .bindPopup(`<b>${v.name || 'Volcano'}</b><br/>Alert: ${v.alert_level || 'Unknown'}<br/>${v.location || ''}`)
        .on('click', () => setSelected({ type: 'Volcano', ...v })).addTo(markerLayerRef.current);
    });
  }, [hazardData, layers]);

  const toggleLayer = (key: string) => setLayers(prev => ({ ...prev, [key]: !prev[key] }));
  const counts = {
    earthquakes: hazardData?.earthquake_count ?? (Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes.length : 0),
    wildfires: hazardData?.wildfire_count ?? (Array.isArray(hazardData?.wildfires) ? hazardData.wildfires.length : 0),
    storms: hazardData?.storm_count ?? (Array.isArray(hazardData?.storms) ? hazardData.storms.length : 0),
    floods: hazardData?.flood_count ?? (Array.isArray(hazardData?.floods) ? hazardData.floods.length : 0),
    volcanoes: hazardData?.volcano_count ?? (Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes.filter((v: any) => { const a = (v.alert_level || '').toLowerCase(); return a !== 'normal' && a !== 'background' && a !== ''; }).length : 0)
  };
  const layerConfig = [
    { key: 'earthquakes', label: 'Earthquakes', color: '#f97316', icon: <Activity size={14} /> },
    { key: 'wildfires', label: 'Wildfires', color: '#dc2626', icon: <Flame size={14} /> },
    { key: 'storms', label: 'Storms', color: '#06b6d4', icon: <Wind size={14} /> },
    { key: 'floods', label: 'Floods', color: '#3b82f6', icon: <Droplets size={14} /> },
    { key: 'volcanoes', label: 'Volcanoes', color: '#8b5cf6', icon: <Mountain size={14} /> }
  ];

  return (
    <div className="w-full flex flex-col gap-4" style={{ minHeight: '600px' }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-lg font-bold text-white flex items-center gap-2"><Globe2 size={20} className="text-red-400" /> Global Threat Map</h2>
        <button onClick={fetchHazards} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs rounded-lg flex items-center gap-1.5 transition-colors"><RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh</button>
      </div>
      {error && <div className="bg-amber-900/30 border border-amber-700/50 text-amber-300 text-xs px-3 py-2 rounded-lg flex items-center gap-2"><AlertTriangle size={14} /> {error} <button onClick={fetchHazards} className="underline ml-auto">Retry</button></div>}
      <div className="flex flex-wrap gap-2">
        {layerConfig.map(lc => (
          <button key={lc.key} onClick={() => toggleLayer(lc.key)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${layers[lc.key] ? 'border-opacity-60 text-white' : 'border-slate-700 text-slate-500 opacity-50'}`} style={{ borderColor: layers[lc.key] ? lc.color : undefined, backgroundColor: layers[lc.key] ? lc.color + '22' : 'transparent' }}>
            <span style={{ color: lc.color }}>{lc.icon}</span> {lc.label} <span className="font-bold">{counts[lc.key as keyof typeof counts]}</span>
          </button>
        ))}
      </div>
      <div className="relative rounded-xl overflow-hidden border border-slate-700/50" style={{ height: '520px', width: '100%', maxHeight: '70vh' }}>
        <div ref={containerRef} style={{ height: '100%', width: '100%' }} />
        {loading && !hazardData && <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 z-[1000]"><Loader2 size={28} className="animate-spin text-blue-400" /><span className="ml-2 text-slate-300 text-sm">Loading global hazards...</span></div>}
        <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 backdrop-blur rounded-lg p-2.5 text-[10px] space-y-1 pointer-events-none border border-slate-700/50">
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#f97316' }} /> Shallow EQ (0–30 km)</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#ef4444' }} /> Intermediate EQ (30–100 km)</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#a855f7' }} /> Deep EQ (&gt;100 km)</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#dc2626' }} /> Wildfire</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#06b6d4' }} /> Tropical Storm</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#3b82f6' }} /> Flood</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#8b5cf6' }} /> Volcanic Alert</div>
        </div>
      </div>
      {selected && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="bg-slate-800 border border-slate-600 rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-bold text-lg flex items-center gap-2"><AlertTriangle size={18} className="text-amber-400" /> {selected.type} Details</h3>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-white p-1"><X size={18} /></button>
            </div>
            <div className="space-y-2 text-sm">
              {selected.place && <div className="flex justify-between"><span className="text-slate-400">Location</span><span className="text-white">{selected.place}</span></div>}
              {selected.name && <div className="flex justify-between"><span className="text-slate-400">Name</span><span className="text-white">{selected.name}</span></div>}
              {typeof selected.magnitude === 'number' && <div className="flex justify-between"><span className="text-slate-400">Magnitude</span><span className="text-orange-300 font-bold">M{selected.magnitude.toFixed(1)}</span></div>}
              {typeof selected.depth_km === 'number' && <div className="flex justify-between"><span className="text-slate-400">Depth</span><span className="text-white">{selected.depth_km} km</span></div>}
              {selected.severity && <div className="flex justify-between"><span className="text-slate-400">Severity</span><span className="text-amber-300">{selected.severity}</span></div>}
              {selected.alert_level && <div className="flex justify-between"><span className="text-slate-400">Alert Level</span><span className="text-purple-300 capitalize">{selected.alert_level}</span></div>}
              {(selected.time_str || selected.date) && <div className="flex justify-between"><span className="text-slate-400">Time</span><span className="text-white">{selected.time_str || selected.date}</span></div>}
              <div className="flex justify-between"><span className="text-slate-400">Coordinates</span><span className="text-slate-300 font-mono text-xs">{typeof selected.lat === 'number' ? selected.lat.toFixed(3) : 'N/A'}, {typeof selected.lon === 'number' ? selected.lon.toFixed(3) : 'N/A'}</span></div>
            </div>
            <button onClick={() => setSelected(null)} className="mt-5 w-full py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm transition-colors">Close</button>
          </div>
        </div>
      )}
    </div>
  );
};
export default HazardCenterLayoutCenterThreatMa_02;