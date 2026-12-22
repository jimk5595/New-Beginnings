import React, { useCallback, useEffect, useState } from 'react';
const SeismicPersistentLeftSideba_08:  React.FC = () => {
  const [activeView, setActiveView] = useState('seismic');
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [hazardCount, setHazardCount] = useState(0);
  const [selectedQuake, setSelectedQuake] = useState<any>(null);
  const [expandedDay, setExpandedDay] = useState<number | null>(null);

  const navItems = [
    { id: 'weather', label: 'Weather', icon: <Sun size={18} /> },
    { id: 'globalmap', label: 'Global Map', icon: <Globe2 size={18} /> },
    { id: 'ocean', label: 'Ocean', icon: <Navigation2 size={18} /> },
    { id: 'seismic', label: 'Seismic', icon: <Activity size={18} /> },
    { id: 'space', label: 'Space Weather', icon: <SignalMedium size={18} /> },
    { id: 'skymap', label: 'Sky Map', icon: <StarOff size={18} /> },
    { id: 'hazards', label: 'Hazards', icon: <ShieldOff size={18} />, badge: true },
    { id: 'ailab', label: 'AI Lab', icon: <Beaker size={18} /> }
  ];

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

  const fetchPrecursor = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) setPrecursorData(await res.json());
    } catch {}
  }, []);

  const fetchHazards = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (res.ok) {
        const data = await res.json();
        const total = (data.flood_count || 0) + (data.wildfire_count || 0) + (data.storm_count || 0) + (data.volcano_alerts || 0);
        setHazardCount(total);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchSeismicData(), fetchVolcanoData(), fetchPrecursor(), fetchHazards()]);
      setLoading(false);
    };
    init();
    const interval = setInterval(fetchSeismicData, 300000);
    return () => clearInterval(interval);
  }, [fetchSeismicData, fetchVolcanoData, fetchPrecursor, fetchHazards]);

  const getDepthColor = (depth: number) => {
    if (depth <= 30) return '#f97316';
    if (depth <= 100) return '#ef4444';
    return '#a855f7';
  };

  const getMagColor = (mag: number) => {
    if (mag >= 6) return '#ef4444';
    if (mag >= 4.5) return '#f97316';
    if (mag >= 3) return '#eab308';
    return '#22c55e';
  };

  const activeAlerts = volcanoes.filter(v => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background');

  return (
    <div className="flex w-full h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Persistent Left Sidebar */}
      <nav className="w-64 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col overflow-y-auto">
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-sm font-bold text-blue-400 uppercase tracking-wider">Planetary Intelligence</h2>
        </div>
        <div className="flex-1 py-2">
          {(Array.isArray(navItems) ? navItems : []).map((item: any) => (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-left text-sm transition-colors ${
                activeView === item.id
                  ? 'bg-blue-600/20 text-blue-400 border-r-2 border-blue-500'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <span className="flex-shrink-0">{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.badge && hazardCount > 0 && (
                <span className="bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
                  {hazardCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="p-3 border-t border-slate-800 text-xs text-slate-500">
          Last refresh: {new Date().toLocaleTimeString()}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Header Stats */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Activity size={24} className="text-orange-400" />
              Seismic & Volcanic Monitoring
            </h1>
            <p className="text-sm text-slate-400 mt-1">Real-time earthquake and volcano precursor detection</p>
          </div>
          <div className="flex gap-4">
            <div className="bg-slate-800 rounded-lg px-4 py-2 text-center">
              <div className="text-xl font-bold text-orange-400">{earthquakes.length}</div>
              <div className="text-xs text-slate-400">M2.5+ (7-Day)</div>
            </div>
            <div className="bg-slate-800 rounded-lg px-4 py-2 text-center">
              <div className="text-xl font-bold text-purple-400">{activeAlerts.length}</div>
              <div className="text-xs text-slate-400">Active Alerts</div>
            </div>
            <div className="bg-slate-800 rounded-lg px-4 py-2 text-center">
              <div className="text-xl font-bold text-cyan-400">{volcanoes.length}</div>
              <div className="text-xs text-slate-400">Monitored Volcanoes</div>
            </div>
          </div>
        </div>

        {/* Seismic Map */}
        <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-semibold text-white">Global Seismic Activity Map</h3>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span> Shallow (0–30 km)</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Intermediate (30–100 km)</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span> Deep (&gt;100 km)</span>
            </div>
          </div>
          <div style={{ height: '480px', width: '100%', maxHeight: '70vh' }} ref={(node) => {
            if (!node || (node as any)._leaflet_id) return;
            const map = L.map(node, { zoomControl: true }).setView([20, 0], 2);
            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
              attribution: '©CartoDB ©OSM'
            }).addTo(map);
            setTimeout(() => map.invalidateSize(), 150);
            (node as any)._leaflet_id = true;
            (window as any).__seismicMap = map;
          }}></div>
        </div>

        {/* Plot markers on map */}
        <script dangerouslySetInnerHTML={{ __html: '' }} />

        {/* Earthquake Feed Table */}
        <div className="bg-slate-900 rounded-xl border border-slate-800">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-semibold text-white">Recent Earthquakes (M2.5+, Past 7 Days)</h3>
            <button
              onClick={() => fetchSeismicData()}
              className="text-xs bg-slate-700 hover:bg-slate-600 px-3 py-1 rounded text-slate-300"
            >
              Refresh
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-slate-400">Loading seismic data...</div>
            ) : earthquakes.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No recent M2.5+ events detected globally.</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-800 text-slate-400">
                  <tr>
                    <th className="px-4 py-2 text-left">Magnitude</th>
                    <th className="px-4 py-2 text-left">Location</th>
                    <th className="px-4 py-2 text-left">Depth</th>
                    <th className="px-4 py-2 text-left">Time (UTC)</th>
                  </tr>
                </thead>
                <tbody>
                  {(Array.isArray(earthquakes) ? earthquakes : []).slice(0, 50).map((eq: any, idx: number) => (
                    <tr
                      key={idx}
                      className="border-t border-slate-800 hover:bg-slate-800/50 cursor-pointer"
                      onClick={() => setSelectedQuake(eq)}
                    >
                      <td className="px-4 py-2">
                        <span className="font-bold" style={{ color: getMagColor(eq.magnitude) }}>
                          M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '--'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-slate-300 truncate max-w-xs">{eq.place || 'Unknown region'}</td>
                      <td className="px-4 py-2">
                        <span style={{ color: getDepthColor(eq.depth_km) }}>
                          {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '--'} km
                        </span>
                      </td>
                      <td className="px-4 py-2 text-slate-400">{eq.time_str || '--'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Volcano Alerts */}
        <div className="bg-slate-900 rounded-xl border border-slate-800">
          <div className="px-4 py-3 border-b border-slate-800">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Flame size={18} className="text-red-400" />
              Active Volcanic Alerts
            </h3>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeAlerts.length === 0 ? (
              <div className="col-span-full text-center text-slate-500 py-4">No active volcanic alerts worldwide.</div>
            ) : (
              (Array.isArray(activeAlerts) ? activeAlerts : []).map((v: any, idx: number) => (
                <div key={idx} className="bg-slate-800 rounded-lg p-3 border border-slate-700">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-white text-sm">{v.name || 'Unknown'}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                      v.alert_level === 'warning' ? 'bg-red-500/20 text-red-400' :
                      v.alert_level === 'watch' ? 'bg-orange-500/20 text-orange-400' :
                      'bg-yellow-500/20 text-yellow-400'
                    }`}>
                      {typeof v.alert_level === 'string' ? v.alert_level.toUpperCase() : 'ALERT'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    <div>Country: {v.country || '--'}</div>
                    <div>Last Eruption: {v.last_eruption || '--'}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Cross-Domain Precursor Analysis */}
        <div className="bg-slate-900 rounded-xl border border-slate-800">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Network size={18} className="text-purple-400" />
              Cross-Domain Precursor Analysis
            </h3>
            <button
              onClick={() => fetchPrecursor()}
              className="text-xs bg-purple-700/30 hover:bg-purple-700/50 px-3 py-1 rounded text-purple-300 border border-purple-700/50"
            >
              Refresh Analysis
            </button>
          </div>
          <div className="p-4">
            {precursorData?.synthesis ? (
              <div className="space-y-3">
                <div className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {precursorData.synthesis}
                </div>
                {precursorData.timestamp && (
                  <div className="text-xs text-slate-500">
                    Last updated: {new Date(precursorData.timestamp).toLocaleString()}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm text-slate-500 py-4 text-center">
                {loading ? 'Running multi-domain precursor analysis...' : 'Awaiting precursor analysis data.'}
              </div>
            )}
          </div>
        </div>

        {/* Selected Quake Detail */}
        {selectedQuake && (
          <div className="bg-slate-900 rounded-xl border border-blue-800/50 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-blue-400">Event Detail</h3>
              <button
                onClick={() => setSelectedQuake(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-slate-500">Magnitude</div>
                <div className="font-bold text-lg" style={{ color: getMagColor(selectedQuake.magnitude) }}>
                  M{typeof selectedQuake.magnitude === 'number' ? selectedQuake.magnitude.toFixed(1) : '--'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Depth</div>
                <div className="font-bold" style={{ color: getDepthColor(selectedQuake.depth_km) }}>
                  {typeof selectedQuake.depth_km === 'number' ? selectedQuake.depth_km.toFixed(1) : '--'} km
                </div>
              </div>
              <div>
                <div className="text-slate-500">Location</div>
                <div className="text-slate-200">{selectedQuake.place || '--'}</div>
              </div>
              <div>
                <div className="text-slate-500">Time</div>
                <div className="text-slate-200">{selectedQuake.time_str || '--'}</div>
              </div>
            </div>
            {typeof selectedQuake.lat === 'number' && typeof selectedQuake.lon === 'number' && (
              <div className="mt-3 text-xs text-slate-500">
                Coordinates: {selectedQuake.lat.toFixed(4)}°N, {selectedQuake.lon.toFixed(4)}°E
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
export default SeismicPersistentLeftSideba_08;