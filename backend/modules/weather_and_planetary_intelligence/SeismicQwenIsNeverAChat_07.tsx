import React, { useCallback, useEffect, useRef, useState } from 'react';
const SeismicQwenIsNeverAChat_07:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [precursorLoading, setPrecursorLoading] = useState(false);
  const [selectedQuake, setSelectedQuake] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'feed' | 'volcanoes' | 'analysis'>('feed');
  const [depthFilter, setDepthFilter] = useState<string>('all');
  const [magFilter, setMagFilter] = useState<number>(0);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const volcanoLayerRef = useRef<any>(null);

  const getDepthColor = (depth: number): string => {
    if (depth <= 30) return '#f97316';
    if (depth <= 100) return '#ef4444';
    return '#a855f7';
  };

  const getDepthLabel = (depth: number): string => {
    if (depth <= 30) return 'Shallow';
    if (depth <= 100) return 'Intermediate';
    return 'Deep';
  };

  const getMagColor = (mag: number): string => {
    if (mag >= 6) return '#dc2626';
    if (mag >= 5) return '#ea580c';
    if (mag >= 4) return '#f59e0b';
    return '#3b82f6';
  };

  const fetchSeismicData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (res.ok) {
        const data = await res.json();
        setEarthquakes(Array.isArray(data.earthquakes) ? data.earthquakes : []);
      }
    } catch {}
  }, []);

  const fetchVolcanoData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/volcano/feed');
      if (res.ok) {
        const data = await res.json();
        setVolcanoes(Array.isArray(data.volcanoes) ? data.volcanoes : []);
      }
    } catch {}
  }, []);

  const fetchPrecursorAnalysis = React.useCallback(async () => {
    setPrecursorLoading(true);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) {
        const data = await res.json();
        setPrecursorData(data);
      }
    } catch {}
    finally { setPrecursorLoading(false); }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchSeismicData(), fetchVolcanoData(), fetchPrecursorAnalysis()]);
      setLoading(false);
    };
    init();
    const interval = setInterval(fetchSeismicData, 300000);
    return () => clearInterval(interval);
  }, [fetchSeismicData, fetchVolcanoData, fetchPrecursorAnalysis]);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB',
      maxZoom: 18
    }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayerRef.current = L.layerGroup().addTo(map);
    volcanoLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerLayerRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    markerLayerRef.current.clearLayers();
    const filtered = earthquakes.filter(eq => {
      if (magFilter > 0 && eq.magnitude < magFilter) return false;
      if (depthFilter === 'shallow' && eq.depth_km > 30) return false;
      if (depthFilter === 'intermediate' && (eq.depth_km <= 30 || eq.depth_km > 100)) return false;
      if (depthFilter === 'deep' && eq.depth_km <= 100) return false;
      return true;
    });
    filtered.forEach((eq: any) => {
      const radius = Math.max(4, eq.magnitude * 4);
      const marker = L.circleMarker([eq.lat, eq.lon], {
        radius,
        fillColor: getMagColor(eq.magnitude),
        fillOpacity: 0.7,
        color: getDepthColor(eq.depth_km),
        weight: 2
      });
      marker.bindPopup(`
        <div style="font-family:sans-serif;min-width:200px">
          <strong style="font-size:14px">M${eq.magnitude}</strong> — ${eq.place || 'Unknown'}<br/>
          Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km (${getDepthLabel(eq.depth_km)})<br/>
          Time: ${eq.time_str || 'N/A'}<br/>
          Coords: ${eq.lat?.toFixed(2)}, ${eq.lon?.toFixed(2)}
        </div>
      `);
      marker.on('click', () => setSelectedQuake(eq));
      marker.addTo(markerLayerRef.current);
    });
  }, [earthquakes, depthFilter, magFilter]);

  useEffect(() => {
    if (!mapInstanceRef.current || !volcanoLayerRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    volcanoLayerRef.current.clearLayers();
    volcanoes.forEach((v: any) => {
      const alertLevel = (v.alert_level || 'normal').toLowerCase();
      if (alertLevel === 'normal' || alertLevel === 'background') return;
      const color = alertLevel === 'warning' ? '#dc2626' : alertLevel === 'watch' ? '#f97316' : '#eab308';
      const marker = L.circleMarker([v.lat, v.lon], {
        radius: 10,
        fillColor: color,
        fillOpacity: 0.8,
        color: '#fff',
        weight: 1
      });
      marker.bindPopup(`
        <div style="font-family:sans-serif">
          <strong>${v.name}</strong><br/>
          Alert: ${alertLevel.toUpperCase()}<br/>
          Country: ${v.country || 'N/A'}
        </div>
      `);
      marker.addTo(volcanoLayerRef.current);
    });
  }, [volcanoes]);

  const filteredQuakes = earthquakes.filter(eq => {
    if (magFilter > 0 && eq.magnitude < magFilter) return false;
    if (depthFilter === 'shallow' && eq.depth_km > 30) return false;
    if (depthFilter === 'intermediate' && (eq.depth_km <= 30 || eq.depth_km > 100)) return false;
    if (depthFilter === 'deep' && eq.depth_km <= 100) return false;
    return true;
  });

  const activeVolcanoes = volcanoes.filter(v => {
    const al = (v.alert_level || 'normal').toLowerCase();
    return al !== 'normal' && al !== 'background';
  });

  const anomalyCount = precursorData?.domain_reports
    ? Object.values(precursorData.domain_reports).filter((r: any) => {
        const txt = typeof r === 'string' ? r.toLowerCase() : '';
        return txt.includes('anomaly') || txt.includes('elevated') || txt.includes('unusual') || txt.includes('significant') || txt.includes('warning');
      }).length
    : 0;

  const domainPersonas = [
    { name: 'Dr. Aeris Caldwell', role: 'Atmospheric Physics' },
    { name: 'Terra Santos', role: 'Surface & Subsurface' },
    { name: 'Gale Hawthorne', role: 'Severe Weather' },
    { name: 'Marin Kai', role: 'Oceanic Coupling' },
    { name: 'Dr. Lena Vance', role: 'Geohazard Specialist' },
    { name: 'Julian Rourke', role: 'Space Weather' },
    { name: 'Bonnie Kensington', role: 'Planetary Tidal Forces' }
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-slate-950 text-slate-300">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-orange-500 mb-4"></div>
        <p className="text-lg">Loading seismic intelligence...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full min-h-screen bg-slate-950 text-slate-100 overflow-y-auto">
      {/* Header */}
      <div className="w-full bg-slate-900 border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <Activity size={28} className="text-orange-500" />
            <h1 className="text-2xl font-bold tracking-tight">Seismic & Volcanic Intelligence</h1>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2 bg-slate-800 rounded-lg px-3 py-1.5">
              <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse"></span>
              <span>{filteredQuakes.length} Events (M{magFilter}+, 7d)</span>
            </div>
            <div className="flex items-center gap-2 bg-slate-800 rounded-lg px-3 py-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500"></span>
              <span>{activeVolcanoes.length} Active Volcanoes</span>
            </div>
            {anomalyCount > 0 && (
              <div className="flex items-center gap-2 bg-red-900/40 border border-red-700 rounded-lg px-3 py-1.5 cursor-pointer" onClick={() => setActiveTab('analysis')}>
                <AlertTriangle size={14} className="text-red-400" />
                <span className="text-red-300">{anomalyCount} Domain Anomalies</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="w-full bg-slate-900/50 border-b border-slate-800 px-6 flex gap-1">
        {[
          { key: 'feed', label: 'Earthquake Feed', icon: <Activity size={16} /> },
          { key: 'volcanoes', label: 'Volcanic Monitor', icon: <Flame size={16} /> },
          { key: 'analysis', label: 'Cross-Domain Analysis', icon: <BrainCircuit size={16} /> }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.key
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="w-full bg-slate-900/30 border-b border-slate-800 px-6 py-3 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 uppercase tracking-wider">Min Magnitude:</span>
          {[0, 2.5, 4, 5, 6].map(m => (
            <button
              key={m}
              onClick={() => setMagFilter(m)}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                magFilter === m ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {m === 0 ? 'All' : `M${m}+`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 uppercase tracking-wider">Depth:</span>
          {[
            { key: 'all', label: 'All' },
            { key: 'shallow', label: 'Shallow (0–30km)' },
            { key: 'intermediate', label: 'Intermediate (30–100km)' },
            { key: 'deep', label: 'Deep (>100km)' }
          ].map(d => (
            <button
              key={d.key}
              onClick={() => setDepthFilter(d.key)}
              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                depthFilter === d.key ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => { fetchSeismicData(); fetchVolcanoData(); }}
          className="ml-auto flex items-center gap-1 px-3 py-1.5 bg-slate-800 rounded text-xs text-slate-300 hover:bg-slate-700"
        >
          <RefreshCw size={12} /> Refresh Data
        </button>
      </div>

      {/* Map Legend */}
      <div className="relative w-full">
        <div ref={mapRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
        {/* Depth Legend Overlay */}
        <div className="absolute bottom-4 left-4 bg-slate-900/90 backdrop-blur rounded-lg p-3 text-xs space-y-1.5 z-[1000]" style={{ pointerEvents: 'none' }}>
          <div className="font-semibold text-slate-300 mb-1">Depth Classification</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#f97316' }}></span> Shallow (0–30 km)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#ef4444' }}></span> Intermediate (30–100 km)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#a855f7' }}></span> Deep (&gt;100 km)</div>
          <div className="border-t border-slate-700 mt-2 pt-2 font-semibold text-slate-300 mb-1">Magnitude</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#3b82f6' }}></span> M2.5–3.9</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#f59e0b' }}></span> M4.0–4.9</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#ea580c' }}></span> M5.0–5.9</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#dc2626' }}></span> M6.0+</div>
          <div className="border-t border-slate-700 mt-2 pt-2 font-semibold text-slate-300 mb-1">Volcanoes</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#dc2626' }}></span> Warning</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#f97316' }}></span> Watch</div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: '#eab308' }}></span> Advisory</div>
        </div>
      </div>

      {/* Content Panels */}
      <div className="flex-1 w-full px-6 py-4">
        {/* EARTHQUAKE FEED TAB */}
        {activeTab === 'feed' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-200">Recent Earthquakes (M2.5+, Past 7 Days)</h2>
              <span className="text-sm text-slate-500">{filteredQuakes.length} events shown</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Array.isArray(filteredQuakes) ? filteredQuakes : []).slice(0, 60).map((eq, idx) => (
                <button
                  key={`${eq.lat}-${eq.lon}-${idx}`}
                  onClick={() => setSelectedQuake(eq)}
                  className={`bg-slate-900 border rounded-lg p-4 text-left transition-all hover:border-slate-600 ${
                    selectedQuake === eq ? 'border-orange-500 ring-1 ring-orange-500/30' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-xl font-bold" style={{ color: getMagColor(eq.magnitude) }}>
                      M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full" style={{
                      background: getDepthColor(eq.depth_km) + '20',
                      color: getDepthColor(eq.depth_km)
                    }}>
                      {getDepthLabel(eq.depth_km)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 truncate mb-1">{eq.place || 'Unknown location'}</p>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '?'} km deep</span>
                    <span>{eq.time_str || 'N/A'}</span>
                  </div>
                </button>
              ))}
            </div>
            {filteredQuakes.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                <Activity size={48} className="mx-auto mb-3 opacity-30" />
                <p>No earthquakes match the current filters.</p>
              </div>
            )}
          </div>
        )}

        {/* VOLCANO TAB */}
        {activeTab === 'volcanoes' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-200">Global Volcanic Monitoring</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Array.isArray(volcanoes) ? volcanoes : []).map((v, idx) => {
                const al = (v.alert_level || 'normal').toLowerCase();
                const isActive = al !== 'normal' && al !== 'background';
                return (
                  <div
                    key={`${v.name}-${idx}`}
                    className={`bg-slate-900 border rounded-lg p-4 ${isActive ? 'border-red-800/50' : 'border-slate-800'}`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Flame size={16} className={isActive ? 'text-red-500' : 'text-slate-600'} />
                        <span className="font-semibold text-slate-200">{v.name}</span>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        al === 'warning' ? 'bg-red-900/50 text-red-300' :
                        al === 'watch' ? 'bg-orange-900/50 text-orange-300' :
                        al === 'advisory' ? 'bg-yellow-900/50 text-yellow-300' :
                        'bg-slate-800 text-slate-500'
                      }`}>
                        {al.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400">{v.country || 'Location N/A'}</p>
                    {v.elevation && <p className="text-xs text-slate-500 mt-1">Elevation: {typeof v.elevation === 'number' ? v.elevation : '?'} m</p>}
                    {v.last_eruption && <p className="text-xs text-slate-500">Last eruption: {v.last_eruption}</p>}
                  </div>
                );
              })}
            </div>
            {volcanoes.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                <Flame size={48} className="mx-auto mb-3 opacity-30" />
                <p>No volcanic data available.</p>
              </div>
            )}
          </div>
        )}

        {/* CROSS-DOMAIN ANALYSIS TAB */}
        {activeTab === 'analysis' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-200">Cross-Domain Precursor Analysis</h2>
              <button
                onClick={fetchPrecursorAnalysis}
                disabled={precursorLoading}
                className="flex items-center gap-2 px-4 py-2 bg-orange-600 rounded-lg text-sm font-medium hover:bg-orange-700 disabled:opacity-50"
              >
                {precursorLoading ? (
                  <><Loader2 size={14} className="animate-spin" /> Analyzing...</>
                ) : (
                  <><RefreshCw size={14} /> Refresh Analysis</>
                )}
              </button>
            </div>

            {/* Convergence Summary */}
            {precursorData && (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-4 mb-3">
                  <div className={`text-2xl font-bold ${anomalyCount >= 3 ? 'text-red-400' : anomalyCount >= 1 ? 'text-orange-400' : 'text-green-400'}`}>
                    {anomalyCount}/7
                  </div>
                  <div className="text-sm text-slate-400">domains showing anomalous signals</div>
                </div>
                {precursorData.synthesis && (
                  <div className="bg-slate-800/50 rounded-lg p-4 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {precursorData.synthesis}
                  </div>
                )}
              </div>
            )}

            {/* Persona Debate Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {domainPersonas.map(persona => {
                const report = precursorData?.domain_reports?.[persona.name] || '';
                const hasAnomaly = report.toLowerCase().includes('anomaly') || report.toLowerCase().includes('elevated') || report.toLowerCase().includes('unusual') || report.toLowerCase().includes('significant');
                return (
                  <div
                    key={persona.name}
                    className={`bg-slate-900 border rounded-lg p-4 ${hasAnomaly ? 'border-orange-700/50' : 'border-slate-800'}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <span className="font-semibold text-slate-200">{persona.name}</span>
                        <p className="text-xs text-slate-500">{persona.role}</p>
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                        hasAnomaly ? 'bg-orange-900/50 text-orange-300' : 'bg-green-900/30 text-green-400'
                      }`}>
                        {hasAnomaly ? 'ELEVATED' : 'NOMINAL'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {report || 'Awaiting analysis...'}
                    </p>
                  </div>
                );
              })}
            </div>

            {!precursorData && !precursorLoading && (
              <div className="text-center py-12 text-slate-500">
                <BrainCircuit size={48} className="mx-auto mb-3 opacity-30" />
                <p>Precursor analysis not yet generated.</p>
                <button
                  onClick={fetchPrecursorAnalysis}
                  className="mt-3 px-4 py-2 bg-orange-600 rounded-lg text-sm"
                >
                  Run Analysis Now
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected Quake Detail Panel */}
      {selectedQuake && (
        <div className="fixed inset-0 z-50 flex items-end justify-end p-6" style={{ pointerEvents: 'none' }}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-sm w-full shadow-2xl" style={{ pointerEvents: 'auto' }}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-slate-100">Event Detail</h3>
              <button onClick={() => setSelectedQuake(null)} className="text-slate-500 hover:text-slate-300">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Magnitude</span>
                <span className="font-bold" style={{ color: getMagColor(selectedQuake.magnitude) }}>
                  M{typeof selectedQuake.magnitude === 'number' ? selectedQuake.magnitude.toFixed(1) : '?'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Location</span>
                <span className="text-slate-200 text-right max-w-[200px] truncate">{selectedQuake.place || 'Unknown'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Depth</span>
                <span className="text-slate-200">{typeof selectedQuake.depth_km === 'number' ? selectedQuake.depth_km.toFixed(1) : '?'} km ({getDepthLabel(selectedQuake.depth_km)})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Time</span>
                <span className="text-slate-200">{selectedQuake.time_str || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Coordinates</span>
                <span className="text-slate-200">{typeof selectedQuake.lat === 'number' ? selectedQuake.lat.toFixed(3) : '?'}, {typeof selectedQuake.lon === 'number' ? selectedQuake.lon.toFixed(3) : '?'}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicQwenIsNeverAChat_07;