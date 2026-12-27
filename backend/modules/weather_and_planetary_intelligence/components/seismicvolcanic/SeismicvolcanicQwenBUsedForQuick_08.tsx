import React, { useCallback, useEffect, useRef, useState } from 'react';



const SeismicvolcanicQwenBUsedForQuick_08:  React.FC = () => {
  const [seismicData, setSeismicData] = useState<any>(null);
  const [volcanoData, setVolcanoData] = useState<any>(null);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [precursorLoading, setPrecursorLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showQuakes, setShowQuakes] = useState(true);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredQuakes, setFilteredQuakes] = useState<any[]>([]);
  const [selectedAnomaly, setSelectedAnomaly] = useState<any>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'feed' | 'analysis'>('feed');

  const mapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<[number, number]>([20, 0]);

  const API_BASE = '/api/weather_and_planetary_intelligence';

  const buildHistogram = (earthquakes: any[]) => {
    const bins: Record<string, number> = {};
    (Array.isArray(earthquakes) ? earthquakes : []).forEach((eq: any) => {
      const mag = typeof eq.magnitude === 'number' ? Math.floor(eq.magnitude * 2) / 2 : 0;
      const label = mag.toFixed(1);
      bins[label] = (bins[label] || 0) + 1;
    });
    return Object.entries(bins)
      .sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]))
      .map(([mag, count]) => ({ magnitude: `M${mag}`, count }));
  };

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      setLoading(false);
      setError('Seismic telemetry timed out — retry.');
    }, 10000);
    try {
      const [sRes, vRes] = await Promise.all([
        fetch(`${API_BASE}/seismic/feed`),
        fetch(`${API_BASE}/volcano/feed`)
      ]);
      if (!sRes.ok && !vRes.ok) throw new Error('Both feeds failed');
      const sData = sRes.ok ? await sRes.json() : { earthquakes: [], count: 0 };
      const vData = vRes.ok ? await vRes.json() : { volcanoes: [], count: 0 };
      setSeismicData(sData);
      setVolcanoData(vData);
      setFilteredQuakes(Array.isArray(sData?.earthquakes) ? sData.earthquakes : []);
      setChartData(buildHistogram(sData?.earthquakes));
    } catch (e: any) {
      setError(e.message || 'Failed to load seismic data');
    } finally {
      clearTimeout(t);
      setLoading(false);
    }
  }, []);

  const fetchPrecursor = React.useCallback(async () => {
    setPrecursorLoading(true);
    try {
      const r = await fetch(`${API_BASE}/precursor/analysis`);
      if (r.ok) setPrecursorData(await r.json());
    } catch (e) {
      console.warn('Precursor analysis unavailable');
    } finally {
      setPrecursorLoading(false);
    }
  }, []);

  const refreshPrecursor = async () => {
    try {
      await fetch(`${API_BASE}/precursor/analysis`, { method: 'POST' });
      await fetchPrecursor();
    } catch (e) {
      console.warn('Precursor refresh failed');
    }
  };

  React.useEffect(() => {
    fetchData();
    fetchPrecursor();
    const id = setInterval(fetchData, 300000);
    return () => clearInterval(id);
  }, [fetchData, fetchPrecursor]);

  const applyFilter = () => {
    if (!searchTerm.trim()) {
      setFilteredQuakes(Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : []);
      return;
    }
    const term = searchTerm.toLowerCase();
    const filtered = (Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : []).filter(
      (eq: any) =>
        (eq.place && eq.place.toLowerCase().includes(term)) ||
        (typeof eq.magnitude === 'number' && eq.magnitude.toString().includes(term))
    );
    setFilteredQuakes(filtered);
  };

  // Initialize Leaflet map
  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const map = L?.map(node, {
      zoomControl: true,
      scrollWheelZoom: true,
      minZoom: 2,
      maxZoom: 8
    }).setView(centerRef.current, 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      subdomains: ['a', 'b', 'c']
    }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  // Plot markers when data changes
  useEffect(() => {
    if (!mapRef.current || !markerLayerRef.current) return;
    markerLayerRef.current.clearLayers();

    if (showQuakes) {
      (Array.isArray(filteredQuakes) ? filteredQuakes : []).forEach((eq: any) => {
        if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
        const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
        let color = '#f97316'; // shallow
        if (depth > 100) color = '#8b5cf6';
        else if (depth > 30) color = '#ef4444';
        const radius = Math.max(4, Math.min(18, (eq.magnitude || 0) * 2.6));
        L.circleMarker([eq.lat, eq.lon], {
          radius,
          fillColor: color,
          fillOpacity: 0.7,
          color: color,
          weight: 1
        })
          .bindPopup(
            `<div style="font-size:13px"><strong>M ${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</strong><br/>${eq.place || 'Unknown'}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>${eq.time_str || ''}</div>`
          )
          .addTo(markerLayerRef.current);
      });
    }

    if (showVolcanoes) {
      (Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : []).forEach((v: any) => {
        const alert = (v.alert_level || 'normal').toLowerCase();
        if (alert === 'normal' || alert === 'background') return;
        if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
        L.circleMarker([v.lat, v.lon], {
          radius: 10,
          fillColor: '#06b6d4',
          fillOpacity: 0.6,
          color: '#06b6d4',
          weight: 2
        })
          .bindPopup(
            `<div style="font-size:13px"><strong>${v.name || 'Volcano'}</strong><br/>Alert: ${(v.alert_level || 'Normal').toUpperCase()}<br/>${v.country || ''}</div>`
          )
          .addTo(markerLayerRef.current);
      });
    }
  }, [filteredQuakes, volcanoData, showQuakes, showVolcanoes]);

  const minutesAgo = precursorData?.timestamp
    ? Math.round((Date.now() - new Date(precursorData.timestamp).getTime()) / 60000)
    : null;

  const quakeCount = seismicData?.count ?? (Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes.length : 0);
  const volcanoCount = Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes?.filter((v: any) => {
    const a = (v.alert_level || 'normal').toLowerCase();
    return a !== 'normal' && a !== 'background';
  }).length : 0;

  const isSensorOffline = quakeCount === 0 && seismicData?.source_status === 'unavailable';

  const getDepthColor = (depth: number) => {
    if (depth > 100) return '#8b5cf6';
    if (depth > 30) return '#ef4444';
    return '#f97316';
  };

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-slate-950 text-slate-100">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-orange-400" />
            <h1 className="text-xl font-bold tracking-tight">Seismic & Volcanic Monitor</h1>
            {!isSensorOffline && quakeCount > 0 && (
              <span className="px-2 py-0.5 rounded text-xs bg-green-900/50 text-green-400 border border-green-800">LIVE</span>
            )}
            {isSensorOffline && (
              <span className="px-2 py-0.5 rounded text-xs bg-amber-900/50 text-amber-400 border border-amber-800">Awaiting telemetry</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('feed')}
              className={`px-3 py-1.5 rounded text-sm font-medium transition ${activeTab === 'feed' ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
            >
              Live Feed
            </button>
            <button
              onClick={() => setActiveTab('analysis')}
              className={`px-3 py-1.5 rounded text-sm font-medium transition ${activeTab === 'analysis' ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
            >
              Precursor Analysis
            </button>
            <button onClick={fetchData} className="p-2 rounded bg-slate-800 hover:bg-slate-700 transition" title="Refresh">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mx-6 mt-4 p-4 bg-red-900/40 border border-red-700 rounded-lg flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button onClick={fetchData} className="px-3 py-1 bg-red-700 text-white rounded text-sm hover:bg-red-600">Retry</button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity size={16} className="text-orange-400" />
            <span className="text-xs text-slate-400 uppercase tracking-wider">Earthquakes (7-Day M2.5+)</span>
          </div>
          <div className="text-3xl font-bold">{isSensorOffline ? '--' : quakeCount}</div>
          {isSensorOffline && <div className="text-xs text-amber-400 mt-1">Awaiting telemetry</div>}
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Mountain size={16} className="text-cyan-400" />
            <span className="text-xs text-slate-400 uppercase tracking-wider">Active Volcanoes</span>
          </div>
          <div className="text-3xl font-bold">{volcanoCount}</div>
          {volcanoCount > 0 && <div className="text-xs text-cyan-400 mt-1">Elevated alert levels</div>}
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Gauge size={16} className="text-purple-400" />
            <span className="text-xs text-slate-400 uppercase tracking-wider">Max Magnitude</span>
          </div>
          <div className="text-3xl font-bold">
            {(() => {
              const eqs = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
              const max = eqs?.reduce((m: number, e: any) => Math.max(m, e.magnitude || 0), 0);
              return max > 0 ? `M${max.toFixed(1)}` : '--';
            })()}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Clock size={16} className="text-blue-400" />
            <span className="text-xs text-slate-400 uppercase tracking-wider">Last Updated</span>
          </div>
          <div className="text-lg font-semibold">{new Date().toLocaleTimeString()}</div>
        </div>
      </div>

      {/* Search and Layer Controls */}
      <div className="px-6 pb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <input
            type="text"
            placeholder="Filter by location or magnitude..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applyFilter(); }}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
          />
        </div>
        <button onClick={applyFilter} className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm hover:bg-slate-700">
          Filter
        </button>
        <button
          onClick={() => setShowQuakes(p => !p)}
          className={`px-3 py-2 rounded-lg text-sm border transition ${showQuakes ? 'bg-orange-900/50 border-orange-600 text-orange-300' : 'bg-slate-800 border-slate-700 text-slate-500'}`}
        >
          🌍 Earthquakes {showQuakes ? 'ON' : 'OFF'}
        </button>
        <button
          onClick={() => setShowVolcanoes(p => !p)}
          className={`px-3 py-2 rounded-lg text-sm border transition ${showVolcanoes ? 'bg-cyan-900/50 border-cyan-600 text-cyan-300' : 'bg-slate-800 border-slate-700 text-slate-500'}`}
        >
          🌋 Volcanoes {showVolcanoes ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Main Content */}
      {activeTab === 'feed' && (
        <div className="px-6 pb-6 space-y-6">
          {/* Map */}
          <div className="relative rounded-xl overflow-hidden border border-slate-800">
            <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
            {/* Depth Legend */}
            <div style={{ position: 'absolute', bottom: 12, left: 12, zIndex: 1000, pointerEvents: 'none' }} className="bg-slate-900/90 backdrop-blur rounded-lg p-3 border border-slate-700">
              <div className="text-xs font-semibold text-slate-300 mb-2">DEPTH LEGEND</div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#f97316' }}></span>
                  <span className="text-slate-400">Shallow (0–30 km)</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#ef4444' }}></span>
                  <span className="text-slate-400">Intermediate (30–100 km)</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#8b5cf6' }}></span>
                  <span className="text-slate-400">Deep (&gt;100 km)</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#06b6d4' }}></span>
                  <span className="text-slate-400">Volcano Alert</span>
                </div>
              </div>
            </div>
          </div>

          {/* Magnitude Histogram */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-300 mb-3">Magnitude Distribution (7-Day)</h3>
            {chartData.length > 0 ? (
              <div style={{ width: '100%', height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="magnitude" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8 }} labelStyle={{ color: '#f1f5f9' }} />
                    <Bar dataKey="count" fill="#f97316" radius={[4, 4, 0, 0]} />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div style={{ height: 320 }} className="flex items-center justify-center text-slate-500">No events in window</div>
            )}
          </div>

          {/* Event List */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Recent Events ({filteredQuakes.length})</h3>
            </div>
            <div className="max-h-[500px] overflow-y-auto divide-y divide-slate-800">
              {(Array.isArray(filteredQuakes) ? filteredQuakes : []).slice(0, 50).map((eq: any, i: number) => (
                <div key={eq.event_id || i} className="px-4 py-3 hover:bg-slate-800/50 transition flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center text-sm font-bold shrink-0"
                    style={{ backgroundColor: `${getDepthColor(eq.depth_km || 0)}20`, color: getDepthColor(eq.depth_km || 0) }}
                  >
                    {typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{eq.place || 'Unknown Location'}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km · {eq.time_str || 'Unknown time'}
                    </div>
                    {eq.tsunami === 1 && (
                      <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] bg-red-900/50 text-red-400 rounded">TSUNAMI FLAG</span>
                    )}
                  </div>
                  {eq.url && (
                    <a href={eq.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:underline shrink-0">
                      USGS →
                    </a>
                  )}
                </div>
              ))}
              {(!Array.isArray(filteredQuakes) || filteredQuakes.length === 0) && (
                <div className="px-4 py-8 text-center text-slate-500 text-sm">
                  {loading ? 'Loading global seismic feed...' : 'No events match current filter'}
                </div>
              )}
            </div>
          </div>

          {/* Active Volcanoes */}
          {volcanoCount > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Mountain size={16} className="text-cyan-400" />
                  Active Volcanoes ({volcanoCount})
                </h3>
              </div>
              <div className="divide-y divide-slate-800">
                {(Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [])
                  .filter((v: any) => {
                    return a !== 'normal' && a !== 'background';
                  })
                  .map((v: any, i: number) => (
                    <div key={i} className="px-4 py-3 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-cyan-900/50 flex items-center justify-center">
                        <Mountain size={14} className="text-cyan-400" />
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium">{v.name || 'Unknown'}</div>
                        <div className="text-xs text-slate-400">{v.country || ''}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        (v.alert_level || '').toLowerCase() === 'warning' ? 'bg-red-900/50 text-red-400' :
                        (v.alert_level || '').toLowerCase() === 'watch' ? 'bg-orange-900/50 text-orange-400' :
                        'bg-yellow-900/50 text-yellow-400'
                      }`}>
                        {(v.alert_level || 'Normal').toUpperCase()}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Precursor Analysis Tab */}
      {activeTab === 'analysis' && (
        <div className="px-6 pb-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <AlertTriangle size={20} className="text-purple-400" />
              Cross-Domain Precursor Analysis
            </h2>
            <div className="flex items-center gap-2">
              {minutesAgo !== null && (
                <span className="text-xs text-slate-500">Last updated: {minutesAgo} min ago</span>
              )}
              <button
                onClick={refreshPrecursor}
                disabled={precursorLoading}
                className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 disabled:opacity-50 rounded text-sm transition"
              >
                {precursorLoading ? 'Analyzing...' : 'Refresh Analysis'}
              </button>
            </div>
          </div>

          {precursorLoading && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center">
              <RefreshCw size={24} className="animate-spin mx-auto text-purple-400 mb-2" />
              <span className="text-slate-400 text-sm">Running 7-persona convergence pipeline...</span>
            </div>
          )}

          {precursorData && (
            <>
              {/* Domain Reports */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(precursorData.domain_reports || {}).map(([persona, report]: [string, any]) => {
                  const hasAnomaly = typeof report === 'string' &&
                    /anomal|elevat|unusual|significant|warning|heightened|swarm/i.test(report);
                  return (
                    <button
                      key={persona}
                      onClick={() => setSelectedAnomaly({ persona, report, hasAnomaly })}
                      className={`text-left bg-slate-900 border rounded-xl p-4 transition hover:border-purple-500 ${hasAnomaly ? 'border-orange-600' : 'border-slate-800'}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-semibold text-slate-200">{persona}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${hasAnomaly ? 'bg-orange-900/50 text-orange-400' : 'bg-green-900/50 text-green-400'}`}>
                          {hasAnomaly ? 'ANOMALY' : 'NOMINAL'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-3">{typeof report === 'string' ? report.slice(0, 200) : 'No data'}</p>
                    </button>
                  );
                })}
              </div>

              {/* Synthesis */}
              {precursorData.synthesis && (
                <div className="bg-slate-900 border border-purple-800/50 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-purple-300 mb-3 flex items-center gap-2">
                    <Layers size={16} />
                    Convergence Synthesis — Dr. Lena Vance
                  </h3>
                  <div className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {precursorData.synthesis}
                  </div>
                </div>
              )}

              {/* Anomalies list */}
              {Array.isArray(precursorData.anomalies) && precursorData.anomalies.length > 0 && (
                <div className="bg-slate-900 border border-orange-800/50 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-orange-300 mb-3">Detected Anomalies ({precursorData.anomalies.length})</h3>
                  <div className="space-y-2">
                    {(Array.isArray(precursorData.anomalies) ? precursorData.anomalies : []).map((a: string, i: number) => (
                      <button
                        key={i}
                        onClick={() => setSelectedAnomaly({ anomaly: a, source: 'Convergence Engine' })}
                        className="block w-full text-left px-3 py-2 bg-orange-900/20 border border-orange-800/30 rounded-lg text-sm text-orange-200 hover:bg-orange-900/40 transition"
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {!precursorData && !precursorLoading && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-500">
              Precursor analysis not yet available. Click Refresh to initiate the 7-persona pipeline.
            </div>
          )}
        </div>
      )}

      {/* Anomaly Detail Modal */}
      {selectedAnomaly && ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60" onClick={() => setSelectedAnomaly(null)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-lg w-full mx-4 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">{selectedAnomaly.persona || 'Anomaly Detail'}</h3>
              <button onClick={() => setSelectedAnomaly(null)} className="p-1 hover:bg-slate-800 rounded">
                <X size={18} />
              </button>
            </div>
            {selectedAnomaly.hasAnomaly !== undefined && (
              <div className="mb-3">
                <span className={`px-2 py-1 rounded text-xs font-medium ${selectedAnomaly.hasAnomaly ? 'bg-orange-900/50 text-orange-400' : 'bg-green-900/50 text-green-400'}`}>
                  Status: {selectedAnomaly.hasAnomaly ? 'ANOMALY DETECTED' : 'NOMINAL'}
                </span>
              </div>
            )}
            <div className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
              {selectedAnomaly.report || selectedAnomaly.anomaly || 'No detail available'}
            </div>
            {selectedAnomaly.source && (
              <div className="mt-4 text-xs text-slate-500">Source: {selectedAnomaly.source}</div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
export default SeismicvolcanicQwenBUsedForQuick_08;