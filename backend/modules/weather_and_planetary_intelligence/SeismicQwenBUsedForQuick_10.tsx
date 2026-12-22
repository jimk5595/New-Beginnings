import React, { useCallback, useEffect, useRef, useState } from 'react';
const SeismicQwenBUsedForQuick_10:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [quickSummary, setQuickSummary] = useState<string>("");
  const [riskNarrative, setRiskNarrative] = useState<string>("");
  const [selectedDepthTier, setSelectedDepthTier] = useState<string>("all");
  const [mapRef, setMapRef] = useState<any>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const markerLayerRef = useRef<any>(null);

  const fetchSeismicData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (res.ok) {
        const data = await res.json();
        setEarthquakes(Array.isArray(data.earthquakes) ? data.earthquakes : []);
      }
    } catch (e) {
      setEarthquakes([]);
    }
  }, []);

  const fetchVolcanoData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/volcano/feed');
      if (res.ok) {
        const data = await res.json();
        setVolcanoes(Array.isArray(data.volcanoes) ? data.volcanoes : []);
      }
    } catch (e) {
      setVolcanoes([]);
    }
  }, []);

  const fetchPrecursorAnalysis = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) {
        const data = await res.json();
        setPrecursorData(data);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      await Promise.all([fetchSeismicData(), fetchVolcanoData(), fetchPrecursorAnalysis()]);
      setLoading(false);
    };
    loadAll();
    const interval = setInterval(fetchSeismicData, 300000);
    return () => clearInterval(interval);
  }, [fetchSeismicData, fetchVolcanoData, fetchPrecursorAnalysis]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapContainerRef.current, { zoomControl: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB'
    }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayerRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    setMapRef(map);
  }, [mapRef]);

  useEffect(() => {
    if (!mapRef || !markerLayerRef.current) return;
    const L = (window as any).L;
    markerLayerRef.current.clearLayers();
    const filtered = selectedDepthTier === "all" ? earthquakes :
      selectedDepthTier === "shallow" ? earthquakes.filter((eq: any) => eq.depth_km <= 30) :
      selectedDepthTier === "intermediate" ? earthquakes.filter((eq: any) => eq.depth_km > 30 && eq.depth_km <= 100) :
      earthquakes.filter((eq: any) => eq.depth_km > 100);
    filtered.forEach((eq: any) => {
      const color = eq.depth_km <= 30 ? '#f97316' : eq.depth_km <= 100 ? '#ef4444' : '#a855f7';
      const radius = Math.max(4, Math.min(18, eq.magnitude * 4));
      L.circleMarker([eq.lat, eq.lon], {
        color, fillColor: color, fillOpacity: 0.6, radius, weight: 1
      }).bindPopup(`<b>M${eq.magnitude}</b><br/>${eq.place}<br/>Depth: ${eq.depth_km}km<br/>${eq.time_str}`).addTo(markerLayerRef.current);
    });
    volcanoes.forEach((v: any) => {
      if (v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background') {
        L.circleMarker([v.lat, v.lon], {
          color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, radius: 10, weight: 2
        }).bindPopup(`<b>${v.name}</b><br/>Alert: ${v.alert_level}<br/>${v.country || ''}`).addTo(markerLayerRef.current);
      }
    });
  }, [earthquakes, volcanoes, mapRef, selectedDepthTier]);

  const generateQuickSummary = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/quick-summary', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setQuickSummary(data.summary || "No summary available.");
      }
    } catch (e) {
      setQuickSummary("Summary generation failed.");
    }
    setAiLoading(false);
  };

  const generateRiskNarrative = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) {
        const data = await res.json();
        setRiskNarrative(data.synthesis || "Narrative unavailable.");
      }
    } catch (e) {
      setRiskNarrative("Narrative generation failed.");
    }
    setAiLoading(false);
  };

  const shallowCount = earthquakes.filter((eq: any) => eq.depth_km <= 30).length;
  const intermediateCount = earthquakes.filter((eq: any) => eq.depth_km > 30 && eq.depth_km <= 100).length;
  const deepCount = earthquakes.filter((eq: any) => eq.depth_km > 100).length;
  const activeVolcanoes = volcanoes.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').length;
  const maxMag = earthquakes.length > 0 ? Math.max(...earthquakes.map((eq: any) => eq.magnitude)) : 0;

  const getDepthColor = (depth: number) => depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
  const stripMarkdown = (text: string) => text.replace(/\*\*(.*?)\*\*/g, '$1').replace(/\*(.*?)\*/g, '$1').replace(/^#{1,6}\s+/gm, '').trim();

  return (
    <div className="w-full flex flex-col gap-4 p-4 overflow-y-auto" style={{ minHeight: '100vh', background: '#0f172a' }}>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Gauge size={22} className="text-orange-400" />
          Seismic & Volcanic Intelligence
        </h2>
        <div className="flex gap-2">
          <button onClick={generateQuickSummary} disabled={aiLoading} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 disabled:opacity-50">
            Quick Summary (Qwen 7B)
          </button>
          <button onClick={generateRiskNarrative} disabled={aiLoading} className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-medium hover:bg-purple-500 disabled:opacity-50">
            Risk Narrative (Qwen 14B)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400">Total Events (7-Day M2.5+)</div>
          <div className="text-2xl font-bold text-white">{earthquakes.length}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400">Max Magnitude</div>
          <div className="text-2xl font-bold text-red-400">{typeof maxMag === 'number' ? maxMag.toFixed(1) : '--'}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400">Shallow (0–30 km)</div>
          <div className="text-2xl font-bold text-orange-400">{shallowCount}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400">Intermediate (30–100 km)</div>
          <div className="text-2xl font-bold text-red-400">{intermediateCount}</div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <div className="text-xs text-slate-400">Active Volcanoes</div>
          <div className="text-2xl font-bold text-cyan-400">{activeVolcanoes}</div>
        </div>
      </div>

      {(quickSummary || riskNarrative) && (
        <div className="bg-slate-800 rounded-lg p-4 border border-slate-600">
          <div className="flex items-center gap-2 mb-2">
            <Beaker size={16} className="text-purple-400" />
            <span className="text-sm font-semibold text-purple-300">AI Analysis Panel</span>
          </div>
          {quickSummary && (
            <div className="mb-3">
              <div className="text-xs text-blue-400 font-medium mb-1">Quick Summary (Qwen 7B):</div>
              <p className="text-sm text-slate-300 leading-relaxed">{stripMarkdown(quickSummary)}</p>
            </div>
          )}
          {riskNarrative && (
            <div>
              <div className="text-xs text-purple-400 font-medium mb-1">Cross-Domain Risk Narrative (Qwen 14B):</div>
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{stripMarkdown(riskNarrative)}</p>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 items-center">
        <span className="text-xs text-slate-400">Filter Depth:</span>
        {["all", "shallow", "intermediate", "deep"].map(tier => (
          <button key={tier} onClick={() => setSelectedDepthTier(tier)}
            className={`px-2 py-1 rounded text-xs ${selectedDepthTier === tier ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}>
            {tier.charAt(0).toUpperCase() + tier.slice(1)}
          </button>
        ))}
      </div>

      <div ref={mapContainerRef} className="rounded-lg border border-slate-700" style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />

      <div className="absolute bottom-4 left-4 bg-slate-900/90 rounded-lg p-2 text-xs pointer-events-none z-[1000]" style={{ position: 'relative', marginTop: '-3rem' }}>
        <div className="flex items-center gap-2 mb-1"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span><span className="text-slate-300">Shallow (0–30 km)</span></div>
        <div className="flex items-center gap-2 mb-1"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span><span className="text-slate-300">Intermediate (30–100 km)</span></div>
        <div className="flex items-center gap-2 mb-1"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span><span className="text-slate-300">Deep (&gt;100 km)</span></div>
        <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-cyan-500 inline-block"></span><span className="text-slate-300">Volcano Alert</span></div>
      </div>

      <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
        <div className="p-3 border-b border-slate-700">
          <h3 className="text-sm font-semibold text-white">Recent Earthquakes</h3>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {(Array.isArray(earthquakes) ? earthquakes : []).slice(0, 50).map((eq: any, idx: number) => (
            <div key={idx} className="flex items-center justify-between px-3 py-2 border-b border-slate-700/50 hover:bg-slate-700/30 cursor-pointer"
              onClick={() => mapRef?.setView([eq.lat, eq.lon], 8)}>
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold" style={{ color: getDepthColor(eq.depth_km) }}>M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}</span>
                <div>
                  <div className="text-sm text-slate-200">{eq.place || 'Unknown location'}</div>
                  <div className="text-xs text-slate-400">Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '?'} km</div>
                </div>
              </div>
              <div className="text-xs text-slate-500">{eq.time_str || ''}</div>
            </div>
          ))}
          {earthquakes.length === 0 && !loading && (
            <div className="p-4 text-center text-slate-400 text-sm">No recent M2.5+ events detected in the past 7 days.</div>
          )}
        </div>
      </div>

      {activeVolcanoes > 0 && (
        <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
          <div className="p-3 border-b border-slate-700">
            <h3 className="text-sm font-semibold text-white">Active Volcanic Alerts</h3>
          </div>
          <div className="max-h-48 overflow-y-auto">
            {volcanoes.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').map((v: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between px-3 py-2 border-b border-slate-700/50">
                <div>
                  <div className="text-sm text-cyan-300 font-medium">{v.name}</div>
                  <div className="text-xs text-slate-400">{v.country || 'International'}</div>
                </div>
                <span className="px-2 py-0.5 rounded text-xs bg-cyan-900/50 text-cyan-300 uppercase">{v.alert_level}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {precursorData?.synthesis && (
        <div className="bg-slate-800 rounded-lg p-4 border border-slate-600">
          <div className="flex items-center gap-2 mb-2">
            <Activity size={16} className="text-green-400" />
            <span className="text-sm font-semibold text-green-300">Latest Precursor Synthesis</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{stripMarkdown(precursorData.synthesis)}</p>
          {precursorData.timestamp && (
            <div className="mt-2 text-xs text-slate-500">Last updated: {new Date(precursorData.timestamp).toLocaleString()}</div>
          )}
        </div>
      )}

      {loading && (
        <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center z-50">
          <div className="text-white text-sm flex items-center gap-2">
            <Loader2 size={18} className="animate-spin" />
            Loading seismic intelligence...
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicQwenBUsedForQuick_10;