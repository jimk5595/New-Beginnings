import React, { useCallback, useEffect, useRef, useState } from 'react';



const SeismicAndVolcanicLayoutCenterSe_02:  React.FC = () => {
  const [eqData, setEqData] = useState<any>(null);
  const [volcanoData, setVolcanoData] = useState<any>(null);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [showQuakes, setShowQuakes] = useState(true);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [minMag, setMinMag] = useState(2.5);
  const mapRef = React.useRef<any>(null);
  const eqLayerRef = React.useRef<any>(null);
  const volLayerRef = React.useRef<any>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const fetchAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [eqRes, volRes, preRes] = await Promise.all([
        fetch('/api/weather_and_planetary_intelligence/seismic/feed'),
        fetch('/api/weather_and_planetary_intelligence/volcano/feed'),
        fetch('/api/weather_and_planetary_intelligence/precursor/analysis')
      ]);
      if (eqRes.ok) setEqData(await eqRes.json());
      else setError('Seismic feed temporarily unavailable from USGS.');
      if (volRes.ok) setVolcanoData(await volRes.json());
      if (preRes.ok) setPrecursorData(await preRes.json());
    } catch (e: any) {
      setError('Live seismic data temporarily unavailable — retry below.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 300000);
    const timeout = setTimeout(() => {
      setLoading(false);
      setError((prev) => prev ?? 'Data acquisition timed out after 10 seconds.');
    }, 10000);
    return () => { clearInterval(interval); clearTimeout(timeout); };
  }, [fetchAll]);

  const earthquakes: any[] = Array.isArray(eqData?.earthquakes) ? eqData.earthquakes : [];
  const volcanoes: any[] = Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [];
  const filteredQuakes = earthquakes.filter((q) => typeof q.magnitude === 'number' && q.magnitude >= minMag);
  const activeVolcanoes = volcanoes.filter((v) => {
    const lvl = String(v.alert_level || 'normal').toLowerCase();
    return lvl !== 'normal' && lvl !== 'background' && lvl !== '';
  });

  const depthColor = (depth: number): string => {
    if (depth <= 30) return '#f97316';
    if (depth <= 100) return '#ef4444';
    return '#8b5cf6';
  };
  const alertColor = (level: string): string => {
    const l = String(level || '').toLowerCase();
    if (l === 'warning') return '#ef4444';
    if (l === 'watch') return '#f97316';
    if (l === 'advisory') return '#eab308';
    return '#22c55e';
  };

  const mapCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    containerRef.current = node;
    const Lg = (window as any).L || (typeof L !== 'undefined' ? L : null);
    if (!Lg) return;
    const map = Lg.map(node, { worldCopyJump: true, minZoom: 2, maxZoom: 10 }).setView([20, 0], 2);
    Lg.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©OpenStreetMap ©CartoDB', maxZoom: 19
    }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    eqLayerRef.current = Lg.layerGroup().addTo(map);
    volLayerRef.current = Lg.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    if (!mapRef.current || !Lg) return;
    if (eqLayerRef.current) eqLayerRef.current.clearLayers();
    if (!showQuakes) return;
    filteredQuakes.forEach((q) => {
      if (typeof q.lat !== 'number' || typeof q.lon !== 'number') return;
      const marker = Lg.circleMarker([q.lat, q.lon], {
        radius: Math.max(3, (q.magnitude || 2.5) * 2.2),
        color: depthColor(q.depth_km ?? 10),
        fillColor: depthColor(q.depth_km ?? 10),
        fillOpacity: 0.55,
        weight: 1
      });
      marker.bindPopup(
        `<div style="font-size:12px"><strong>M${(q.magnitude ?? 0).toFixed(1)}</strong> — ${q.place || 'Unknown location'}<br/>Depth: ${(q.depth_km ?? 0).toFixed(1)} km<br/>${q.time_str || ''}</div>`
      );
      marker.on('click', () => setSelectedEvent({ type: 'earthquake', ...q }));
      marker.addTo(eqLayerRef.current);
    });
  }, [eqData, showQuakes, minMag]);

  useEffect(() => {
    if (!mapRef.current || !Lg) return;
    if (volLayerRef.current) volLayerRef.current.clearLayers();
    if (!showVolcanoes) return;
    activeVolcanoes.forEach((v) => {
      const lat = typeof v.lat === 'number' ? v.lat : parseFloat(v.latitude);
      const lon = typeof v.lon === 'number' ? v.lon : parseFloat(v.longitude);
      if (isNaN(lat) || isNaN(lon)) return;
      const lvl = String(v.alert_level || 'normal').toLowerCase();
      const marker = Lg.circleMarker([lat, lon], {
        radius: 8, color: alertColor(lvl), fillColor: alertColor(lvl), fillOpacity: 0.8, weight: 2
      });
      marker.bindPopup(
        `<div style="font-size:12px"><strong>🌋 ${v.name || v.volcano_name || 'Volcano'}</strong><br/>Alert: ${String(v.alert_level || '').toUpperCase()}<br/>${v.region || v.country || ''}</div>`
      );
      marker.on('click', () => setSelectedEvent({ type: 'volcano', ...v, lat, lon }));
      marker.addTo(volLayerRef.current);
    });
  }, [volcanoData, showVolcanoes]);

  const strongest = filteredQuakes.reduce((a: any, b: any) => ((b.magnitude || 0) > (a?.magnitude || 0) ? b : a), null);
  const synthesisText: string = precursorData?.synthesis || '';

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-950 text-slate-200" style={{ overflowY: 'auto' }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity size={22} className="text-orange-400" /> Seismic &amp; Volcanic Monitor
          </h2>
          <p className="text-xs text-slate-400 mt-1">USGS M2.5+ · Last 7 days · Live global feed</p>
        </div>
        <button onClick={fetchAll} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm transition-colors">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
          <div className="text-xs text-slate-400">Earthquakes (7-Day Total)</div>
          <div className="text-2xl font-bold text-orange-400">{eqData?.count ?? earthquakes.length}</div>
        </div>
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
          <div className="text-xs text-slate-400">Strongest Event</div>
          <div className="text-2xl font-bold text-red-400">{strongest ? `M${(strongest.magnitude ?? 0).toFixed(1)}` : '--'}</div>
          <div className="text-[10px] text-slate-500 truncate">{strongest?.place || ''}</div>
        </div>
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
          <div className="text-xs text-slate-400">Active Volcano Alerts</div>
          <div className="text-2xl font-bold text-yellow-400">{activeVolcanoes.length}</div>
        </div>
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
          <div className="text-xs text-slate-400">Displayed (≥M{minMag.toFixed(1)})</div>
          <div className="text-2xl font-bold text-purple-400">{filteredQuakes.length}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => setShowQuakes((p) => !p)} className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${showQuakes ? 'bg-orange-500/20 border-orange-500 text-orange-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
          Earthquakes {showQuakes ? 'ON' : 'OFF'}
        </button>
        <button onClick={() => setShowVolcanoes((p) => !p)} className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${showVolcanoes ? 'bg-red-500/20 border-red-500 text-red-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
          Volcanoes {showVolcanoes ? 'ON' : 'OFF'}
        </button>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          Min Magnitude
          <input type="range" min={2.5} max={7} step={0.5} value={minMag} onChange={(e) => setMinMag(parseFloat(e.target.value))} className="accent-orange-500" />
          <span className="text-orange-300 font-semibold">M{minMag.toFixed(1)}</span>
        </label>
      </div>

      {error && (
        <div className="rounded-lg bg-red-950/50 border border-red-800 px-3 py-2 text-sm text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchAll} className="underline text-red-200">Retry</button>
        </div>
      )}

      <div className="relative rounded-xl overflow-hidden border border-slate-800" style={{ height: '520px', width: '100%', maxHeight: '70vh' }}>
        <div ref={mapCallbackRef} style={{ height: '520px', width: '100%', maxHeight: '70vh' }} />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 z-[1100]">
            <div className="flex items-center gap-2 text-slate-300 text-sm"><Loader2 size={18} className="animate-spin" /> Loading global seismic map...</div>
          </div>
        )}
        <div className="absolute bottom-3 left-3 z-[1000] rounded-lg bg-slate-900/90 border border-slate-700 p-2.5 text-[11px] space-y-1" style={{ pointerEvents: 'none' }}>
          <div className="font-semibold text-slate-300 mb-1">Depth Legend</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#f97316' }} /> Shallow (0–30 km)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#ef4444' }} /> Intermediate (30–100 km)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#8b5cf6' }} /> Deep (&gt;100 km)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block border-2" style={{ borderColor: '#eab308', background: 'transparent' }} /> Volcano Alert (Warning/Watch/Advisory)</div>
        </div>
      </div>

      {selectedEvent && (
        <div className="rounded-xl bg-slate-900 border border-slate-700 p-4">
          <div className="flex items-start justify-between">
            <h3 className="font-bold text-white flex items-center gap-2">
              {selectedEvent.type === 'earthquake' ? <Activity size={16} className="text-orange-400" /> : <Flame size={16} className="text-red-400" />}
              {selectedEvent.type === 'earthquake' ? `M${(selectedEvent.magnitude ?? 0).toFixed(1)} — ${selectedEvent.place || 'Unknown'}` : `🌋 ${selectedEvent.name || selectedEvent.volcano_name || 'Volcano'}`}
            </h3>
            <button onClick={() => setSelectedEvent(null)} className="text-slate-400 hover:text-white"><X size={16} /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-sm">
            {selectedEvent.type === 'earthquake' ? (
              <>
                <div><div className="text-xs text-slate-500">Depth</div><div className="text-slate-200">{(selectedEvent.depth_km ?? 0).toFixed(1)} km</div></div>
                <div><div className="text-xs text-slate-500">Coordinates</div><div className="text-slate-200">{(selectedEvent.lat ?? 0).toFixed(3)}, {(selectedEvent.lon ?? 0).toFixed(3)}</div></div>
                <div><div className="text-xs text-slate-500">Time</div><div className="text-slate-200">{selectedEvent.time_str || '--'}</div></div>
                <div><div className="text-xs text-slate-500">Magnitude Type</div><div className="text-slate-200">{selectedEvent.magnitude_type || 'ml'}</div></div>
              </>
            ) : (
              <>
                <div><div className="text-xs text-slate-500">Alert Level</div><div style={{ color: alertColor(selectedEvent.alert_level) }}>{String(selectedEvent.alert_level || '').toUpperCase()}</div></div>
                <div><div className="text-xs text-slate-500">Region</div><div className="text-slate-200">{selectedEvent.region || selectedEvent.country || '--'}</div></div>
                <div><div className="text-xs text-slate-500">Coordinates</div><div className="text-slate-200">{(selectedEvent.lat ?? 0).toFixed(3)}, {(selectedEvent.lon ?? 0).toFixed(3)}</div></div>
                <div><div className="text-xs text-slate-500">Source</div><div className="text-slate-200">USGS VHP</div></div>
              </>
            )}
          </div>
        </div>
      )}

      <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
        <h3 className="font-semibold text-white flex items-center gap-2 mb-2"><Gauge size={16} className="text-purple-400" /> Cross-Domain Precursor Analysis</h3>
        {synthesisText ? (
          <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{synthesisText}</p>
        ) : (
          <p className="text-sm text-slate-500">{loading ? 'Synthesizing multi-domain precursor signals...' : 'Precursor synthesis temporarily unavailable.'}</p>
        )}
        {precursorData?.timestamp && (
          <div className="text-[10px] text-slate-500 mt-2">Last updated: {precursorData.timestamp}</div>
        )}
      </div>

      <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
        <h3 className="font-semibold text-white mb-2 text-sm">Recent Significant Events</h3>
        <div className="space-y-1.5 max-h-64 overflow-y-auto">
          {(Array.isArray(filteredQuakes) ? filteredQuakes : []).slice().sort((a: any, b: any) => (b.magnitude || 0) - (a.magnitude || 0)).slice(0, 12).map((q: any, i: number) => (
            <button key={i} onClick={() => { setSelectedEvent({ type: 'earthquake', ...q }); mapRef.current?.setView([q.lat, q.lon], 5); }} className="w-full flex items-center justify-between text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 transition-colors text-sm">
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: depthColor(q.depth_km ?? 10) }} />
                <span className="truncate text-slate-300">{q.place || 'Unknown location'}</span>
              </span>
              <span className="flex items-center gap-3 shrink-0 ml-2">
                <span className="text-xs text-slate-500">{q.time_str || ''}</span>
                <span className="font-bold text-orange-300">M{(q.magnitude ?? 0).toFixed(1)}</span>
              </span>
            </button>
          ))}
          {!loading && filteredQuakes.length === 0 && <div className="text-sm text-slate-500 px-2 py-1">No events at current magnitude filter.</div>}
        </div>
      </div>
    </div>
  );
};
export default SeismicAndVolcanicLayoutCenterSe_02;