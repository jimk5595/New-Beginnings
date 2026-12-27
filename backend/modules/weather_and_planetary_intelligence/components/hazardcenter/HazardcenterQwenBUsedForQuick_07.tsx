import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OpenStreetMap } from 'lucide-react';



const HazardcenterQwenBUsedForQuick_07:  React.FC = () => {
  const mapRef = React.useRef<L.Map | null>(null);
  const markerLayersRef = React.useRef<Record<string, L.LayerGroup> | null>(null);
  const [hazardData, setHazardData] = React.useState<any>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [visibleLayers, setVisibleLayers] = React.useState({ quakes: true, volcanoes: true, storms: true, fires: true, floods: true });
  const [selectedHazard, setSelectedHazard] = React.useState<any>(null);

  const fetchHazards = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      const data = res.ok ? await res.json() : {};
      setHazardData(data);
      if (res.status === 503) setError(`Live data temporarily unavailable from ${data.source ?? 'upstream feed'}`);
    } catch (e) {
      setHazardData({});
      setError('Hazard telemetry unreachable — retry below.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { fetchHazards(); const id = setInterval(fetchHazards, 300000); return () => clearInterval(id); }, [fetchHazards]);

  React.useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => { setLoading(false); setError('Hazard feeds timed out after 10s.'); }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const mapCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const m = L?.map(node, { center: [20, 0], zoom: 2, minZoom: 2, maxZoom: 8, worldCopyJump: true });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '©OpenStreetMap ©CartoDB', zIndex: 100 }).addTo(m);
    m.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayersRef.current = {
      quakes: L.layerGroup().addTo(m),
      volcanoes: L.layerGroup().addTo(m),
      storms: L.layerGroup().addTo(m),
      fires: L.layerGroup().addTo(m),
      floods: L.layerGroup().addTo(m)
    };
    mapRef.current = m;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  React.useEffect(() => {
    const layers = markerLayersRef.current;
    if (!mapRef.current || !layers) return;
    Object.values(layers).forEach(l => l.clearLayers());

    (Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : []).forEach((eq: any) => {
      if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
      const color = eq.depth_km <= 30 ? '#f97316' : eq.depth_km <= 100 ? '#ef4444' : '#a855f7';
      L.circleMarker([eq.lat, eq.lon], { radius: Math.max(3, Math.min(14, (eq.magnitude || 0) * 2)), color, fillColor: color, fillOpacity: 0.65, weight: 1 })
        .bindPopup(`<b>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</b> — ${eq.place}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>${eq.time_str ?? ''}`)
        .addTo(layers.quakes);
    });

    (Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : []).forEach((v: any) => {
      if (!v.alert_level || v.alert_level === 'normal' || v.alert_level === 'background') return;
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      L.circleMarker([v.lat, v.lon], { radius: 8, color: '#a855f7', fillColor: '#a855f7', fillOpacity: 0.6, weight: 1 })
        .bindPopup(`<b>${v.name}</b><br/>Alert: ${v.alert_level}<br/>Aviation: ${v.aviation_color ?? 'N/A'}`)
        .addTo(layers.volcanoes);
    });

    (Array.isArray(hazardData?.storms) ? hazardData.storms : []).forEach((s: any) => {
      if (typeof s.lat !== 'number' || typeof s.lon !== 'number') return;
      L.circleMarker([s.lat, s.lon], { radius: 10, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, weight: 2 })
        .bindPopup(`<b>${s.name}</b><br/>Category: ${s.category ?? 'N/A'}<br/>Winds: ${typeof s.wind_mph === 'number' ? s.wind_mph + ' mph' : 'N/A'}`)
        .addTo(layers.storms);
    });

    (Array.isArray(hazardData?.fires) ? hazardData.fires : []).forEach((f: any) => {
      if (typeof f.lat !== 'number' || typeof f.lon !== 'number') return;
      L.circleMarker([f.lat, f.lon], { radius: 5, color: '#fb923c', fillColor: '#fb923c', fillOpacity: 0.55, weight: 1 })
        .bindPopup(`<b>Fire Detection</b><br/>Lat: ${typeof f.lat === 'number' ? f.lat.toFixed(2) : '--'}, Lon: ${typeof f.lon === 'number' ? f.lon.toFixed(2) : '--'}<br/>Brightness: ${typeof f.brightness === 'number' ? f.brightness + 'K' : 'N/A'}<br/>Confidence: ${f.confidence ?? 'N/A'}`)
        .addTo(layers.fires);
    });

    (Array.isArray(hazardData?.floods) ? hazardData.floods : []).forEach((fl: any) => {
      if (typeof fl.lat !== 'number' || typeof fl.lon !== 'number') return;
      L.circle([fl.lat, fl.lon], { color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, weight: 1, radius: 50000 })
        .bindPopup(`<b>${fl.name ?? 'Flood Event'}</b><br/>Severity: ${fl.severity ?? 'N/A'}<br/>Date: ${fl.date ?? 'N/A'}`)
        .addTo(layers.floods);
    });
  }, [hazardData]);

  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !layers) return;
    Object.entries(visibleLayers).forEach(([key, visible]) => {
      if (layers[key]) {
        if (visible && !map.hasLayer(layers[key])) map.addLayer(layers[key]);
        else if (!visible && map.hasLayer(layers[key])) map.removeLayer(layers[key]);
      }
    });
  }, [visibleLayers]);

  const allZero = !hazardData.earthquake_count && !hazardData.storm_count && !hazardData.fire_count && !hazardData.flood_count && !hazardData.volcano_count;
  const sensorOffline = error && allZero;

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Globe2 size={24} className="text-cyan-400" />
          <h1 className="text-xl font-bold">Global Hazard Center</h1>
        </div>
        <button type="button" onClick={fetchHazards} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 rounded-lg text-sm hover:bg-slate-700 transition-colors">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Status Banner */}
      {sensorOffline && (
        <div className="mb-3 px-4 py-2 bg-amber-900/40 border border-amber-600 rounded-lg text-amber-300 text-sm">
          ⚠ Awaiting telemetry — current condition unknown
        </div>
      )}
      {error && !sensorOffline && (
        <div className="mb-3 px-4 py-2 bg-red-900/30 border border-red-700 rounded-lg text-red-300 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={fetchHazards} className="ml-2 px-2 py-1 bg-red-800 rounded text-xs hover:bg-red-700">Retry</button>
        </div>
      )}

      {/* Stat Cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        {[
          { label: 'Earthquakes (7-Day M2.5+)', value: hazardData.earthquake_count ?? 0, icon: <Activity size={18} />, color: '#f97316' },
          { label: 'Active Volcanoes', value: hazardData.volcano_count ?? 0, icon: <Mountain size={18} />, color: '#a855f7' },
          { label: 'Tropical Storms', value: hazardData.storm_count ?? 0, icon: <Wind size={18} />, color: '#06b6d4' },
          { label: 'Wildfire Detections', value: hazardData.fire_count ?? 0, icon: <Flame size={18} />, color: '#fb923c' },
          { label: 'Flood Warnings', value: hazardData.flood_count ?? 0, icon: <Waves size={18} />, color: '#3b82f6' }
        ].map((stat, i) => (
          <div key={i} style={{ flex: '1 1 160px', minWidth: 140 }} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1" style={{ color: stat.color }}>{stat.icon}<span className="text-xs text-slate-400">{stat.label}</span></div>
            <div className="text-2xl font-bold">{loading ? '—' : stat.value}</div>
            {!loading && stat.value > 0 && <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-900/40 text-green-400 mt-1 inline-block">Active</span>}
            {!loading && stat.value === 0 && !error && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-500 mt-1 inline-block">No active events</span>}
          </div>
        ))}
      </div>

      {/* Layer Toggles */}
      <div className="flex flex-wrap gap-2 mb-3">
        {Object.entries(visibleLayers).map(([key, val]) => (
          <button key={key} type="button" onClick={() => setVisibleLayers(p => ({ ...p, [key]: !val }))}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${val ? 'bg-cyan-900/60 text-cyan-300 border border-cyan-600' : 'bg-slate-800 text-slate-500 border border-slate-700'}`}>
            {key.charAt(0).toUpperCase() + key.slice(1)}
          </button>
        ))}
      </div>

      {/* Map Container with Legend Overlay */}
      <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', marginBottom: '1rem' }}>
        <div ref={mapCallbackRef} style={{ height: '520px', width: '100%', maxHeight: '70vh' }} />
        {/* On-map legend */}
        <div style={{ position: 'absolute', bottom: 12, left: 12, zIndex: 1000, pointerEvents: 'none', background: 'rgba(2,6,23,0.85)', padding: '8px 10px', borderRadius: 8, fontSize: 11 }}>
          <div className="font-semibold text-slate-300 mb-1">Legend</div>
          {[
            { color: '#f97316', label: 'EQ Shallow (0–30km)' },
            { color: '#ef4444', label: 'EQ Intermediate (30–100km)' },
            { color: '#a855f7', label: 'EQ Deep (>100km) / Volcanic Alert' },
            { color: '#06b6d4', label: 'Tropical Storm' },
            { color: '#fb923c', label: 'Wildfire' },
            { color: '#3b82f6', label: 'Flood' }
          ].map((l, i) => (
            <div key={i} className="flex items-center gap-1.5 mb-0.5">
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: l.color, display: 'inline-block' }} />
              <span className="text-slate-400">{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Panels: Storms, Wildfires, Floods */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        {/* Active Tropical Storms */}
        <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-cyan-400 mb-2 flex items-center gap-1"><Wind size={16} /> Active Tropical Storms</h3>
          {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).length === 0 ? (
            <p className="text-slate-500 text-xs">No active named storms worldwide.</p>
          ) : (
            (Array.isArray(hazardData?.storms) ? hazardData.storms : []).map((s: any, i: number) => (
              <button key={i} type="button" onClick={() => setSelectedHazard(s)} className="block w-full text-left mb-2 p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                <div className="font-medium text-sm">{s.name ?? 'Unknown'}</div>
                <div className="text-xs text-slate-400">Cat {s.category ?? '?'} · {typeof s.wind_mph === 'number' ? s.wind_mph + ' mph' : '--'} · {s.basin ?? 'N/A'}</div>
              </button>
            ))
          )}
        </div>

        {/* Wildfire Report */}
        <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-orange-400 mb-2 flex items-center gap-1"><Flame size={16} /> Wildfire Detections (VIIRS)</h3>
          {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).length === 0 ? (
            <p className="text-slate-500 text-xs">No active fire detections in last 24h.</p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-1">
              {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).slice(0, 20).map((f: any, i: number) => (
                <button key={i} type="button" onClick={() => setSelectedHazard(f)} className="block w-full text-left p-1.5 bg-slate-800 rounded hover:bg-slate-700 text-xs">
                  <span className="text-orange-300">{typeof f.lat === 'number' ? f.lat.toFixed(2) : '--'},{typeof f.lon === 'number' ? f.lon.toFixed(2) : '--'}</span>
                  <span className="text-slate-400 ml-2">{typeof f.brightness === 'number' ? f.brightness + 'K' : ''} · {f.confidence ?? '?'}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Flood Warnings */}
        <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-blue-400 mb-2 flex items-center gap-1"><Waves size={16} /> Flood Warnings</h3>
          {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).length === 0 ? (
            <p className="text-slate-500 text-xs">No GDACS flood alerts active.</p>
          ) : (
            (Array.isArray(hazardData?.floods) ? hazardData.floods : []).map((fl: any, i: number) => (
              <button key={i} type="button" onClick={() => setSelectedHazard(fl)} className="block w-full text-left mb-2 p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                <div className="font-medium text-sm">{fl.name ?? 'Flood Event'}</div>
                <div className="text-xs text-slate-400">Severity: {fl.severity ?? 'N/A'} · {fl.date ?? 'N/A'}</div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Seismic Detail List */}
      <div className="mt-4 bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-semibold text-orange-300 mb-2 flex items-center gap-1"><Activity size={16} /> Recent Earthquakes (M2.5+, Past 7 Days)</h3>
        {(Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : []).length === 0 ? (
          <p className="text-slate-500 text-xs">{loading ? 'Loading seismic feed...' : 'No M2.5+ earthquakes reported this week.'}</p>
        ) : (
          <div className="max-h-64 overflow-y-auto space-y-1">
            {(Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : []).slice(0, 30).map((eq: any, i: number) => (
              <button key={i} type="button" onClick={() => setSelectedHazard(eq)} className="block w-full text-left p-2 bg-slate-800 rounded hover:bg-slate-700 text-xs flex items-center justify-between">
                <span className="truncate mr-2">{eq.place ?? 'Unknown location'}</span>
                <span className="flex-shrink-0 font-mono text-orange-300">M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</span>
                <span className="flex-shrink-0 text-slate-500 ml-2">{eq.time_str ?? ''}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Anomaly Drill-Down Panel */}
      {selectedHazard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setSelectedHazard(null)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md w-full mx-4 relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setSelectedHazard(null)} className="absolute top-2 right-2 text-slate-400 hover:text-white"><X size={18} /></button>
            <h3 className="text-base font-semibold mb-3 flex items-center gap-2"><AlertTriangle size={16} className="text-amber-400" /> Hazard Detail</h3>
            <div className="space-y-2 text-sm text-slate-300">
              {selectedHazard.magnitude != null && <div><span className="text-slate-500">Magnitude:</span> {typeof selectedHazard.magnitude === 'number' ? selectedHazard.magnitude.toFixed(1) : 'N/A'}</div>}
              {selectedHazard.depth_km != null && <div><span className="text-slate-500">Depth:</span> {typeof selectedHazard.depth_km === 'number' ? selectedHazard.depth_km.toFixed(1) : 'N/A'} km</div>}
              {selectedHazard.place && <div><span className="text-slate-500">Location:</span> {selectedHazard.place}</div>}
              {selectedHazard.name && <div><span className="text-slate-500">Name:</span> {selectedHazard.name}</div>}
              {selectedHazard.category && <div><span className="text-slate-500">Category:</span> {selectedHazard.category}</div>}
              {selectedHazard.wind_mph != null && <div><span className="text-slate-500">Wind:</span> {typeof selectedHazard.wind_mph === 'number' ? selectedHazard.wind_mph + ' mph' : 'N/A'}</div>}
              {selectedHazard.severity && <div><span className="text-slate-500">Severity:</span> {selectedHazard.severity}</div>}
              {selectedHazard.alert_level && <div><span className="text-slate-500">Alert Level:</span> {selectedHazard.alert_level}</div>}
              {selectedHazard.brightness != null && <div><span className="text-slate-500">Brightness:</span> {typeof selectedHazard.brightness === 'number' ? selectedHazard.brightness + 'K' : 'N/A'}</div>}
              {selectedHazard.confidence && <div><span className="text-slate-500">Confidence:</span> {selectedHazard.confidence}</div>}
              {selectedHazard.time_str && <div><span className="text-slate-500">Time:</span> {selectedHazard.time_str}</div>}
              {selectedHazard.date && <div><span className="text-slate-500">Date:</span> {selectedHazard.date}</div>}
              {typeof selectedHazard.lat === 'number' && typeof selectedHazard.lon === 'number' && (
                <div><span className="text-slate-500">Coordinates:</span> {selectedHazard.lat.toFixed(4)}, {selectedHazard.lon.toFixed(4)}</div>
              )}
              <div className="pt-2 text-xs text-slate-500 border-t border-slate-800 mt-2">Source: {selectedHazard.source ?? 'USGS/GDACS/NHC/FIRMS combined feed'}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default HazardcenterQwenBUsedForQuick_07;