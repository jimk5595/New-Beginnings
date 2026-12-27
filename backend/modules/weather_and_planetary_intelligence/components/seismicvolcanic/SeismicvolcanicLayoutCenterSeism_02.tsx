import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';



const SeismicvolcanicLayoutCenterSeism_02:  React.FC = () => {

  const [seismicData, setSeismicData] = useState<any>(null);
  const [volcanoData, setVolcanoData] = useState<any>(null);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [precursorLoading, setPrecursorLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [precursorError, setPrecursorError] = useState<string | null>(null);
  const [showQuakes, setShowQuakes] = useState(true);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [minMagnitude, setMinMagnitude] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<any>(null);
  const [expandedPersona, setExpandedPersona] = useState<string | null>(null);

  const mapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const volcanoLayerRef = useRef<any>(null);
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
      if (sRes.ok) setSeismicData(await sRes.json());
      else setError('USGS seismic feed unavailable.');
      if (vRes.ok) setVolcanoData(await vRes.json());
    } catch (e) {
      setError('Failed to connect to seismic data sources.');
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

  const refreshPrecursor = React.useCallback(async () => {
    setPrecursorLoading(true);
    try {
      await fetch(`${API_BASE}/precursor/analysis`, { method: 'POST' });
      if (r.ok) setPrecursorData(await r.json());
    } catch (e) {
      setPrecursorError('Refresh failed');
    } finally {
      setPrecursorLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    fetchPrecursor();
    const id = setInterval(fetchData, 300000);
    return () => clearInterval(id);
  }, [fetchData, fetchPrecursor]);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const [lat, lon] = centerRef.current;
    const map = L?.map(node, {
      zoomControl: true,
      scrollWheelZoom: true,
      minZoom: 2,
      maxZoom: 8
    }).setView([lat, lon], 2);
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
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerLayerRef.current || !volcanoLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    volcanoLayerRef.current.clearLayers();

    if (showQuakes) {
      const quakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
      const filtered = quakes?.filter((eq: any) => {
        if (typeof eq.magnitude === 'number' && eq.magnitude < minMagnitude) return false;
        if (searchQuery && !(eq.place || '').toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
      });
      filtered?.forEach((eq: any) => {
        const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
        let color = '#f97316';
        if (depth > 100) color = '#8b5cf6';
        else if (depth > 30) color = '#ef4444';
        const radius = Math.max(4, Math.min(18, (eq.magnitude || 0) * 2.6));
        L.circleMarker([eq.lat, eq.lon], {
          radius,
          fillColor: color,
          color: color,
          weight: 1,
          opacity: 0.9,
          fillOpacity: 0.5
        })
          .bindPopup(`
            <div style="font-size:13px;min-width:200px;">
              <strong style="font-size:15px;">M ${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</strong><br/>
              <span style="color:#666;">${eq.place || 'Unknown location'}</span><br/>
              Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>
              Time: ${eq.time_str || 'N/A'}<br/>
              ${eq.tsunami ? '<span style="color:#ef4444;font-weight:bold;">⚠ Tsunami Potential</span><br/>' : ''}
              ${eq.alert ? `<span style="color:${eq.alert === 'red' ? '#ef4444' : eq.alert === 'orange' ? '#f97316' : '#eab308'};">Alert: ${eq.alert}</span>` : ''}
            </div>
          `)
          .on('click', () => setSelectedEvent(eq))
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
          opacity: 1,
          fillOpacity: 0.6
        })
          .bindPopup(`
            <div style="font-size:13px;min-width:180px;">
              <strong>${v.name || 'Unknown Volcano'}</strong><br/>
              Country: ${v.country || 'N/A'}<br/>
              Alert Level: <span style="color:${vColor};font-weight:bold;text-transform:uppercase;">${alertLevel}</span><br/>
              Elevation: ${typeof v.elevation_m === 'number' ? v.elevation_m + ' m' : 'N/A'}<br/>
              Last Eruption: ${v.last_eruption || 'N/A'}
            </div>
          `)
          .addTo(volcanoLayerRef.current!);
      });
    }
  }, [seismicData, volcanoData, showQuakes, showVolcanoes, searchQuery, minMagnitude]);

  const getDepthColor = (depth: number): string => {
    if (depth > 100) return '#8b5cf6';
    if (depth > 30) return '#ef4444';
    return '#f97316';
  };

  const earthquakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
  const activeVolcanoes = volcanoes?.filter((v: any) => {
    const a = (v.alert_level || 'normal').toLowerCase();
    return a !== 'normal' && a !== 'background';
  });
  const quakeCount = seismicData?.count ?? earthquakes.length ?? 0;
  const sourceStatus = seismicData?.source_status || 'ok';

  const chartData = useMemo(() => {
    const buckets: Record<string, number> = {};
    for (let i = 0; i <= 8; i++) {
      const lo = (i * 0.5).toFixed(1);
      const hi = ((i + 1) * 0.5).toFixed(1);
      buckets[`M${lo}-${hi}`] = 0;
    }
    earthquakes?.forEach((eq: any) => {
      const m = typeof eq.magnitude === 'number' ? eq.magnitude : 0;
      const idx = Math.min(Math.floor(m / 0.5), 8);
      const key = `M${(idx * 0.5).toFixed(1)}-${((idx + 1) * 0.5).toFixed(1)}`;
      if (buckets[key] !== undefined) buckets[key]++;
    });
    return Object.entries(buckets).map(([range, count]) => ({ range, count }));
  }, [seismicData]);

  const recentQuakes = useMemo(() => {
    return [...earthquakes]
      .sort((a: any, b: any) => {
        const ta = a.properties?.time || 0;
        const tb = b.properties?.time || 0;
        return tb - ta;
      })
      .slice(0, 20);
  }, [seismicData]);

  const domainPersonas = useMemo(() => {
    if (!precursorData?.domain_reports) return [];
    return Object.entries(precursorData.domain_reports).map(([name, report]: [string, any]) => {
      const text = typeof report === 'string' ? report : '';
      const anomalyKeywords = ['anomaly', 'elevated', 'unusual', 'significant', 'warning', 'anomalous', 'heightened', 'swarm', 'acceleration'];
      const hasAnomaly = anomalyKeywords?.some(kw => text.toLowerCase().includes(kw));
      return { name, report: text, status: hasAnomaly ? 'ANOMALY' : 'NOMINAL' };
    });
  }, [precursorData]);

  const minutesAgo = useMemo(() => {
    if (!precursorData?.timestamp) return null;
    try {
      const ts = new Date(precursorData.timestamp).getTime();
      return Math.round((Date.now() - ts) / 60000);
    } catch { return null; }
  }, [precursorData]);

  const applyFilter = () => {
    // Filter is applied reactively via state changes
  };

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-slate-950 text-slate-100">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Activity size={24} className="text-red-400" />
            <div>
              <h1 className="text-xl font-bold tracking-tight">Seismic & Volcanic Monitoring</h1>
              <p className="text-xs text-slate-400">Real-time global earthquake and volcano surveillance</p>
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

      <div className="p-4 space-y-4">
        {/* Error Banner */}
        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-red-400" />
              <span className="text-red-300 text-sm">{error}</span>
            </div>
            <button onClick={fetchData} className="px-3 py-1 bg-red-800 hover:bg-red-700 rounded text-sm">Retry</button>
          </div>
        )}

        {/* Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Gauge size={16} className="text-orange-400" />
              <span className="text-xs text-slate-400 uppercase tracking-wider">Earthquakes</span>
            </div>
            {sourceStatus === 'unavailable' && quakeCount === 0 ? (
              <div className="text-amber-400 text-sm font-medium">Awaiting telemetry</div>
            ) : (
              <>
                <div className="text-2xl font-bold">{quakeCount}</div>
                <div className="text-xs text-slate-500 mt-1">Earthquakes (7-Day M2.5+)</div>
              </>
            )}
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Mountain size={16} className="text-cyan-400" />
              <span className="text-xs text-slate-400 uppercase tracking-wider">Active Volcanoes</span>
            </div>
            {activeVolcanoes.length > 0 ? (
              <>
                <div className="text-2xl font-bold text-cyan-400">{activeVolcanoes.length}</div>
                <div className="text-xs text-slate-500 mt-1">Warning / Watch / Advisory</div>
              </>
            ) : (
              <div className="text-lg font-semibold text-emerald-400">All Normal</div>
            )}
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Layers size={16} className="text-purple-400" />
              <span className="text-xs text-slate-400 uppercase tracking-wider">Max Magnitude</span>
            </div>
            {earthquakes.length > 0 ? (
              <>
                <div className="text-2xl font-bold">
                  {Math.max(...earthquakes?.map((eq: any) => typeof eq.magnitude === 'number' ? eq.magnitude : 0)).toFixed(1)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Strongest event this week</div>
              </>
            ) : (
              <div className="text-lg text-slate-500">No data</div>
            )}
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock size={16} className="text-blue-400" />
              <span className="text-xs text-slate-400 uppercase tracking-wider">Last Updated</span>
            </div>
            <div className="text-sm font-medium">
              {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="text-xs text-slate-500 mt-1">Auto-refreshes every 5 min</div>
          </div>
        </div>

        {/* Filters & Layer Controls */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px] relative">
              <input
                type="text"
                placeholder="Search by location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') applyFilter(); }}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400">Min Mag:</label>
              <select
                value={minMagnitude}
                onChange={(e) => setMinMagnitude(parseFloat(e.target.value))}
                className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm"
              >
                <option value={0}>All</option>
                <option value={2.5}>M2.5+</option>
                <option value={4.0}>M4.0+</option>
                <option value={5.0}>M5.0+</option>
                <option value={6.0}>M6.0+</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowQuakes(p => !p)}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${showQuakes ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-400'}`}
              >
                🌍 Earthquakes
              </button>
              <button
                onClick={() => setShowVolcanoes(p => !p)}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${showVolcanoes ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'}`}
              >
                🌋 Volcanoes
              </button>
            </div>
          </div>
        </div>

        {/* Map */}
        <div className="relative bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          {loading && !seismicData && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/80">
              <div className="text-center">
                <RefreshCw size={32} className="animate-spin text-blue-400 mx-auto mb-2" />
                <div className="text-sm text-slate-400">Loading Global Seismic Map...</div>
              </div>
            </div>
          )}
          <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
          {/* Depth Legend */}
          <div style={{ position: 'absolute', bottom: 12, left: 12, zIndex: 1000, pointerEvents: 'none' }}>
            <div className="bg-slate-900/90 backdrop-blur rounded-lg p-3 text-xs space-y-1.5 border border-slate-700">
              <div className="font-semibold text-slate-300 mb-1">Depth Scale</div>
              <div className="flex items-center gap-2">
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#f97316', display: 'inline-block' }}></span>
                <span>Shallow (0–30 km)</span>
              </div>
              <div className="flex items-center gap-2">
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }}></span>
                <span>Intermediate (30–100 km)</span>
              </div>
              <div className="flex items-center gap-2">
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#8b5cf6', display: 'inline-block' }}></span>
                <span>Deep (&gt;100 km)</span>
              </div>
              <div className="flex items-center gap-2">
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#06b6d4', display: 'inline-block' }}></span>
                <span>Volcano Warning/Watch/Advisory</span>
              </div>
            </div>
          </div>
        </div>

        {/* Magnitude Histogram */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold mb-3 text-slate-300">Magnitude Distribution (7-Day)</h3>
          {chartData.length > 0 && chartData?.some(d => d.count > 0) ? (
            <div style={{ width: '100%', height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="range" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #475569', borderRadius: 8, color: '#e2e8f0' }} />
                  <Bar dataKey="count" fill="#f97316" radius={[4, 4, 0, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ height: 320 }} className="flex items-center justify-center text-slate-500 text-sm">
              No events in window
            </div>
          )}
        </div>

        {/* Recent Events Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800">
            <h3 className="text-sm font-semibold text-slate-300">Recent Events (Most Recent First)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 uppercase border-b border-slate-800">
                  <th className="px-4 py-2">Magnitude</th>
                  <th className="px-4 py-2">Location</th>
                  <th className="px-4 py-2">Depth</th>
                  <th className="px-4 py-2">Time (UTC)</th>
                  <th className="px-4 py-2">Alert</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(recentQuakes) ? recentQuakes : []).slice(0, 15).map((eq: any, i: number) => (
                  <tr
                    key={eq.event_id || i}
                    className="border-b border-slate-800/50 hover:bg-slate-800/50 cursor-pointer transition-colors"
                    onClick={() => setSelectedEvent(eq)}
                  >
                    <td className="px-4 py-2.5">
                      <span
                        className="inline-flex items-center justify-center w-10 h-7 rounded font-bold text-xs"
                        style={{
                          background: getDepthColor(typeof eq.depth_km === 'number' ? eq.depth_km : 0) + '22',
                          color: getDepthColor(typeof eq.depth_km === 'number' ? eq.depth_km : 0)
                        }}
                      >
                        {typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300 max-w-[300px] truncate">{eq.place || 'Unknown'}</td>
                    <td className="px-4 py-2.5 text-slate-400">{typeof eq.depth_km === 'number' ? `${eq.depth_km.toFixed(1)} km` : 'N/A'}</td>
                    <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{eq.time_str || 'N/A'}</td>
                    <td className="px-4 py-2.5">
                      {eq.alert ? (
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                          eq.alert === 'red' ? 'bg-red-900/50 text-red-400' :
                          eq.alert === 'orange' ? 'bg-orange-900/50 text-orange-400' :
                          eq.alert === 'yellow' ? 'bg-yellow-900/50 text-yellow-400' :
                          'bg-green-900/50 text-green-400'
                        }`}>{eq.alert.toUpperCase()}</span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {(!Array.isArray(recentQuakes) || recentQuakes.length === 0) && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      {loading ? 'Loading seismic events...' : 'No recent events detected'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Active Volcanoes */}
        {activeVolcanoes.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
              <Mountain size={16} className="text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-300">Active Volcanoes ({activeVolcanoes.length})</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
              {(Array.isArray(activeVolcanoes) ? activeVolcanoes : []).map((v: any, i: number) => {
                const badgeColor = alertLevel === 'warning' ? 'bg-red-900/50 text-red-400 border-red-700' :
                  alertLevel === 'watch' ? 'bg-orange-900/50 text-orange-400 border-orange-700' :
                  'bg-yellow-900/50 text-yellow-400 border-yellow-700';
                return (
                  <div key={v.volcano_id || i} className="bg-slate-800/50 rounded-lg p-3 border border-slate-700">
                    <div className="flex items-start justify-between mb-2">
                      <div className="font-medium text-sm">{v.name || 'Unknown'}</div>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${badgeColor}`}>
                        {alertLevel.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 space-y-1">
                      <div>{v.country || 'N/A'}</div>
                      <div>Elevation: {typeof v.elevation_m === 'number' ? `${v.elevation_m} m` : 'N/A'}</div>
                      <div>Last eruption: {v.last_eruption || 'Historical'}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Cross-Domain Precursor Analysis */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-purple-400" />
              <h3 className="text-sm font-semibold text-slate-300">Cross-Domain Precursor Analysis</h3>
              {minutesAgo !== null && (
                <span className="text-xs text-slate-500 ml-2">Last updated: {minutesAgo} min ago</span>
              )}
            </div>
            <button
              onClick={refreshPrecursor}
              disabled={precursorLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-800/50 hover:bg-purple-700/50 rounded-lg text-xs transition-colors disabled:opacity-50"
            >
              <RefreshCw size={12} className={precursorLoading ? 'animate-spin' : ''} />
              Refresh Analysis
            </button>
          </div>

          {precursorError && (
            <div className="px-4 py-3 bg-amber-900/20 border-b border-amber-800/30 text-amber-400 text-sm flex items-center gap-2">
              <AlertTriangle size={14} />
              {precursorError}
            </div>
          )}

          {precursorLoading && !precursorData && (
            <div className="p-8 text-center">
              <RefreshCw size={24} className="animate-spin text-purple-400 mx-auto mb-2" />
              <div className="text-sm text-slate-400">Running multi-domain precursor pipeline...</div>
            </div>
          )}

          {!precursorLoading && !precursorData && !precursorError && (
            <div className="p-6 text-center text-slate-500 text-sm">
              Precursor analysis not yet available. Click "Refresh Analysis" to initiate.
            </div>
          )}

          {precursorData && (
            <div className="p-4 space-y-4">
              {/* Domain Reports */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona: any) => (
                  <div
                    key={persona.name}
                    className={`rounded-lg border p-3 cursor-pointer transition-all ${
                      persona.status === 'ANOMALY'
                        ? 'bg-red-900/20 border-red-700/50 hover:bg-red-900/30'
                        : 'bg-slate-800/50 border-slate-700 hover:bg-slate-800'
                    }`}
                    onClick={() => setExpandedPersona(expandedPersona === persona.name ? null : persona.name)}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-300">{persona.name}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (persona.status === 'ANOMALY') {
                            setSelectedAnomaly(persona);
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          persona.status === 'ANOMALY'
                            ? 'bg-red-800 text-red-200 animate-pulse'
                            : 'bg-emerald-800/50 text-emerald-300'
                        }`}
                      >
                        {persona.status}
                      </button>
                    </div>
                    <div className="text-xs text-slate-400 leading-relaxed">
                      {expandedPersona === persona.name
                        ? persona.report
                        : `${(persona.report || '').substring(0, 120)}...`}
                    </div>
                    {expandedPersona === persona.name && (
                      <button
                        onClick={(e) => { e.stopPropagation(); setExpandedPersona(null); }}
                        className="mt-2 text-xs text-blue-400 hover:text-blue-300"
                      >
                        Collapse ▲
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Synthesis */}
              {precursorData.synthesis && (
                <div className="bg-slate-800/50 rounded-lg border border-slate-700 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Activity size={14} className="text-purple-400" />
                    <span className="text-xs font-semibold text-purple-300">Dr. Lena Vance — Cross-Domain Synthesis</span>
                  </div>
                  <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {precursorData.synthesis}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Earthquake Details</h3>
              <button onClick={() => setSelectedEvent(null)} className="p-1 hover:bg-slate-800 rounded">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Magnitude</span>
                <span className="font-bold text-lg" style={{ color: getDepthColor(typeof selectedEvent.depth_km === 'number' ? selectedEvent.depth_km : 0) }}>
                  M {typeof selectedEvent.magnitude === 'number' ? selectedEvent.magnitude.toFixed(1) : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Location</span>
                <span className="text-right max-w-[200px]">{selectedEvent.place || 'Unknown'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Depth</span>
                <span>{typeof selectedEvent.depth_km === 'number' ? `${selectedEvent.depth_km.toFixed(1)} km` : 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Coordinates</span>
                <span>{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(3) : '?'}°, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(3) : '?'}°</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Time (UTC)</span>
                <span>{selectedEvent.time_str || 'N/A'}</span>
              </div>
              {selectedEvent.tsunami ? (
                <div className="bg-red-900/30 border border-red-700 rounded p-2 text-red-300 text-xs font-medium">
                  ⚠ Tsunami potential flagged
                </div>
              ) : null}
              {selectedEvent.alert && (
                <div className={`rounded p-2 text-xs font-medium ${
                  selectedEvent.alert === 'red' ? 'bg-red-900/30 text-red-300' :
                  selectedEvent.alert === 'orange' ? 'bg-orange-900/30 text-orange-300' :
                  'bg-yellow-900/30 text-yellow-300'
                }`}>
                  PAGER Alert Level: {selectedEvent.alert.toUpperCase()}
                </div>
              )}
              {selectedEvent.url && (
                <a
                  href={selectedEvent.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center text-blue-400 hover:text-blue-300 text-xs underline"
                >
                  View on USGS →
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Anomaly Detail Panel */}
      {selectedAnomaly && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedAnomaly(null)}
        >
          <div
            className="bg-slate-900 border border-red-700/50 rounded-xl p-6 max-w-lg w-full mx-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-red-400" />
                <h3 className="text-lg font-bold text-red-300">Anomaly Detected</h3>
              </div>
              <button onClick={() => setSelectedAnomaly(null)} className="p-1 hover:bg-slate-800 rounded">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Domain</span>
                <span className="font-semibold">{selectedAnomaly.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Status</span>
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-800 text-red-200">
                  {selectedAnomaly.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Timestamp</span>
                <span>{precursorData?.timestamp || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Data Source</span>
                <span>Multi-domain LLM synthesis pipeline</span>
              </div>
              <div className="bg-slate-800 rounded-lg p-3 mt-2">
                <div className="text-xs text-slate-400 mb-1 font-semibold">Analysis Report</div>
                <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {selectedAnomaly.report}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicvolcanicLayoutCenterSeism_02;