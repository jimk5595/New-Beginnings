const SeismicPremiumDarkThemeDefa_09:  React.FC = () => {
  const [seismicData, setSeismicData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const mapRef = React.useRef<HTMLDivElement | null>(null);
  const leafletMapRef = React.useRef<any>(null);
  const markerLayerRef = React.useRef<any>(null);

  const fetchData = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (res.ok) {
        const data = await res.json();
        setSeismicData(data);
        setError(null);
      } else {
        setError('Failed to load seismic data');
      }
    } catch (e: any) {
      setError(e?.message || 'Connection error');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 300000);
    return () => clearInterval(interval);
  }, [fetchData]);

  React.useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; CartoDB',
      maxZoom: 18
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
    return () => { map.remove(); leafletMapRef.current = null; };
  }, []);

  React.useEffect(() => {
    if (!leafletMapRef.current || !markerLayerRef.current || !seismicData) return;
    const L = (window as any).L;
    if (!L) return;
    markerLayerRef.current.clearLayers();
    const earthquakes = Array.isArray(seismicData.earthquakes) ? seismicData.earthquakes : [];
    earthquakes.forEach((eq: any) => {
      if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
      const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
      let color = '#f97316';
      if (depth > 100) color = '#a855f7';
      else if (depth > 30) color = '#ef4444';
      const radius = Math.max(4, Math.min(20, (eq.magnitude || 0) * 5));
      L.circleMarker([eq.lat, eq.lon], {
        radius,
        fillColor: color,
        fillOpacity: 0.7,
        color: color,
        weight: 1
      }).bindPopup(`<b>M ${eq.magnitude}</b><br/>${eq.place || 'Unknown'}<br/>Depth: ${depth.toFixed(1)} km<br/>${eq.time_str || ''}`).addTo(markerLayerRef.current);
    });
  }, [seismicData]);

  const earthquakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
  const count = typeof seismicData?.count === 'number' ? seismicData.count : earthquakes.length;
  const shallowCount = earthquakes.filter((eq: any) => (eq.depth_km || 0) <= 30).length;
  const midCount = earthquakes.filter((eq: any) => (eq.depth_km || 0) > 30 && (eq.depth_km || 0) <= 100).length;
  const deepCount = earthquakes.filter((eq: any) => (eq.depth_km || 0) > 100).length;
  const maxMag = earthquakes.length > 0 ? Math.max(...earthquakes.map((eq: any) => eq.magnitude || 0)) : 0;

  return (
    <div className="w-full h-full overflow-y-auto bg-gray-950 text-white p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <span className="text-red-400">⚡</span> Seismic Activity Monitor
          </h2>
          <p className="text-xs text-gray-400 mt-1">Real-time global earthquake tracking — M2.5+ events (7-day window)</p>
        </div>
        <button onClick={fetchData} className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-xs text-gray-300 border border-gray-700">
          Refresh Data
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <p className="text-xs text-gray-500 uppercase">Total Events</p>
          <p className="text-2xl font-bold text-blue-400">{loading ? '...' : count}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <p className="text-xs text-gray-500 uppercase">Max Magnitude</p>
          <p className="text-2xl font-bold text-yellow-400">{loading ? '...' : maxMag.toFixed(1)}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <p className="text-xs text-gray-500 uppercase">Shallow</p>
          <p className="text-2xl font-bold text-orange-400">{loading ? '...' : shallowCount}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <p className="text-xs text-gray-500 uppercase">Intermediate</p>
          <p className="text-2xl font-bold text-red-400">{loading ? '...' : midCount}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <p className="text-xs text-gray-500 uppercase">Deep</p>
          <p className="text-2xl font-bold text-purple-400">{loading ? '...' : deepCount}</p>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-red-900/30 border border-red-700 rounded-lg p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Map Container */}
      <div className="relative rounded-lg overflow-hidden border border-gray-800" style={{ height: '480px', width: '100%', maxHeight: '70vh' }}>
        <div ref={mapRef} style={{ height: '100%', width: '100%' }} />
        {/* Legend */}
        <div className="absolute bottom-3 left-3 bg-gray-900/90 border border-gray-700 rounded-lg p-3 z-[1000] pointer-events-none">
          <p className="text-xs font-semibold text-gray-300 mb-2">Depth Classification</p>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span>
              <span className="text-xs text-gray-400">Shallow (0–30 km)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span>
              <span className="text-xs text-gray-400">Intermediate (30–100 km)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span>
              <span className="text-xs text-gray-400">Deep ({'>'}100 km)</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Circle size = magnitude</p>
        </div>
      </div>

      {/* Event List */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg">
        <div className="p-3 border-b border-gray-800">
          <h3 className="text-sm font-semibold text-gray-300">Recent Earthquakes (M2.5+)</h3>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-center text-gray-500 text-sm">Loading seismic data...</div>
          ) : earthquakes.length === 0 ? (
            <div className="p-4 text-center text-gray-500 text-sm">No recent M2.5+ events detected</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-gray-900">
                <tr className="text-gray-500 border-b border-gray-800">
                  <th className="p-2 text-left">Magnitude</th>
                  <th className="p-2 text-left">Location</th>
                  <th className="p-2 text-left">Depth</th>
                  <th className="p-2 text-left">Time (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {earthquakes.slice(0, 50).map((eq: any, idx: number) => {
                  const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
                  let depthColor = 'text-orange-400';
                  if (depth > 100) depthColor = 'text-purple-400';
                  else if (depth > 30) depthColor = 'text-red-400';
                  return (
                    <tr key={idx} className="border-b border-gray-800/50 hover:bg-gray-800/50">
                      <td className="p-2 font-mono font-bold text-yellow-300">M {typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}</td>
                      <td className="p-2 text-gray-300 truncate max-w-[200px]">{eq.place || 'Unknown Region'}</td>
                      <td className={`p-2 font-mono ${depthColor}`}>{depth.toFixed(1)} km</td>
                      <td className="p-2 text-gray-400">{eq.time_str || 'N/A'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Depth Distribution Bar */}
      {!loading && earthquakes.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-gray-300 mb-3">Depth Distribution</h3>
          <div className="flex h-6 rounded overflow-hidden">
            {shallowCount > 0 && (
              <div className="bg-orange-500 flex items-center justify-center text-xs font-bold text-white" style={{ width: `${(shallowCount / earthquakes.length) * 100}%` }}>
                {shallowCount}
              </div>
            )}
            {midCount > 0 && (
              <div className="bg-red-500 flex items-center justify-center text-xs font-bold text-white" style={{ width: `${(midCount / earthquakes.length) * 100}%` }}>
                {midCount}
              </div>
            )}
            {deepCount > 0 && (
              <div className="bg-purple-500 flex items-center justify-center text-xs font-bold text-white" style={{ width: `${(deepCount / earthquakes.length) * 100}%` }}>
                {deepCount}
              </div>
            )}
          </div>
          <div className="flex justify-between mt-2 text-xs text-gray-500">
            <span>Shallow ({'≤'}30 km) — tectonic plate boundaries</span>
            <span>Deep ({'>'}100 km) — subduction zone indicators</span>
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicPremiumDarkThemeDefa_09;