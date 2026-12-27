import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OpenStreetMap } from 'lucide-react';



const HazardcenterLayoutCenterThreatMa_02:  React.FC = () => {
  const [hazardData, setHazardData] = React.useState<any>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [visibleLayers, setVisibleLayers] = React.useState({ quakes: true, volcanoes: true, storms: true, fires: true, floods: true });
  const [selectedHazard, setSelectedHazard] = React.useState<any>(null);
  const mapRef = React.useRef<any>(null);
  const markerLayersRef = React.useRef<any>(null);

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
      floods: L.layerGroup().addTo(m),
    };
    mapRef.current = m;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  React.useEffect(() => {
    const layers = markerLayersRef.current;
    if (!mapRef.current || !layers) return;
    Object.values(layers).forEach((l: any) => l.clearLayers());

    (Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : []).forEach((eq: any) => {
      if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
      const color = eq.depth_km <= 30 ? '#f97316' : eq.depth_km <= 100 ? '#ef4444' : '#a855f7';
      L.circleMarker([eq.lat, eq.lon], { radius: Math.max(3, Math.min(14, (eq.magnitude || 0) * 2)), color, fillColor: color, fillOpacity: 0.65, weight: 1 })
        .bindPopup(`<b>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'} </b>— ${eq.place || 'Unknown'}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '?'} km<br/>${eq.time_str || ''}`)
        .addTo(layers.quakes);
    });

    (Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : []).forEach((v: any) => {
      if (!v.alert_level || v.alert_level === 'normal' || v.alert_level === 'background') return;
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      L.circleMarker([v.lat, v.lon], { radius: 8, color: '#a855f7', fillColor: '#a855f7', fillOpacity: 0.7, weight: 2 })
        .bindPopup(`<b>${v.name || 'Volcano'}</b><br/>Alert: ${v.alert_level}<br/>${v.description || ''}`)
        .addTo(layers.volcanoes);
    });

    (Array.isArray(hazardData?.storms) ? hazardData.storms : []).forEach((s: any) => {
      if (typeof s.lat !== 'number' || typeof s.lon !== 'number') return;
      L.circleMarker([s.lat, s.lon], { radius: 10, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.6, weight: 2 })
        .bindPopup(`<b>${s.name || 'Storm'}</b><br/>Category: ${s.category || 'N/A'}<br/>Winds: ${typeof s.wind_speed === 'number' ? s.wind_speed + ' mph' : 'N/A'}`)
        .addTo(layers.storms);
    });

    (Array.isArray(hazardData?.fires) ? hazardData.fires : []).forEach((f: any) => {
      if (typeof f.lat !== 'number' || typeof f.lon !== 'number') return;
      L.circleMarker([f.lat, f.lon], { radius: 5, color: '#fb923c', fillColor: '#fb923c', fillOpacity: 0.6, weight: 1 })
        .bindPopup(`<b>Wildfire</b><br/>Brightness: ${typeof f.brightness === 'number' ? f.brightness.toFixed(1) + 'K' : 'N/A'}<br/>Confidence: ${f.confidence || 'N/A'}`)
        .addTo(layers.fires);
    });

    (Array.isArray(hazardData?.floods) ? hazardData.floods : []).forEach((fl: any) => {
      if (typeof fl.lat !== 'number' || typeof fl.lon !== 'number') return;
      L.circle([fl.lat, fl.lon], { color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, weight: 1, radius: 50000 })
        .bindPopup(`<b>${fl.name || 'Flood Event'}</b><br/>Severity: ${fl.severity || 'N/A'}<br/>Date: ${fl.date || 'N/A'}`)
        .addTo(layers.floods);
    });
  }, [hazardData]);

  React.useEffect(() => {
    if (!mapRef.current || !layers) return;
    Object.entries(visibleLayers).forEach(([key, val]) => {
      const layer = layers[key];
      if (!layer) return;
      if (val) { mapRef.current.addLayer(layer); } else { mapRef.current.removeLayer(layer); }
    });
  }, [visibleLayers]);

  const allZero = !hazardData.earthquake_count && !hazardData.storm_count && !hazardData.fire_count && !hazardData.flood_count && !hazardData.volcano_count;
  const isFailed = !!error;

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100">
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Globe2 size={28} className="text-red-400" />
            <div>
              <h1 className="text-2xl font-bold text-white">Global Threat Map</h1>
              <p className="text-sm text-slate-400">All active hazards to human life — real-time multi-source intelligence</p>
            </div>
          </div>
          <button type="button" onClick={fetchHazards} className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm text-slate-300 transition-colors">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        {/* Status Banner */}
        {isFailed && (
          <div className="mb-4 p-3 bg-amber-950 border border-amber-700 rounded-lg flex items-center justify-between">
            <span className="text-amber-300 text-sm">⚠ {error}</span>
            <button type="button" onClick={fetchHazards} className="px-3 py-1 bg-amber-800 hover:bg-amber-700 rounded text-amber-100 text-xs">Retry</button>
          </div>
        )}
        {!isFailed && !loading && allZero && (
          <div className="mb-4 p-3 bg-emerald-950 border border-emerald-700 rounded-lg">
            <span className="text-emerald-300 text-sm">✓ No active hazard events detected across all monitored feeds.</span>
          </div>
        )}
        {isFailed && allZero && (
          <div className="mb-4 p-3 bg-amber-950 border border-amber-700 rounded-lg">
            <span className="text-amber-300 text-sm">Awaiting telemetry — current condition unknown</span>
          </div>
        )}

        {/* Stat Cards */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {[
            { label: 'Earthquakes (7-Day M2.5+)', value: hazardData.earthquake_count ?? 0, icon: <Activity size={18} />, color: '#f97316' },
            { label: 'Active Volcanoes', value: hazardData.volcano_count ?? 0, icon: <Mountain size={18} />, color: '#a855f7' },
            { label: 'Tropical Storms', value: hazardData.storm_count ?? 0, icon: <Wind size={18} />, color: '#06b6d4' },
            { label: 'Wildfire Hotspots', value: hazardData.fire_count ?? 0, icon: <Flame size={18} />, color: '#fb923c' },
            { label: 'Flood Warnings', value: hazardData.flood_count ?? 0, icon: <Waves size={18} />, color: '#3b82f6' },
          ].map((stat, i) => (
            <div key={i} style={{ flex: '1 1 160px', minWidth: 140 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-1" style={{ color: stat.color }}>{stat.icon}<span className="text-xs text-slate-400">{stat.label}</span></div>
              <div className="text-2xl font-bold" style={{ color: stat.value > 0 ? stat.color : '#64748b' }}>{stat.value}</div>
            </div>
          ))}
        </div>

        {/* Layer Toggles */}
        <div className="flex flex-wrap gap-2 mb-4">
          {Object.entries(visibleLayers).map(([key, val]) => {
            const labels: Record<string, string> = { quakes: 'Earthquakes', volcanoes: 'Volcanoes', storms: 'Storms', fires: 'Wildfires', floods: 'Floods' };
            const colors: Record<string, string> = { quakes: '#f97316', volcanoes: '#a855f7', storms: '#06b6d4', fires: '#fb923c', floods: '#3b82f6' };
            return (
              <button key={key} type="button" onClick={() => setVisibleLayers(p => ({ ...p, [key]: !p[key as keyof typeof p] }))}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${val ? 'border-current' : 'border-slate-700 text-slate-500'}`}
                style={val ? { color: colors[key], borderColor: colors[key], background: `${colors[key]}15` } : {}}>
                {labels[key]}
              </button>
            );
          })}
        </div>

        {/* Map Container with Legend */}
        <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid #1e293b' }}>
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
              { color: '#3b82f6', label: 'Flood' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-2 mt-0.5">
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: item.color, display: 'inline-block' }} />
                <span className="text-slate-400">{item.label}</span>
              </div>
            ))}
          </div>
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 z-[1001]">
              <div className="text-slate-300 text-sm flex items-center gap-2"><RefreshCw size={16} className="animate-spin" /> Loading hazard feeds...</div>
            </div>
          )}
        </div>

        {/* Bottom Panels */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '1.5rem' }}>
          {/* Tropical Storms Panel */}
          <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3"><Wind size={18} className="text-cyan-400" /><h3 className="text-sm font-semibold text-cyan-300">Active Tropical Storms</h3></div>
            {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).length === 0 ? (
              <p className="text-slate-500 text-xs">No active tropical systems detected.</p>
            ) : (
              <div className="space-y-2">
                {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).map((s: any, i: number) => (
                  <button key={i} type="button" onClick={() => setSelectedHazard({ type: 'storm', ...s })} className="w-full text-left p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                    <div className="text-sm font-medium text-cyan-200">{s.name || 'Unnamed System'}</div>
                    <div className="text-xs text-slate-400">{s.category || 'Tropical'} · {typeof s.wind_speed === 'number' ? `${s.wind_speed} mph` : 'N/A'}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Wildfire Panel */}
          <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3"><Flame size={18} className="text-orange-400" /><h3 className="text-sm font-semibold text-orange-300">Wildfire Report</h3></div>
            {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).length === 0 ? (
              <p className="text-slate-500 text-xs">No active hotspot detections.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).slice(0, 20).map((f: any, i: number) => (
                  <button key={i} type="button" onClick={() => setSelectedHazard({ type: 'fire', ...f })} className="w-full text-left p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                    <div className="text-sm text-orange-200">{typeof f.lat === 'number' ? f.lat.toFixed(2) : '--'}, {typeof f.lon === 'number' ? f.lon.toFixed(2) : '--'}</div>
                    <div className="text-xs text-slate-400">Brightness: {typeof f.brightness === 'number' ? f.brightness.toFixed(0) + 'K' : 'N/A'} · {f.confidence || 'N/A'}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Flood Panel */}
          <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3"><Waves size={18} className="text-blue-400" /><h3 className="text-sm font-semibold text-blue-300">Flood Warnings</h3></div>
            {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).length === 0 ? (
              <p className="text-slate-500 text-xs">No active flood alerts.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).map((fl: any, i: number) => (
                  <button key={i} type="button" onClick={() => setSelectedHazard({ type: 'flood', ...fl })} className="w-full text-left p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                    <div className="text-sm text-blue-200">{fl.name || 'Flood Event'}</div>
                    <div className="text-xs text-slate-400">Severity: {fl.severity || 'N/A'} · {fl.date || 'N/A'}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Volcanic Alerts Panel */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '1rem' }}>
          <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3"><Mountain size={18} className="text-purple-400" /><h3 className="text-sm font-semibold text-purple-300">Volcanic Alerts</h3></div>
            {(Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : []).filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').length === 0 ? (
              <p className="text-slate-500 text-xs">No elevated volcanic activity.</p>
            ) : (
              <div className="space-y-2">
                {(Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : []).filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').map((v: any, i: number) => (
                  <button key={i} type="button" onClick={() => setSelectedHazard({ type: 'volcano', ...v })} className="w-full text-left p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                    <div className="text-sm text-purple-200">{v.name || 'Volcano'}</div>
                    <div className="text-xs text-slate-400">Alert Level: <span className="text-purple-300 font-medium">{v.alert_level}</span></div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent Earthquakes Panel */}
          <div style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3"><Activity size={18} className="text-orange-400" /><h3 className="text-sm font-semibold text-orange-300">Recent Earthquakes (M2.5+, 7-Day)</h3></div>
            {(Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : []).length === 0 ? (
              <p className="text-slate-500 text-xs">No M2.5+ earthquakes in the past 7 days.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : []).slice(0, 15).map((eq: any, i: number) => (
                  <button key={i} type="button" onClick={() => setSelectedHazard({ type: 'earthquake', ...eq })} className="w-full text-left p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-orange-200">M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}</span>
                      <span className="text-xs text-slate-500">{eq.time_str || ''}</span>
                    </div>
                    <div className="text-xs text-slate-400 truncate">{eq.place || 'Unknown location'}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detail Drill-Down Modal */}
      {selectedHazard && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={() => setSelectedHazard(null)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4 relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setSelectedHazard(null)} className="absolute top-3 right-3 text-slate-400 hover:text-white"><X size={18} /></button>
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle size={20} className="text-amber-400" />
              <h3 className="text-lg font-bold text-white capitalize">{selectedHazard.type} Detail</h3>
            </div>
            <div className="space-y-3 text-sm">
              {selectedHazard.type === 'earthquake' && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Magnitude</span><span className="text-white font-medium">M{typeof selectedHazard.magnitude === 'number' ? selectedHazard.magnitude.toFixed(1) : 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Depth</span><span className="text-white">{typeof selectedHazard.depth_km === 'number' ? selectedHazard.depth_km.toFixed(1) + ' km' : 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Location</span><span className="text-white text-right max-w-[200px] truncate">{selectedHazard.place || 'Unknown'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Time</span><span className="text-white">{selectedHazard.time_str || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Coordinates</span><span className="text-white">{typeof selectedHazard.lat === 'number' ? selectedHazard.lat.toFixed(2) : '--'}, {typeof selectedHazard.lon === 'number' ? selectedHazard.lon.toFixed(2) : '--'}</span></div>
                  <div className="pt-2 border-t border-slate-700 text-slate-300">Source: USGS M2.5+ Weekly Feed. Depth &lt;30km = shallow (orange), 30–100km = intermediate (red), &gt;100km = deep (purple).</div>
                </>
              )}
              {selectedHazard.type === 'volcano' && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Name</span><span className="text-white">{selectedHazard.name || 'Unknown'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Alert Level</span><span className="text-purple-300 font-medium uppercase">{selectedHazard.alert_level || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Coordinates</span><span className="text-white">{typeof selectedHazard.lat === 'number' ? selectedHazard.lat.toFixed(2) : '--'}, {typeof selectedHazard.lon === 'number' ? selectedHazard.lon.toFixed(2) : '--'}</span></div>
                  <div className="pt-2 border-t border-slate-700 text-slate-300">Source: USGS Volcano Hazards Program. Alert levels normalized for comparison.</div>
                </>
              )}
              {selectedHazard.type === 'storm' && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Name</span><span className="text-white">{selectedHazard.name || 'Unnamed'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Category</span><span className="text-cyan-300">{selectedHazard.category || 'Tropical'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Wind Speed</span><span className="text-white">{typeof selectedHazard.wind_speed === 'number' ? selectedHazard.wind_speed + ' mph' : 'N/A'}</span></div>
                  <div className="pt-2 border-t border-slate-700 text-slate-300">Source: NHC CurrentStorms.json + GDACS TC global feed.</div>
                </>
              )}
              {selectedHazard.type === 'fire' && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Latitude</span><span className="text-white">{typeof selectedHazard.lat === 'number' ? selectedHazard.lat.toFixed(4) : '--'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Longitude</span><span className="text-white">{typeof selectedHazard.lon === 'number' ? selectedHazard.lon.toFixed(4) : '--'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Brightness</span><span className="text-white">{typeof selectedHazard.brightness === 'number' ? selectedHazard.brightness.toFixed(0) + 'K' : 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Confidence</span><span className="text-white">{selectedHazard.confidence || 'N/A'}</span></div>
                  <div className="pt-2 border-t border-slate-700 text-slate-300">Source: NASA FIRMS VIIRS_SNPP_NRT global hotspot detection.</div>
                </>
              )}
              {selectedHazard.type === 'flood' && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Event</span><span className="text-white">{selectedHazard.name || 'Flood'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Severity</span><span className="text-blue-300">{selectedHazard.severity || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Date</span><span className="text-white">{selectedHazard.date || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Coordinates</span><span className="text-white">{typeof selectedHazard.lat === 'number' ? selectedHazard.lat.toFixed(2) : '--'}, {typeof selectedHazard.lon === 'number' ? selectedHazard.lon.toFixed(2) : '--'}</span></div>
                  <div className="pt-2 border-t border-slate-700 text-slate-300">Source: GDACS RSS flood event feed with coordinate extraction.</div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default HazardcenterLayoutCenterThreatMa_02;