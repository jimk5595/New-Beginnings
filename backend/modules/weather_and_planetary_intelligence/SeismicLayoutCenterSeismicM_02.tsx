import React, { useEffect, useMemo, useRef, useState } from 'react';
const SeismicLayoutCenterSeismicM_02:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [filterDepth, setFilterDepth] = useState<string>('all');
  const [filterMag, setFilterMag] = useState<number>(0);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const volcanoLayerRef = useRef<any>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [eqRes, volRes] = await Promise.all([
          fetch('/api/weather_and_planetary_intelligence/seismic/feed'),
          fetch('/api/weather_and_planetary_intelligence/volcano/feed')
        ]);
        if (eqRes.ok) {
          const eqData = await eqRes.json();
          setEarthquakes(Array.isArray(eqData.earthquakes) ? eqData.earthquakes : []);
        }
        if (volRes.ok) {
          const volData = await volRes.json();
          setVolcanoes(Array.isArray(volData.volcanoes) ? volData.volcanoes : []);
        }
      } catch (e) {
        console.error('Seismic fetch error:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
    const interval = setInterval(fetchData, 300000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM', maxZoom: 18
    }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayerRef.current = L.layerGroup().addTo(map);
    volcanoLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = (window as any).L;
    if (!map || !markerLayerRef.current || !L) return;
    markerLayerRef.current.clearLayers();
    const filtered = earthquakes.filter((eq: any) => {
      if (typeof eq.magnitude !== 'number' || eq.magnitude < filterMag) return false;
      if (filterDepth === 'shallow' && eq.depth_km > 30) return false;
      if (filterDepth === 'intermediate' && (eq.depth_km <= 30 || eq.depth_km > 100)) return false;
      if (filterDepth === 'deep' && eq.depth_km <= 100) return false;
      return true;
    });
    filtered.forEach((eq: any) => {
      if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
      const radius = Math.max(4, (eq.magnitude || 0) * 4);
      let color = '#f97316';
      if (eq.depth_km > 100) color = '#a855f7';
      else if (eq.depth_km > 30) color = '#ef4444';
      const marker = L.circleMarker([eq.lat, eq.lon], {
        radius, fillColor: color, fillOpacity: 0.6, color: color, weight: 1, opacity: 0.8
      });
      marker.bindPopup(`<div style="font-size:13px"><strong>M ${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}</strong><br/>${eq.place || 'Unknown'}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '?'} km<br/>${eq.time_str || ''}</div>`);
      marker.on('click', () => setSelectedEvent(eq));
      marker.addTo(markerLayerRef.current);
    });
  }, [earthquakes, filterDepth, filterMag]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = (window as any).L;
    if (!map || !volcanoLayerRef.current || !L) return;
    volcanoLayerRef.current.clearLayers();
    volcanoes.forEach((v: any) => {
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      const alertLevel = (v.alert_level || 'normal').toLowerCase();
      let color = '#22c55e';
      if (alertLevel === 'warning') color = '#ef4444';
      else if (alertLevel === 'watch') color = '#f97316';
      else if (alertLevel === 'advisory') color = '#eab308';
      const marker = L.circleMarker([v.lat, v.lon], {
        radius: 8, fillColor: color, fillOpacity: 0.7, color: color, weight: 2, opacity: 0.9
      });
      marker.bindPopup(`<div style="font-size:13px"><strong>🌋 ${v.name || 'Unknown'}</strong><br/>Alert: ${alertLevel.toUpperCase()}<br/>Elevation: ${typeof v.elevation_m === 'number' ? v.elevation_m + ' m' : 'N/A'}</div>`);
      marker.on('click', () => setSelectedEvent({ ...v, type: 'volcano' }));
      marker.addTo(volcanoLayerRef.current);
    });
  }, [volcanoes]);

  const depthCounts = useMemo(() => {
    let shallow = 0, intermediate = 0, deep = 0;
    earthquakes.forEach((eq: any) => {
      if (eq.depth_km <= 30) shallow++;
      else if (eq.depth_km <= 100) intermediate++;
      else deep++;
    });
    return { shallow, intermediate, deep };
  }, [earthquakes]);

  const magDistribution = useMemo(() => {
    const dist: Record<string, number> = { '0-1': 0, '1-2': 0, '2-3': 0, '3-4': 0, '4-5': 0, '5+': 0 };
    earthquakes.forEach((eq: any) => {
      const m = eq.magnitude || 0;
      if (m < 1) dist['0-1']++;
      else if (m < 2) dist['1-2']++;
      else if (m < 3) dist['2-3']++;
      else if (m < 4) dist['3-4']++;
      else if (m < 5) dist['4-5']++;
      else dist['5+']++;
    });
    return dist;
  }, [earthquakes]);

  const recentEvents = useMemo(() => {
    return [...earthquakes].sort((a, b) => (b.timestamp_ms || 0) - (a.timestamp_ms || 0)).slice(0, 15);
  }, [earthquakes]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full w-full bg-slate-900">
        <div className="text-slate-400 text-lg animate-pulse">Loading seismic data...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full h-full bg-slate-900 overflow-y-auto" style={{ minHeight: '100%' }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700 bg-slate-800/80">
        <div className="flex items-center gap-3">
          <Gauge size={22} className="text-orange-400" />
          <h2 className="text-lg font-bold text-white">Seismic & Volcanic Monitor</h2>
          <span className="text-xs text-slate-400 ml-2">{earthquakes.length} events (7-day M2.5+)</span>
        </div>
        <div className="flex items-center gap-2">
          <select value={filterDepth} onChange={(e) => setFilterDepth(e.target.value)} className="bg-slate-700 text-slate-200 text-xs rounded px-2 py-1 border border-slate-600">
            <option value="all">All Depths</option>
            <option value="shallow">Shallow (0–30 km)</option>
            <option value="intermediate">Intermediate (30–100 km)</option>
            <option value="deep">Deep (&gt;100 km)</option>
          </select>
          <select value={filterMag} onChange={(e) => setFilterMag(Number(e.target.value))} className="bg-slate-700 text-slate-200 text-xs rounded px-2 py-1 border border-slate-600">
            <option value={0}>All Magnitudes</option>
            <option value={2.5}>M2.5+</option>
            <option value={3}>M3.0+</option>
            <option value={4}>M4.0+</option>
            <option value={5}>M5.0+</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 px-4 py-3">
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400 mb-1">Total Events</div>
          <div className="text-2xl font-bold text-white">{earthquakes.length}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400 mb-1">Shallow (0–30 km)</div>
          <div className="text-2xl font-bold text-orange-400">{depthCounts.shallow}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400 mb-1">Intermediate (30–100 km)</div>
          <div className="text-2xl font-bold text-red-400">{depthCounts.intermediate}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400 mb-1">Deep (&gt;100 km)</div>
          <div className="text-2xl font-bold text-purple-400">{depthCounts.deep}</div>
        </div>
      </div>

      <div className="px-4 pb-3 relative">
        <div ref={mapRef} className="w-full rounded-lg border border-slate-700" style={{ height: '520px', maxHeight: '70vh' }} />
        <div className="absolute bottom-4 left-4 bg-slate-900/90 rounded-lg p-3 border border-slate-600 text-xs z-[1000]" style={{ pointerEvents: 'none' }}>
          <div className="font-semibold text-slate-300 mb-2">Depth Legend</div>
          <div className="flex items-center gap-2 mb-1"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#f97316' }}></span><span className="text-slate-300">Shallow (0–30 km)</span></div>
          <div className="flex items-center gap-2 mb-1"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#ef4444' }}></span><span className="text-slate-300">Intermediate (30–100 km)</span></div>
          <div className="flex items-center gap-2 mb-1"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#a855f7' }}></span><span className="text-slate-300">Deep (&gt;100 km)</span></div>
          <div className="border-t border-slate-600 mt-2 pt-2 font-semibold text-slate-300 mb-2">Volcanoes</div>
          <div className="flex items-center gap-2 mb-1"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#ef4444' }}></span><span className="text-slate-300">Warning</span></div>
          <div className="flex items-center gap-2 mb-1"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#f97316' }}></span><span className="text-slate-300">Watch</span></div>
          <div className="flex items-center gap-2 mb-1"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#eab308' }}></span><span className="text-slate-300">Advisory</span></div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{ background: '#22c55e' }}></span><span className="text-slate-300">Normal</span></div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 px-4 pb-4">
        <div className="bg-slate-800 rounded-lg border border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Magnitude Distribution</h3>
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={Object.entries(magDistribution).map(([range, count]) => ({ range, count }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="range" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #475569', borderRadius: 8, color: '#e2e8f0' }} />
                <Bar dataKey="count" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-slate-800 rounded-lg border border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Most Recent Events</h3>
          <div className="space-y-2 max-h-[200px] overflow-y-auto">
            {(Array.isArray(recentEvents) ? recentEvents : []).map((eq: any, i: number) => (
              <button key={i} onClick={() => setSelectedEvent(eq)} className="w-full text-left flex items-center justify-between px-3 py-2 rounded bg-slate-700/50 hover:bg-slate-700 transition-colors">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded ${typeof eq.magnitude === 'number' && eq.magnitude >= 4 ? 'bg-red-500/20 text-red-400' : typeof eq.magnitude === 'number' && eq.magnitude >= 3 ? 'bg-orange-500/20 text-orange-400' : 'bg-slate-600/50 text-slate-300'}`}>
                    M {typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}
                  </span>
                  <span className="text-xs text-slate-400 truncate">{eq.place || 'Unknown'}</span>
                </div>
                <span className="text-xs text-slate-500 whitespace-nowrap ml-2">{eq.time_str || ''}</span>
              </button>
            ))}
            {recentEvents.length === 0 && <div className="text-xs text-slate-500 italic">No recent events</div>}
          </div>
        </div>
      </div>

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setSelectedEvent(null)}>
          <div className="bg-slate-800 border border-slate-600 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">{selectedEvent.type === 'volcano' ? '🌋 Volcano Details' : '🔴 Earthquake Details'}</h3>
              <button onClick={() => setSelectedEvent(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
            </div>
            {selectedEvent.type === 'volcano' ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-400">Name:</span><span className="text-white font-medium">{selectedEvent.name || 'Unknown'}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Alert Level:</span><span className={`font-medium ${(selectedEvent.alert_level || '').toLowerCase() === 'warning' ? 'text-red-400' : (selectedEvent.alert_level || '').toLowerCase() === 'watch' ? 'text-orange-400' : 'text-green-400'}`}>{(selectedEvent.alert_level || 'NORMAL').toUpperCase()}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Elevation:</span><span className="text-white">{typeof selectedEvent.elevation_m === 'number' ? selectedEvent.elevation_m + ' m' : 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Coordinates:</span><span className="text-white">{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(2) : '?'}°, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(2) : '?'}°</span></div>
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-400">Magnitude:</span><span className="text-white font-bold">M {typeof selectedEvent.magnitude === 'number' ? selectedEvent.magnitude.toFixed(1) : '?'}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Location:</span><span className="text-white text-right max-w-[200px] truncate">{selectedEvent.place || 'Unknown'}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Depth:</span><span className="text-white">{typeof selectedEvent.depth_km === 'number' ? selectedEvent.depth_km.toFixed(1) : '?'} km</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Time (UTC):</span><span className="text-white">{selectedEvent.time_str || 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Coordinates:</span><span className="text-white">{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(4) : '?'}°, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(4) : '?'}°</span></div>
                {typeof selectedEvent.tsunami === 'boolean' && (
                  <div className="flex justify-between"><span className="text-slate-400">Tsunami Threat:</span><span className={selectedEvent.tsunami ? 'text-red-400 font-bold' : 'text-green-400'}>{selectedEvent.tsunami ? 'YES' : 'NO'}</span></div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicLayoutCenterSeismicM_02;