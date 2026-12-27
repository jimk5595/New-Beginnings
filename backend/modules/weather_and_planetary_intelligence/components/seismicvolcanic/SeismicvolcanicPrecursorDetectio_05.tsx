import React, { useCallback, useEffect, useRef, useState } from 'react';



const SeismicvolcanicPrecursorDetectio_05:  React.FC = () => {
  const [seismicData, setSeismicData] = useState<any>(null);
  const [volcanoData, setVolcanoData] = useState<any>(null);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [precursorLoading, setPrecursorLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [precursorError, setPrecursorError] = useState<string | null>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<any>(null);
  const [showQuakes, setShowQuakes] = useState(true);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [magFilter, setMagFilter] = useState(2.5);
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'map' | 'list' | 'histogram'>('map');

  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const volcanoLayerRef = useRef<L.LayerGroup | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<[number, number]>([20, 0]);

  const API_BASE = '/api/weather_and_planetary_intelligence';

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
      if (sRes.ok) {
        const sData = await sRes.json();
        setSeismicData(sData);
      } else {
        setSeismicData({ earthquakes: [], count: 0, source_status: 'unavailable' });
      }
      if (vRes.ok) {
        const vData = await vRes.json();
        setVolcanoData(vData);
      } else {
        setVolcanoData({ volcanoes: [], count: 0, source_status: 'unavailable' });
      }
    } catch (e) {
      setError('Failed to load seismic data — check connection.');
      setSeismicData({ earthquakes: [], count: 0, source_status: 'unavailable' });
      setVolcanoData({ volcanoes: [], count: 0, source_status: 'unavailable' });
    } finally {
      clearTimeout(t);
      setLoading(false);
    }
  }, []);

  const fetchPrecursor = React.useCallback(async () => {
    setPrecursorLoading(true);
    setPrecursorError(null);
    try {
      const r = await fetch(`${API_BASE}/precursor/analysis`);
      if (r.ok) setPrecursorData(await r.json());
      else setPrecursorError('Precursor analysis unavailable');
    } catch (e) {
      setPrecursorError('Precursor analysis unavailable');
    } finally {
      setPrecursorLoading(false);
    }
  }, []);

  const refreshPrecursor = async () => {
    setPrecursorLoading(true);
    try {
      if (r.ok) setPrecursorData(await r.json());
    } catch (e) {
      setPrecursorError('Refresh failed');
    } finally {
      setPrecursorLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    fetchPrecursor();
    const id = setInterval(fetchData, 300000);
    return () => clearInterval(id);
  }, [fetchData, fetchPrecursor]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L?.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true,
      minZoom: 2,
      maxZoom: 8
    }).setView(centerRef.current, 2);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    volcanoLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerLayerRef.current || !volcanoLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    volcanoLayerRef.current.clearLayers();

    if (showQuakes) {
      const quakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
      quakes?.forEach((eq: any) => {
        if ((eq.magnitude || 0) < magFilter) return;
        if (searchTerm && !(eq.place || '').toLowerCase().includes(searchTerm.toLowerCase())) return;
        const depth = eq.depth_km || 0;
        let color = '#f97316';
        if (depth > 100) color = '#8b5cf6';
        else if (depth > 30) color = '#ef4444';
        const radius = Math.max(4, Math.min(18, (eq.magnitude || 0) * 2.6));
        L.circleMarker([eq.lat, eq.lon], {
          radius,
          fillColor: color,
          color: color,
          weight: 1,
          opacity: 0.8,
          fillOpacity: 0.5
        })
          .bindPopup(`
            <div style="font-size:13px;min-width:200px">
              <strong>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</strong> — ${eq.place || 'Unknown'}<br/>
              Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>
              Time: ${eq.time_str || 'N/A'}<br/>
              ${eq.tsunami ? '<span style="color:#ef4444">⚠ Tsunami Potential</span><br/>' : ''}
              ${eq.alert ? `<span style="color:#f97316">Alert: ${eq.alert}</span>` : ''}
            </div>
          `)
          .addTo(markerLayerRef.current!);
      });
    }

    if (showVolcanoes) {
      const volcanoes = Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [];
      volcanoes?.forEach((v: any) => {
        const alertLevel = (v.alert_level || 'normal').toLowerCase();
        if (alertLevel === 'normal' || alertLevel === 'background') return;
        let vColor = '#06b6d4';
        if (alertLevel === 'warning') vColor = '#ef4444';
        else if (alertLevel === 'watch') vColor = '#f97316';
        L.circleMarker([v.lat, v.lon], {
          radius: 10,
          fillColor: vColor,
          color: vColor,
          weight: 2,
          opacity: 0.9,
          fillOpacity: 0.6
        })
          .bindPopup(`
            <div style="font-size:13px;min-width:180px">
              <strong>${v.name || 'Unknown'}</strong><br/>
              Alert: <span style="color:${vColor};text-transform:capitalize">${alertLevel}</span><br/>
              Aviation: ${(v.aviation_level || 'N/A')}<br/>
              Last Eruption: ${v.last_eruption || 'N/A'}
            </div>
          `)
          .addTo(volcanoLayerRef.current!);
      });
    }
  }, [seismicData, volcanoData, showQuakes, showVolcanoes, magFilter, searchTerm]);

  useEffect(() => {
    if (!mapRef.current) return;
    if (showQuakes && markerLayerRef.current) {
      mapRef.current.addLayer(markerLayerRef.current);
    } else if (markerLayerRef.current) {
      mapRef.current.removeLayer(markerLayerRef.current);
    }
  }, [showQuakes]);

  useEffect(() => {
    if (!mapRef.current) return;
    if (showVolcanoes && volcanoLayerRef.current) {
      mapRef.current.addLayer(volcanoLayerRef.current);
    } else if (volcanoLayerRef.current) {
      mapRef.current.removeLayer(volcanoLayerRef.current);
    }
  }, [showVolcanoes]);

  const applyFilter = () => {};

  const quakeCount = seismicData?.count ?? (Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes.length : 0);
  const activeVolcanoes = (Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : []).filter((v: any) => {
    const a = (v.alert_level || 'normal').toLowerCase();
    return a === 'warning' || a === 'watch' || a === 'advisory';
  }).length;

  const isTelemetryDown = quakeCount === 0 && seismicData?.source_status === 'unavailable';

  const chartData: { bucket: string; count: number }[] = (() => {
    const buckets: Record<string, number> = { 'M2.5–3.0': 0, 'M3.0–4.0': 0, 'M4.0–5.0': 0, 'M5.0–6.0': 0, 'M6.0+': 0 };
    quakes?.forEach((eq: any) => {
      const m = eq.magnitude || 0;
      if (m < 3) buckets['M2.5–3.0']++;
      else if (m < 4) buckets['M3.0–4.0']++;
      else if (m < 5) buckets['M4.0–5.0']++;
      else if (m < 6) buckets['M5.0–6.0']++;
      else buckets['M6.0+']++;
    });
    return Object.entries(buckets).map(([bucket, count]) => ({ bucket, count }));
  })();

  const minutesAgo = precursorData?.timestamp
    ? Math.round((Date.now() - new Date(precursorData.timestamp).getTime()) / 60000)
    : null;

  const anomalies: any[] = Array.isArray(precursorData?.anomalies) ? precursorData.anomalies : [];
  const domainReports: Record<string, string> = precursorData?.domain_reports || {};

  const getDepthColor = (depth: number): string => {
    if (depth > 100) return '#8b5cf6';
    if (depth > 30) return '#ef4444';
    return '#f97316';
  };

  const recentQuakes = (Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [])
    .slice(0, 50);

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-slate-950 text-slate-100">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-red-400" />
            <div>
              <h1 className="text-xl font-bold text-white">Seismic & Volcanic Monitoring</h1>
              <p className="text-xs text-slate-400">Real-time earthquake tracking · Volcano alerts · Cross-domain precursor detection</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { fetchData(); fetchPrecursor(); }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm transition-colors"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mx-6 mt-4 p-4 bg-red-900/40 border border-red-700 rounded-lg flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button onClick={fetchData} className="px-3 py-1 bg-red-700 hover:bg-red-600 rounded text-sm">Retry</button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6">
        <div className={`p-4 rounded-xl border ${isTelemetryDown ? 'bg-amber-900/20 border-amber-700' : 'bg-slate-900 border-slate-800'}`}>
          <div className="flex items-center gap-2 mb-2">
            <Gauge size={16} className={isTelemetryDown ? 'text-amber-400' : 'text-orange-400'} />
            <span className="text-xs text-slate-400 uppercase tracking-wide">Earthquakes (7-Day M2.5+)</span>
          </div>
          <div className="text-3xl font-bold">
            {isTelemetryDown ? <span className="text-amber-400 text-lg">Awaiting telemetry</span> : quakeCount}
          </div>
          {!isTelemetryDown && quakeCount > 0 && (
            <div className="mt-1 text-xs text-slate-500">
              USGS feed · No cap applied
            </div>
          )}
        </div>

        <div className={`p-4 rounded-xl border ${activeVolcanoes === 0 ? 'bg-slate-900 border-slate-800' : 'bg-cyan-900/20 border-cyan-700'}`}>
          <div className="flex items-center gap-2 mb-2">
            <Mountain size={16} className={activeVolcanoes > 0 ? 'text-cyan-400' : 'text-slate-500'} />
            <span className="text-xs text-slate-400 uppercase tracking-wide">Active Volcanoes</span>
          </div>
          <div className="text-3xl font-bold">{activeVolcanoes}</div>
          {activeVolcanoes > 0 && (
            <div className="mt-1 text-xs text-cyan-400">Warning/Watch/Advisory active</div>
          )}
        </div>

        <div className="p-4 rounded-xl border bg-slate-900 border-slate-800">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} className="text-purple-400" />
            <span className="text-xs text-slate-400 uppercase tracking-wide">Precursor Signals</span>
          </div>
          <div className="text-3xl font-bold">{anomalies.length}</div>
          {anomalies.length > 0 && (
            <div className="mt-1 text-xs text-purple-400">Cross-domain anomalies detected</div>
          )}
        </div>

        <div className="p-4 rounded-xl border bg-slate-900 border-slate-800">
          <div className="flex items-center gap-2 mb-2">
            <Clock size={16} className="text-blue-400" />
            <span className="text-xs text-slate-400 uppercase tracking-wide">Analysis Status</span>
          </div>
          <div className="text-lg font-semibold">
            {precursorLoading ? (
              <span className="text-blue-400 animate-pulse">Computing...</span>
            ) : minutesAgo !== null ? (
              <span>Last updated: {minutesAgo} min ago</span>
            ) : (
              <span className="text-slate-500">Pending</span>
            )}
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="px-6 pb-4 flex flex-wrap items-center gap-3">
        <div className="relative">
          <input
            type="text"
            placeholder="Filter by location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applyFilter(); }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-sm w-64 focus:outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={magFilter}
          onChange={(e) => setMagFilter(parseFloat(e.target.value))}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm"
        >
          <option value={2.5}>M2.5+</option>
          <option value={3.0}>M3.0+</option>
          <option value={4.0}>M4.0+</option>
          <option value={5.0}>M5.0+</option>
        </select>
        <div className="flex gap-2 ml-auto">
          <button
            onClick={() => setShowQuakes(p => !p)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${showQuakes ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-400'}`}
          >
            Earthquakes
          </button>
          <button
            onClick={() => setShowVolcanoes(p => !p)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${showVolcanoes ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'}`}
          >
            Volcanoes
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="px-6 pb-2 flex gap-1">
        {(['map', 'list', 'histogram'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-t-lg text-sm font-medium capitalize transition-colors ${activeTab === tab ? 'bg-slate-800 text-white border-t border-x border-slate-700' : 'text-slate-500 hover:text-slate-300'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <div className="px-6 pb-6">
        {/* MAP TAB */}
        {activeTab === 'map' && (
          <div className="relative rounded-xl overflow-hidden border border-slate-800">
            <div ref={mapContainerRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
            {/* Depth Legend */}
            <div style={{ position: 'absolute', bottom: 12, left: 12, zIndex: 1000, pointerEvents: 'none' }} className="bg-slate-900/90 backdrop-blur rounded-lg p-3 text-xs space-y-1.5">
              <div className="font-semibold text-slate-300 mb-1">Map Legend</div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#f97316' }} />
                <span>Shallow (0–30 km)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#ef4444' }} />
                <span>Intermediate (30–100 km)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#8b5cf6' }} />
                <span>Deep (&gt;100 km)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#06b6d4' }} />
                <span>Volcano Warning/Watch/Advisory</span>
              </div>
            </div>
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 z-30">
                <div className="text-slate-400 text-sm flex items-center gap-2">
                  <RefreshCw size={16} className="animate-spin" /> Loading Global Map...
                </div>
              </div>
            )}
          </div>
        )}

        {/* LIST TAB */}
        {activeTab === 'list' && (
          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-2">
            {recentQuakes.length === 0 && !loading && (
              <div className="text-center py-12 text-slate-500">
                {isTelemetryDown ? 'Awaiting telemetry — current condition unknown' : 'No events in the selected window'}
              </div>
            )}
            {(Array.isArray(recentQuakes) ? recentQuakes : []).map((eq: any, idx: number) => (
              <div
                key={eq.event_id || idx}
                className="bg-slate-900 border border-slate-800 rounded-lg p-4 hover:border-slate-700 transition-colors cursor-pointer"
                onClick={() => setExpandedEvent(expandedEvent === eq.event_id ? null : (eq.event_id || String(idx)))}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold"
                      style={{ backgroundColor: getDepthColor(eq.depth_km || 0) + '30', color: getDepthColor(eq.depth_km || 0) }}
                    >
                      M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}
                    </div>
                    <div>
                      <div className="font-medium text-sm">{eq.place || 'Unknown Location'}</div>
                      <div className="text-xs text-slate-500">{eq.time_str || 'N/A'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span>Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km</span>
                    {eq.tsunami ? <span className="text-red-400 font-semibold">TSUNAMI</span> : null}
                    {eq.alert && <span className="text-orange-400">{eq.alert}</span>}
                    <ChevronDown size={14} className={`transition-transform ${expandedEvent === (eq.event_id || String(idx)) ? 'rotate-180' : ''}`} />
                  </div>
                </div>
                {expandedEvent === (eq.event_id || String(idx)) && (
                  <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">Magnitude</span>
                      <span className="font-mono">{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(2) : 'N/A'} {eq.magnitude_type || ''}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Depth</span>
                      <span className="font-mono">{typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Coordinates</span>
                      <span className="font-mono">{typeof eq.lat === 'number' ? eq.lat.toFixed(4) : '?'}, {typeof eq.lon === 'number' ? eq.lon.toFixed(4) : '?'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Time (UTC)</span>
                      <span className="font-mono">{eq.time_str || 'N/A'}</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* HISTOGRAM TAB */}
        {activeTab === 'histogram' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold mb-4">Magnitude Distribution (7-Day)</h3>
            {chartData.length > 0 && chartData?.some(d => d.count > 0) ? (
              <div style={{ width: '100%', height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="bucket" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8 }}
                      labelStyle={{ color: '#e2e8f0' }}
                    />
                    <Bar dataKey="count" fill="#f97316" radius={[4, 4, 0, 0]} />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div style={{ height: 320 }} className="flex items-center justify-center text-slate-500">
                No events in window
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Volcanoes Panel */}
      <div className="px-6 pb-6">
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Mountain size={18} className="text-cyan-400" />
          Active Volcanoes
          {activeVolcanoes > 0 && (
            <span className="ml-2 px-2 py-0.5 bg-cyan-900/40 text-cyan-400 text-xs rounded-full">{activeVolcanoes} elevated</span>
          )}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [])
            .filter((v: any) => {
              return a === 'warning' || a === 'watch' || a === 'advisory';
            })
            .map((v: any, i: number) => {
              const badgeColor = alertLevel === 'warning' ? 'bg-red-900/40 text-red-400 border-red-700' : alertLevel === 'watch' ? 'bg-orange-900/40 text-orange-400 border-orange-700' : 'bg-yellow-900/40 text-yellow-400 border-yellow-700';
              return (
                <div key={i} className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{v.name || 'Unknown'}</span>
                    <span className={`px-2 py-0.5 rounded text-xs border ${badgeColor}`}>{alertLevel.toUpperCase()}</span>
                  </div>
                  <div className="text-xs text-slate-400 space-y-1">
                    <div>Aviation: {v.aviation_level || v.aviation_level || 'N/A'}</div>
                    <div>Last Eruption: {v.last_eruption || 'Historical'}</div>
                    <div>Location: {typeof v.lat === 'number' ? v.lat.toFixed(2) : '?'}°, {typeof v.lon === 'number' ? v.lon.toFixed(2) : '?'}°</div>
                  </div>
                </div>
              );
            })}
          {activeVolcanoes === 0 && !loading && (
            <div className="col-span-full text-center py-8 text-slate-500 text-sm">
              No volcanoes at Warning, Watch, or Advisory level currently
            </div>
          )}
        </div>
      </div>

      {/* Cross-Domain Precursor Analysis */}
      <div className="px-6 pb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Layers size={18} className="text-purple-400" />
            Cross-Domain Precursor Analysis
            {anomalies.length > 0 && (
              <span className="ml-2 px-2 py-0.5 bg-purple-900/40 text-purple-400 text-xs rounded-full">{anomalies.length} signal{anomalies.length > 1 ? 's' : ''}</span>
            )}
          </h2>
          <button
            onClick={refreshPrecursor}
            disabled={precursorLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-900/40 hover:bg-purple-900/60 border border-purple-700 rounded-lg text-sm text-purple-300 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={precursorLoading ? 'animate-spin' : ''} />
            Refresh Analysis
          </button>
        </div>

        {precursorError && (
          <div className="mb-4 p-3 bg-amber-900/30 border border-amber-700 rounded-lg text-sm text-amber-300">
            {precursorError}
            <button onClick={fetchPrecursor} className="ml-3 underline">Retry</button>
          </div>
        )}

        {precursorLoading && !precursorData && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center">
            <RefreshCw size={24} className="animate-spin mx-auto text-purple-400 mb-2" />
            <span className="text-slate-400 text-sm">Running 7-persona convergence pipeline...</span>
          </div>
        )}

        {/* Anomaly Badges */}
        {anomalies.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {anomalies?.map((a: any, i: number) => (
              <button
                key={i}
                onClick={() => setSelectedAnomaly(a)}
                className="px-3 py-1.5 bg-purple-900/30 border border-purple-700 rounded-lg text-xs text-purple-300 hover:bg-purple-900/50 transition-colors flex items-center gap-1.5"
              >
                <AlertTriangle size={12} />
                {typeof a === 'string' ? a : a.label || a.description || `Signal ${i + 1}`}
              </button>
            ))}
          </div>
        )}

        {/* Domain Reports Grid */}
        {Object.keys(domainReports).length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
            {Object.entries(domainReports).map(([persona, report]) => {
              const reportStr = typeof report === 'string' ? report : JSON.stringify(report);
              const hasAnomaly = /anomal|elevat|unusual|significant|warning|heightened/i.test(reportStr);
              return (
                <div key={persona} className={`bg-slate-900 border rounded-lg p-4 ${hasAnomaly ? 'border-purple-700' : 'border-slate-800'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-slate-200">{persona}</span>
                    <span className={`w-2 h-2 rounded-full ${hasAnomaly ? 'bg-purple-400 animate-pulse' : 'bg-green-500'}`} />
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-4">{reportStr}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Synthesis */}
        {precursorData?.synthesis && (
          <div className="bg-slate-900 border border-purple-800/50 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-purple-300 mb-2 flex items-center gap-2">
              <Layers size={14} />
              Convergence Synthesis — Dr. Lena Vance
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{precursorData.synthesis}</p>
            {minutesAgo !== null && (
              <div className="mt-3 text-xs text-slate-500">Last updated: {minutesAgo} min ago</div>
            )}
          </div>
        )}

        {!precursorData && !precursorLoading && !precursorError && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-500 text-sm">
            Precursor analysis not yet available. Click Refresh Analysis to initiate the 7-persona pipeline.
          </div>
        )}
      </div>

      {/* Anomaly Detail Modal via Portal */}
      {selectedAnomaly && ReactDOM.createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60"
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedAnomaly(null); }}
        >
          <div className="bg-slate-900 border border-purple-700 rounded-xl p-6 max-w-lg w-full mx-4 shadow-2xl relative">
            <button
              onClick={() => setSelectedAnomaly(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-white"
            >
              <X size={18} />
            </button>
            <h3 className="text-lg font-semibold text-purple-300 mb-3 flex items-center gap-2">
              <AlertTriangle size={18} />
              Anomaly Detail
            </h3>
            {typeof selectedAnomaly === 'string' ? (
              <p className="text-sm text-slate-300">{selectedAnomaly}</p>
            ) : (
              <div className="space-y-3 text-sm">
                {selectedAnomaly.metric && (
                  <div>
                    <span className="text-slate-500 block text-xs">Metric Value</span>
                    <span className="font-mono text-slate-200">{String(selectedAnomaly.metric)}</span>
                  </div>
                )}
                {selectedAnomaly.threshold && (
                  <div>
                    <span className="text-slate-500 block text-xs">Threshold Crossed</span>
                    <span className="font-mono text-orange-300">{String(selectedAnomaly.threshold)}</span>
                  </div>
                )}
                {selectedAnomaly.timestamp && (
                  <div>
                    <span className="text-slate-500 block text-xs">Timestamp (UTC)</span>
                    <span className="font-mono text-slate-200">{String(selectedAnomaly.timestamp)}</span>
                  </div>
                )}
                {selectedAnomaly.source && (
                  <div>
                    <span className="text-slate-500 block text-xs">Data Source</span>
                    <span className="text-slate-200">{String(selectedAnomaly.source)}</span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500 block text-xs">Explanation</span>
                  <p className="text-slate-300 leading-relaxed">{String(selectedAnomaly.description || selectedAnomaly.explanation || selectedAnomaly.label || JSON.stringify(selectedAnomaly))}</p>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
export default SeismicvolcanicPrecursorDetectio_05;