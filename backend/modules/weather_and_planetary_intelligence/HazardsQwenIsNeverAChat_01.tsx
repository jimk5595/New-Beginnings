import React, { useCallback, useEffect, useRef, useState } from 'react';
const HazardsQwenIsNeverAChat_01:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [storms, setStorms] = useState<any[]>([]);
  const [floods, setFloods] = useState<any[]>([]);
  const [wildfires, setWildfires] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedHazard, setSelectedHazard] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'all' | 'seismic' | 'storm' | 'flood' | 'fire' | 'volcanic'>('all');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);

  const fetchHazards = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setEarthquakes(Array.isArray(data.earthquakes) ? data.earthquakes : []);
      setVolcanoes(Array.isArray(data.volcanoes) ? data.volcanoes : []);
      setStorms(Array.isArray(data.storms) ? data.storms : []);
      setFloods(Array.isArray(data.floods) ? data.floods : []);
      setWildfires(Array.isArray(data.wildfires) ? data.wildfires : []);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e: any) {
      setError(e.message || 'Failed to load hazard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHazards();
    const interval = setInterval(fetchHazards, 300000);
    return () => clearInterval(interval);
  }, [fetchHazards]);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    try {
      const map = L.map(mapRef.current, { zoomControl: true }).setView([20, 0], 2);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '©CartoDB',
        maxZoom: 18
      }).addTo(map);
      setTimeout(() => map.invalidateSize(), 150);
      markerLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    } catch (e) {
      console.error('Map init error:', e);
    }
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    const allMarkers: any[] = [];

    if (activeTab === 'all' || activeTab === 'seismic') {
      (Array.isArray(earthquakes) ? earthquakes : []).forEach((eq: any) => {
        if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
        const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
        const color = depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
        const radius = Math.max(4, (typeof eq.magnitude === 'number' ? eq.magnitude : 2) * 3);
        const marker = L.circleMarker([eq.lat, eq.lon], {
          color, fillColor: color, fillOpacity: 0.6, radius
        }).bindPopup(`<b>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}</b><br/>${eq.place || 'Unknown'}<br/>Depth: ${depth.toFixed(1)} km<br/>${eq.time_str || ''}`);
        allMarkers.push(marker);
      });
    }

    if (activeTab === 'all' || activeTab === 'volcanic') {
      (Array.isArray(volcanoes) ? volcanoes : []).forEach((v: any) => {
        if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
        const alert = typeof v.alert_level === 'string' ? v.alert_level.toLowerCase() : 'normal';
        if (alert === 'normal' || alert === 'background' || alert === 'unknown') return;
        const marker = L.circleMarker([v.lat, v.lon], {
          color: '#ec4899', fillColor: '#ec4899', fillOpacity: 0.5, radius: 8
        }).bindPopup(`<b>${v.name || 'Volcano'}</b><br/>Alert: ${v.alert_level}<br/>Status: ${v.status || 'N/A'}`);
        allMarkers.push(marker);
      });
    }

    if (activeTab === 'all' || activeTab === 'storm') {
      (Array.isArray(storms) ? storms : []).forEach((s: any) => {
        if (typeof s.lat !== 'number' || typeof s.lon !== 'number') return;
        const marker = L.circleMarker([s.lat, s.lon], {
          color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, radius: 10
        }).bindPopup(`<b>${s.name || 'Tropical System'}</b><br/>Category: ${s.category || 'N/A'}<br/>Wind: ${typeof s.wind_mph === 'number' ? s.wind_mph + ' mph' : 'N/A'}`);
        allMarkers.push(marker);
      });
    }

    if (activeTab === 'all' || activeTab === 'flood') {
      (Array.isArray(floods) ? floods : []).forEach((f: any) => {
        if (typeof f.lat !== 'number' || typeof f.lon !== 'number') return;
        const marker = L.circle([f.lat, f.lon], {
          color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, radius: 50000
        }).bindPopup(`<b>${f.name || 'Flood Event'}</b><br/>Severity: ${f.severity || 'N/A'}<br/>Date: ${f.date || 'N/A'}`);
        allMarkers.push(marker);
      });
    }

    if (activeTab === 'all' || activeTab === 'fire') {
      (Array.isArray(wildfires) ? wildfires : []).forEach((w: any) => {
        if (typeof w.lat !== 'number' || typeof w.lon !== 'number') return;
        const marker = L.circleMarker([w.lat, w.lon], {
          color: '#ef4444', fillColor: '#ff6b35', fillOpacity: 0.5, radius: 8
        }).bindPopup(`<b>${w.name || 'Fire'}</b><br/>Confidence: ${w.confidence || 'N/A'}<br/>Brightness: ${typeof w.brightness === 'number' ? w.brightness + 'K' : 'N/A'}`);
        allMarkers.push(marker);
      });
    }

    allMarkers.forEach(m => m.addTo(markerLayerRef.current));
  }, [earthquakes, volcanoes, storms, floods, wildfires, activeTab]);

  const runAiAnalysis = async () => {
    setAiLoading(true);
    setAiAnalysis(null);
    try {
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Analyze current global hazard conditions. Earthquakes: ${earthquakes.length} M2.5+ events this week. Active volcanoes with alerts: ${(Array.isArray(volcanoes) ? volcanoes : []).filter((v: any) => v.alert_level && v.alert_level.toLowerCase() !== 'normal').length}. Tropical storms: ${storms.length}. Flood events: ${floods.length}. Wildfire hotspots: ${wildfires.length}. Provide a concise multi-hazard risk assessment with geographic focus areas.`
        })
      });
      if (res.ok) {
        const data = await res.json();
        setAiAnalysis(data.response || data.message || 'Analysis complete.');
      } else {
        setAiAnalysis('AI analysis service temporarily unavailable.');
      }
    } catch {
      setAiAnalysis('AI analysis service temporarily unavailable.');
    } finally {
      setAiLoading(false);
    }
  };

  const getHazardCount = (type: string): number => {
    switch (type) {
      case 'seismic': return Array.isArray(earthquakes) ? earthquakes.length : 0;
      case 'volcanic': return (Array.isArray(volcanoes) ? volcanoes : []).filter((v: any) => v.alert_level && v.alert_level.toLowerCase() !== 'normal').length;
      case 'storm': return Array.isArray(storms) ? storms.length : 0;
      case 'flood': return Array.isArray(floods) ? floods.length : 0;
      case 'fire': return Array.isArray(wildfires) ? wildfires.length : 0;
      default: return 0;
    }
  };

  const totalHazards = ['seismic', 'volcanic', 'storm', 'flood', 'fire'].reduce((sum, t) => sum + getHazardCount(t), 0);

  if (loading && totalHazards === 0) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-slate-950 text-slate-300">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-red-500 mb-4"></div>
        <p className="text-lg font-semibold">Loading Global Hazard Intelligence...</p>
        <p className="text-sm text-slate-500 mt-1">Fetching USGS, NHC, GDACS feeds</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full min-h-screen bg-slate-950 text-slate-200 overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-800 bg-slate-900/80">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-500/20 rounded-lg">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Global Hazard Center</h1>
              <p className="text-xs text-slate-400">{totalHazards} active hazard signals · Last updated: {lastUpdated}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={fetchHazards} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs font-medium transition-colors">
              ↻ Refresh
            </button>
            <button
              onClick={runAiAnalysis}
              disabled={aiLoading}
              className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 rounded text-xs font-medium transition-colors flex items-center gap-1"
            >
              {aiLoading ? 'Analyzing...' : '🧠 AI Risk Assessment'}
            </button>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 px-6 py-4">
        {[
          { key: 'seismic', label: 'Earthquakes (7-Day)', count: getHazardCount('seismic'), color: 'orange', icon: '〰️' },
          { key: 'volcanic', label: 'Active Volcanoes', count: getHazardCount('volcanic'), color: 'pink', icon: '🌋' },
          { key: 'storm', label: 'Tropical Storms', count: getHazardCount('storm'), color: 'cyan', icon: '🌀' },
          { key: 'flood', label: 'Flood Events', count: getHazardCount('flood'), color: 'blue', icon: '🌊' },
          { key: 'fire', label: 'Fire Hotspots', count: getHazardCount('fire'), color: 'red', icon: '🔥' }
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setActiveTab(activeTab === item.key ? 'all' : item.key as any)}
            className={`p-3 rounded-lg border transition-all text-left ${
              activeTab === item.key
                ? 'border-' + item.color + '-500 bg-' + item.color + '-500/10'
                : 'border-slate-700 bg-slate-900 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className="text-lg">{item.icon}</span>
              <span className="text-2xl font-bold text-white">{item.count}</span>
            </div>
            <p className="text-xs text-slate-400">{item.label}</p>
          </button>
        ))}
      </div>

      {/* Tab Filter Bar */}
      <div className="px-6 pb-2 flex gap-2 flex-wrap">
        <button onClick={() => setActiveTab('all')} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTab === 'all' ? 'bg-slate-200 text-slate-900' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>All Hazards</button>
        <button onClick={() => setActiveTab('seismic')} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTab === 'seismic' ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Seismic</button>
        <button onClick={() => setActiveTab('volcanic')} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTab === 'volcanic' ? 'bg-pink-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Volcanic</button>
        <button onClick={() => setActiveTab('storm')} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTab === 'storm' ? 'bg-cyan-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Storms</button>
        <button onClick={() => setActiveTab('flood')} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTab === 'flood' ? 'bg-blue-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Floods</button>
        <button onClick={() => setActiveTab('fire')} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${activeTab === 'fire' ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Wildfires</button>
      </div>

      {/* Map */}
      <div className="px-6 pb-4">
        <div ref={mapRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} className="rounded-lg border border-slate-700 overflow-hidden relative">
          {/* Legend */}
          <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 backdrop-blur rounded-lg p-3 text-xs space-y-1 pointer-events-none">
            <p className="font-semibold text-white mb-1">Hazard Legend</p>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span> Shallow EQ (0–30 km)</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Intermediate EQ (30–100 km)</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span> Deep EQ (&gt;100 km)</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-pink-500 inline-block"></span> Volcanic Alert</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-cyan-500 inline-block"></span> Tropical Storm</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-blue-500 inline-block opacity-60"></span> Flood Zone</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-400 inline-block"></span> Fire Hotspot</div>
          </div>
        </div>
      </div>

      {/* AI Analysis Panel */}
      {(aiAnalysis || aiLoading) && (
        <div className="mx-6 mb-4 p-4 bg-purple-950/40 border border-purple-800/50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-purple-300">🧠 Multi-Hazard AI Risk Assessment</h3>
            <button onClick={() => { setAiAnalysis(null); setAiLoading(false); }} className="text-slate-400 hover:text-white text-xs">✕ Close</button>
          </div>
          {aiLoading ? (
            <div className="flex items-center gap-2 text-sm text-purple-400">
              <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-purple-400"></div>
              Analyzing cross-domain hazard convergence...
            </div>
          ) : (
            <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{aiAnalysis}</p>
          )}
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="mx-6 mb-4 p-3 bg-red-950/50 border border-red-800 rounded-lg flex items-center justify-between">
          <p className="text-sm text-red-300">⚠️ {error}</p>
          <button onClick={fetchHazards} className="text-xs bg-red-800 hover:bg-red-700 px-2 py-1 rounded">Retry</button>
        </div>
      )}

      {/* Data Lists */}
      <div className="px-6 pb-6 grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* Earthquakes */}
        {(activeTab === 'all' || activeTab === 'seismic') && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-orange-400">〰️ Recent Earthquakes (M2.5+, 7-Day)</h3>
              <span className="text-xs text-slate-500">{earthquakes.length} events</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
              {(Array.isArray(earthquakes) ? earthquakes : []).slice(0, 50).map((eq: any, i: number) => (
                <button
                  key={i}
                  onClick={() => {
                    if (mapInstanceRef.current && typeof eq.lat === 'number') {
                      mapInstanceRef.current.setView([eq.lat, eq.lon], 6);
                    }
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}</span>
                    <span className="text-xs text-slate-500">{eq.time_str || ''}</span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">{eq.place || 'Unknown location'}</p>
                  <p className="text-xs text-slate-500">Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '?'} km</p>
                </button>
              ))}
              {(Array.isArray(earthquakes) ? earthquakes : []).length === 0 && (
                <p className="px-4 py-6 text-sm text-slate-500 text-center">No M2.5+ earthquakes in past 7 days</p>
              )}
            </div>
          </div>
        )}

        {/* Volcanoes */}
        {(activeTab === 'all' || activeTab === 'volcanic') && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-pink-400">🌋 Active Volcanic Alerts</h3>
              <span className="text-xs text-slate-500">{getHazardCount('volcanic')} alerts</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
              {(Array.isArray(volcanoes) ? volcanoes : []).filter((v: any) => v.alert_level && v.alert_level.toLowerCase() !== 'normal' && v.alert_level.toLowerCase() !== 'background').slice(0, 30).map((v: any, i: number) => (
                <button
                  key={i}
                  onClick={() => {
                    if (mapInstanceRef.current && typeof v.lat === 'number') {
                      mapInstanceRef.current.setView([v.lat, v.lon], 8);
                    }
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">{v.name || 'Unnamed'}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${v.alert_level?.toLowerCase() === 'warning' ? 'bg-red-900 text-red-300' : v.alert_level?.toLowerCase() === 'watch' ? 'bg-yellow-900 text-yellow-300' : 'bg-blue-900 text-blue-300'}`}>{v.alert_level}</span>
                  </div>
                  <p className="text-xs text-slate-400">{v.country || 'International Waters'}</p>
                </button>
              ))}
              {getHazardCount('volcanic') === 0 && (
                <p className="px-4 py-6 text-sm text-slate-500 text-center">No active volcanic alerts</p>
              )}
            </div>
          </div>
        )}

        {/* Storms */}
        {(activeTab === 'all' || activeTab === 'storm') && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-cyan-400">🌀 Active Tropical Storms</h3>
              <span className="text-xs text-slate-500">{storms.length} systems</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
              {(Array.isArray(storms) ? storms : []).slice(0, 20).map((s: any, i: number) => (
                <button
                  key={i}
                  onClick={() => {
                    if (mapInstanceRef.current && typeof s.lat === 'number') {
                      mapInstanceRef.current.setView([s.lat, s.lon], 5);
                    }
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">{s.name || 'Unnamed System'}</span>
                    <span className="text-xs text-cyan-400">{s.category || 'Tropical'}</span>
                  </div>
                  <p className="text-xs text-slate-400">Winds: {typeof s.wind_mph === 'number' ? s.wind_mph + ' mph' : 'N/A'}</p>
                </button>
              ))}
              {storms.length === 0 && (
                <p className="px-4 py-6 text-sm text-slate-500 text-center">No active tropical storms worldwide</p>
              )}
            </div>
          </div>
        )}

        {/* Floods */}
        {(activeTab === 'all' || activeTab === 'flood') && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-blue-400">🌊 Flood Warnings</h3>
              <span className="text-xs text-slate-500">{floods.length} events</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
              {(Array.isArray(floods) ? floods : []).slice(0, 20).map((f: any, i: number) => (
                <button
                  key={i}
                  onClick={() => {
                    if (mapInstanceRef.current && typeof f.lat === 'number') {
                      mapInstanceRef.current.setView([f.lat, f.lon], 6);
                    }
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors"
                >
                  <span className="text-sm font-medium text-white">{f.name || 'Flood Event'}</span>
                  <p className="text-xs text-slate-400">Severity: {f.severity || 'N/A'} · {f.date || ''}</p>
                </button>
              ))}
              {floods.length === 0 && (
                <p className="px-4 py-6 text-sm text-slate-500 text-center">No active flood warnings</p>
              )}
            </div>
          </div>
        )}

        {/* Wildfires */}
        {(activeTab === 'all' || activeTab === 'fire') && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-red-400">🔥 Fire Hotspots</h3>
              <span className="text-xs text-slate-500">{wildfires.length} detections</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
              {(Array.isArray(wildfires) ? wildfires : []).slice(0, 30).map((w: any, i: number) => (
                <button
                  key={i}
                  onClick={() => {
                    if (mapInstanceRef.current && typeof w.lat === 'number') {
                      mapInstanceRef.current.setView([w.lat, w.lon], 7);
                    }
                  }}
                  className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">{w.name || `Hotspot ${w.lat?.toFixed(2)}, ${w.lon?.toFixed(2)}`}</span>
                    <span className="text-xs text-red-400">{typeof w.confidence === 'number' ? w.confidence + '%' : 'N/A'}</span>
                  </div>
                  <p className="text-xs text-slate-400">{typeof w.brightness === 'number' ? w.brightness + 'K brightness' : ''}</p>
                </button>
              ))}
              {wildfires.length === 0 && (
                <p className="px-4 py-6 text-sm text-slate-500 text-center">No active fire detections</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
export default HazardsQwenIsNeverAChat_01;