import React, { useCallback, useEffect, useRef, useState } from 'react';
const GlobalmapQwenIsNeverAChat_01:  React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapData, setMapData] = useState<any>(null);
  const [hazards, setHazards] = useState<any[]>([]);
  const [seismicEvents, setSeismicEvents] = useState<any[]>([]);
  const [stormSystems, setStormSystems] = useState<any[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [activeLayer, setActiveLayer] = useState<string>('all');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mapRes, hazardRes, seismicRes, stormRes] = await Promise.allSettled([
        fetch('/api/weather_and_planetary_intelligence/map/global'),
        fetch('/api/weather_and_planetary_intelligence/hazards/summary'),
        fetch('/api/weather_and_planetary_intelligence/seismic/feed'),
        fetch('/api/weather_and_planetary_intelligence/storms/active')
      ]);

      if (mapRes.status === 'fulfilled' && mapRes.value.ok) {
        const md = await mapRes.value.json();
        setMapData(md);
      } else {
        setMapData({ stations: [], fronts: [] });
      }

      if (hazardRes.status === 'fulfilled' && hazardRes.value.ok) {
        const hd = await hazardRes.value.json();
        setHazards(Array.isArray(hd?.events) ? hd.events : Array.isArray(hd) ? hd : []);
      }

      if (seismicRes.status === 'fulfilled' && seismicRes.value.ok) {
        const sd = await seismicRes.value.json();
        setSeismicEvents(Array.isArray(sd?.earthquakes) ? sd.earthquakes : []);
      }

      if (stormRes.status === 'fulfilled' && stormRes.value.ok) {
        const stD = await stormRes.value.json();
        setStormSystems(Array.isArray(stD?.storms) ? stD.storms : []);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load global map data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 300000);
    return () => clearInterval(interval);
  }, [fetchData]);

  useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([25, 0], 3);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      maxZoom: 18
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    markerLayerRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    return () => { map.remove(); leafletMapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = leafletMapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    const L = (window as any).L;
    if (!L) return;
    layer.clearLayers();

    if (activeLayer === 'all' || activeLayer === 'seismic') {
      (Array.isArray(seismicEvents) ? seismicEvents : []).forEach((eq: any) => {
        if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
        const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 10;
        const color = depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
        const radius = Math.max(4, Math.min(20, (eq.magnitude || 2) * 4));
        L.circleMarker([eq.lat, eq.lon], {
          radius, color, fillColor: color, fillOpacity: 0.6, weight: 1
        }).bindPopup(`<b>M${eq.magnitude?.toFixed(1)}</b><br/>${eq.place || 'Unknown'}<br/>Depth: ${depth.toFixed(1)} km<br/>${eq.time_str || ''}`).addTo(layer);
      });
    }

    if (activeLayer === 'all' || activeLayer === 'storms') {
      (Array.isArray(stormSystems) ? stormSystems : []).forEach((st: any) => {
        if (typeof st.lat !== 'number' || typeof st.lon !== 'number') return;
        L.circleMarker([st.lat, st.lon], {
          radius: 12, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, weight: 2
        }).bindPopup(`<b>${st.name || 'Unnamed Storm'}</b><br/>Category: ${st.category || 'N/A'}<br/>Wind: ${st.wind_mph || '--'} mph`).addTo(layer);
      });
    }

    if (activeLayer === 'all' || activeLayer === 'hazards') {
      (Array.isArray(hazards) ? hazards : []).forEach((hz: any) => {
        if (typeof hz.lat !== 'number' || typeof hz.lon !== 'number') return;
        let color = '#eab308';
        if (hz.type === 'wildfire') color = '#ef4444';
        else if (hz.type === 'flood') color = '#3b82f6';
        else if (hz.type === 'volcanic') color = '#a855f7';
        L.circleMarker([hz.lat, hz.lon], {
          radius: 8, color, fillColor: color, fillOpacity: 0.5, weight: 1
        }).bindPopup(`<b>${hz.name || hz.type || 'Hazard'}</b><br/>Severity: ${hz.severity || 'Unknown'}`).addTo(layer);
      });
    }
  }, [seismicEvents, stormSystems, hazards, activeLayer]);

  const triggerAIAnalysis = async () => {
    setAiLoading(true);
    setAiAnalysis(null);
    try {
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Analyze current global hazard conditions. Seismic events: ${seismicEvents.length}, Active storms: ${stormSystems.length}, Hazard alerts: ${hazards.length}. Provide a concise situational awareness briefing.`,
          model: 'default'
        })
      });
      if (res.ok) {
        const data = await res.json();
        setAiAnalysis(data?.response || data?.message || 'Analysis complete — no detailed response.');
      } else {
        setAiAnalysis('AI analysis service temporarily unavailable.');
      }
    } catch {
      setAiAnalysis('AI analysis failed — check connection.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-slate-950 text-slate-300">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-cyan-400 mb-4" />
        <p className="text-lg font-semibold">Loading Global Intelligence Map...</p>
        <p className="text-sm text-slate-500 mt-1">Fetching real-time hazard and seismic data</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-slate-950 text-slate-300 p-8">
        <div className="bg-red-900/30 border border-red-700 rounded-lg p-6 max-w-md text-center">
          <p className="text-red-400 font-bold text-lg mb-2">Module View Error</p>
          <code className="text-sm text-red-300 block mb-4">{error}</code>
          <button onClick={fetchData} className="px-4 py-2 bg-cyan-700 hover:bg-cyan-600 rounded text-white font-medium">Retry</button>
        </div>
      </div>
    );
  }

  const layers = ['all', 'seismic', 'storms', 'hazards'];
  const layerLabels: Record<string, string> = { all: 'All Layers', seismic: 'Seismic', storms: 'Storms', hazards: 'Hazards' };
  const layerColors: Record<string, string> = { all: 'bg-cyan-600', seismic: 'bg-orange-600', storms: 'bg-cyan-500', hazards: 'bg-yellow-600' };

  return (
    <div className="flex flex-col w-full min-h-screen bg-slate-950 text-slate-100 overflow-y-auto">
      <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-700 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Globe2 size={24} className="text-cyan-400" />
          <h1 className="text-xl font-bold tracking-tight">Global Real-Time Threat Map</h1>
        </div>
        <div className="flex items-center gap-2">
          {layers.map(l => (
            <button key={l} onClick={() => setActiveLayer(l)} className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${activeLayer === l ? `${layerColors[l]} text-white` : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
              {layerLabels[l]}
            </button>
          ))}
          <button onClick={fetchData} className="ml-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-md text-xs text-slate-300 flex items-center gap-1">
            <RefreshCcw size={14} /> Refresh
          </button>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row gap-4 p-4">
        <div className="flex-1 relative rounded-xl overflow-hidden border border-slate-700" style={{ height: '520px', maxHeight: '70vh' }}>
          <div ref={mapRef} className="w-full h-full" />
          <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 backdrop-blur rounded-lg p-3 text-xs space-y-1 pointer-events-none">
            <p className="font-bold text-slate-300 mb-1">Legend</p>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Shallow EQ (0–30km)</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Intermediate EQ (30–100km)</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block" /> Deep EQ (&gt;100km)</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-cyan-400 inline-block" /> Tropical Storm</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Wildfire</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-blue-500 inline-block" /> Flood</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-purple-600 inline-block" /> Volcanic Alert</div>
          </div>
        </div>

        <div className="w-full lg:w-80 flex flex-col gap-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
            <h2 className="text-sm font-bold text-slate-300 mb-3 flex items-center gap-2"><Activity size={16} className="text-orange-400" /> Live Counts</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-orange-400">{seismicEvents.length}</p>
                <p className="text-xs text-slate-500">Seismic Events (7d)</p>
              </div>
              <div className="bg-slate-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-cyan-400">{stormSystems.length}</p>
                <p className="text-xs text-slate-500">Active Storms</p>
              </div>
              <div className="bg-slate-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-yellow-400">{hazards.length}</p>
                <p className="text-xs text-slate-500">Hazard Alerts</p>
              </div>
              <div className="bg-slate-800 rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-emerald-400">{mapData?.stations?.length ?? 0}</p>
                <p className="text-xs text-slate-500">Stations Online</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex-1">
            <h2 className="text-sm font-bold text-slate-300 mb-3 flex items-center gap-2"><Beaker size={16} className="text-violet-400" /> AI Situational Briefing</h2>
            {!aiAnalysis && !aiLoading && (
              <button onClick={triggerAIAnalysis} className="w-full py-2.5 bg-violet-700 hover:bg-violet-600 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2">
                <Sparkles size={16} /> Generate AI Analysis
              </button>
            )}
            {aiLoading && (
              <div className="flex items-center gap-2 text-slate-400 text-sm py-3">
                <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-violet-400" /> Analyzing global patterns...
              </div>
            )}
            {aiAnalysis && (
              <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap bg-slate-800 rounded-lg p-3 max-h-64 overflow-y-auto">
                {aiAnalysis}
              </div>
            )}
          </div>

          {(activeLayer === 'all' || activeLayer === 'seismic') && seismicEvents.length > 0 && (
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
              <h2 className="text-sm font-bold text-slate-300 mb-2 flex items-center gap-2"><Zap size={16} className="text-red-400" /> Recent Seismic Activity</h2>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(Array.isArray(seismicEvents) ? seismicEvents : []).slice(0, 8).map((eq: any, i: number) => (
                  <div key={i} className="flex items-center justify-between bg-slate-800 rounded px-3 py-2 text-xs">
                    <span className="text-slate-300 truncate flex-1 mr-2">{eq.place || 'Unknown location'}</span>
                    <span className={`font-bold ${eq.magnitude >= 5 ? 'text-red-400' : eq.magnitude >= 4 ? 'text-orange-400' : 'text-yellow-400'}`}>M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '--'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(activeLayer === 'all' || activeLayer === 'storms') && stormSystems.length > 0 && (
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
              <h2 className="text-sm font-bold text-slate-300 mb-2 flex items-center gap-2"><Wind size={16} className="text-cyan-400" /> Active Storm Systems</h2>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(Array.isArray(stormSystems) ? stormSystems : []).slice(0, 6).map((st: any, i: number) => (
                  <div key={i} className="bg-slate-800 rounded px-3 py-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-cyan-300">{st.name || 'Unnamed'}</span>
                      <span className="text-slate-400">{st.category || 'Tropical'}</span>
                    </div>
                    <p className="text-slate-500 mt-1">Winds: {typeof st.wind_mph === 'number' ? `${Math.round(st.wind_mph)} mph` : '--'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default GlobalmapQwenIsNeverAChat_01;