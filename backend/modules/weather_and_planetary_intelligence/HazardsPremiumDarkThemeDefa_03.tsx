import React, { useCallback, useEffect, useRef, useState } from 'react';
const HazardsPremiumDarkThemeDefa_03:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [storms, setStorms] = useState<any[]>([]);
  const [floods, setFloods] = useState<any[]>([]);
  const [wildfires, setWildfires] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [selectedTab, setSelectedTab] = useState<'all' | 'seismic' | 'volcanic' | 'storm' | 'flood' | 'fire'>('all');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);

  const fetchHazards = React.useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setEarthquakes(Array.isArray(data.earthquakes) ? data.earthquakes : []);
      setVolcanoes(Array.isArray(data.volcanoes) ? data.volcanoes : []);
      setStorms(Array.isArray(data.storms) ? data.storms : []);
      setFloods(Array.isArray(data.floods) ? data.floods : []);
      setWildfires(Array.isArray(data.wildfires) ? data.wildfires : []);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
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
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      maxZoom: 18
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    mapInstanceRef.current = map;
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    const L = (window as any).L;
    if (!L) return;
    layer.clearLayers();

    const showSeismic = selectedTab === 'all' || selectedTab === 'seismic';
    const showVolcanic = selectedTab === 'all' || selectedTab === 'volcanic';
    const showStorm = selectedTab === 'all' || selectedTab === 'storm';
    const showFlood = selectedTab === 'all' || selectedTab === 'flood';
    const showFire = selectedTab === 'all' || selectedTab === 'fire';

    if (showSeismic) {
      (Array.isArray(earthquakes) ? earthquakes : []).forEach((eq: any) => {
        const depth = eq.depth_km ?? 0;
        const color = depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
        L.circleMarker([eq.lat, eq.lon], {
          radius: Math.max(4, (eq.magnitude ?? 2) * 2.5),
          fillColor: color,
          color: color,
          weight: 1,
          fillOpacity: 0.7
        }).bindPopup(`<b>M${eq.magnitude} — ${eq.place || 'Unknown location'}</b><br/>Depth: ${depth.toFixed(1)} km<br/>Time: ${eq.time_str || 'N/A'}`).addTo(layer);
      });
    }

    if (showVolcanic) {
      (Array.isArray(volcanoes) ? volcanoes : []).filter((v: any) => v.alert_level && v.alert_level !== 'normal').forEach((v: any) => {
        L.circleMarker([v.lat, v.lon], {
          radius: 8,
          fillColor: '#8b5cf6',
          color: '#8b5cf6',
          weight: 2,
          fillOpacity: 0.8
        }).bindPopup(`<b>${v.name}</b><br/>Alert: ${v.alert_level}<br/>Status: ${v.status || 'Unknown'}`).addTo(layer);
      });
    }

    if (showStorm) {
      (Array.isArray(storms) ? storms : []).forEach((s: any) => {
        L.circleMarker([s.lat, s.lon], {
          radius: 10,
          fillColor: '#06b6d4',
          color: '#06b6d4',
          weight: 2,
          fillOpacity: 0.6
        }).bindPopup(`<b>${s.name || 'Tropical System'}</b><br/>Category: ${s.category || 'N/A'}<br/>Wind: ${s.wind_mph ?? '--'} mph`).addTo(layer);
      });
    }

    if (showFlood) {
      (Array.isArray(floods) ? floods : []).forEach((f: any) => {
        L.circleMarker([f.lat, f.lon], {
          radius: 7,
          fillColor: '#3b82f6',
          color: '#3b82f6',
          weight: 1,
          fillOpacity: 0.5
        }).bindPopup(`<b>${f.name || 'Flood Event'}</b><br/>Severity: ${f.severity || 'Unknown'}<br/>Date: ${f.date || 'N/A'}`).addTo(layer);
      });
    }

    if (showFire) {
      (Array.isArray(wildfires) ? wildfires : []).forEach((w: any) => {
        L.circleMarker([w.lat, w.lon], {
          radius: 6,
          fillColor: '#dc2626',
          color: '#dc2626',
          weight: 1,
          fillOpacity: 0.6
        }).bindPopup(`<b>${w.name || 'Fire Detection'}</b><br/>Confidence: ${w.confidence ?? '--'}%`).addTo(layer);
      });
    }
  }, [earthquakes, volcanoes, storms, floods, wildfires, selectedTab]);

  const getSeverityColor = (level: string): string => {
    const l = (level || '').toLowerCase();
    if (l.includes('warning') || l.includes('extreme') || l.includes('severe')) return '#ef4444';
    if (l.includes('watch') || l.includes('high') || l.includes('major')) return '#f97316';
    if (l.includes('advisory') || l.includes('moderate')) return '#eab308';
    return '#6b7280';
  };

  const tabs = [
    { key: 'all', label: 'All Hazards', count: earthquakes.length + volcanoes.filter((v: any) => v.alert_level !== 'normal').length + storms.length + floods.length + wildfires.length },
    { key: 'seismic', label: 'Seismic Events', count: earthquakes.length },
    { key: 'volcanic', label: 'Volcanic Alerts', count: volcanoes.filter((v: any) => v.alert_level && v.alert_level !== 'normal').length },
    { key: 'storm', label: 'Tropical Storms', count: storms.length },
    { key: 'flood', label: 'Flood Warnings', count: floods.length },
    { key: 'fire', label: 'Wildfire Detections', count: wildfires.length }
  ];

  return (
    <div className="flex flex-col w-full min-h-screen bg-gray-950 text-gray-100" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Header */}
      <div className="px-6 py-5 border-b border-gray-800 bg-gray-900">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Global Hazard Intelligence Center</h1>
            <p className="text-sm text-gray-400 mt-1">Real-time monitoring of seismic activity, volcanic alerts, tropical systems, flooding, and wildfire detections worldwide</p>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <span className="text-xs text-gray-500 bg-gray-800 px-3 py-1.5 rounded-full">
                Last updated: {lastUpdated}
              </span>
            )}
            <button
              onClick={fetchHazards}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Refresh Data
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mx-6 mt-4 p-4 bg-red-950 border border-red-800 rounded-lg">
          <p className="text-red-300 text-sm font-medium">Data Source Error</p>
          <p className="text-red-400 text-xs mt-1">{error}. Some data may be unavailable. Attempting fallback sources.</p>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="mx-6 mt-4 p-6 bg-gray-900 border border-gray-700 rounded-lg text-center">
          <p className="text-gray-400 text-sm">Acquiring global hazard telemetry from USGS, NHC, GDACS, and NASA FIRMS...</p>
        </div>
      )}

      {/* Summary Stats */}
      {!loading && (
        <div className="px-6 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">Seismic Events (7-Day)</p>
            <p className="text-3xl font-bold text-white mt-1">{earthquakes.length}</p>
            <p className="text-xs text-gray-500 mt-1">Magnitude 2.5+ globally detected this week</p>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <p className="text-xs text-purple-400 font-semibold uppercase tracking-wider">Active Volcanic Alerts</p>
            <p className="text-3xl font-bold text-white mt-1">{volcanoes.filter((v: any) => v.alert_level && v.alert_level !== 'normal').length}</p>
            <p className="text-xs text-gray-500 mt-1">Volcanoes at Watch, Advisory, or Warning level</p>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <p className="text-xs text-cyan-400 font-semibold uppercase tracking-wider">Tropical Systems</p>
            <p className="text-3xl font-bold text-white mt-1">{storms.length}</p>
            <p className="text-xs text-gray-500 mt-1">Named storms tracked by NHC and JTWC</p>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <p className="text-xs text-blue-400 font-semibold uppercase tracking-wider">Flood Warnings</p>
            <p className="text-3xl font-bold text-white mt-1">{floods.length}</p>
            <p className="text-xs text-gray-500 mt-1">Active flood events reported via GDACS</p>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <p className="text-xs text-red-400 font-semibold uppercase tracking-wider">Fire Detections</p>
            <p className="text-3xl font-bold text-white mt-1">{wildfires.length}</p>
            <p className="text-xs text-gray-500 mt-1">Thermal anomalies from NASA FIRMS (24h)</p>
          </div>
        </div>
      )}

      {/* Tab Filters */}
      <div className="px-6 py-3 flex flex-wrap gap-2 border-b border-gray-800">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setSelectedTab(tab.key as any)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              selectedTab === tab.key
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-gray-200'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* Map Container */}
      <div className="px-6 py-4">
        <div
          ref={mapRef}
          style={{ height: '520px', width: '100%', maxHeight: '70vh' }}
          className="rounded-xl border border-gray-700 overflow-hidden"
        />
        {/* Map Legend */}
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-400">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span> Shallow EQ (0–30 km)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Intermediate EQ (30–100 km)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span> Deep EQ (&gt;100 km)</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-violet-500 inline-block"></span> Volcanic Alert</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-cyan-500 inline-block"></span> Tropical Storm</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span> Flood Event</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-600 inline-block"></span> Fire Detection</span>
        </div>
      </div>

      {/* Data Tables */}
      <div className="px-6 pb-8 space-y-6">
        {/* Seismic Table */}
        {(selectedTab === 'all' || selectedTab === 'seismic') && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">Recent Seismic Activity</h2>
              <p className="text-xs text-gray-500 mt-0.5">All M2.5+ earthquakes detected globally in the past 7 days via USGS feed</p>
            </div>
            {earthquakes.length === 0 ? (
              <div className="px-5 py-8 text-center text-gray-500 text-sm">No significant seismic events in the reporting window</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="px-5 py-3 font-medium">Location</th>
                      <th className="px-5 py-3 font-medium">Magnitude</th>
                      <th className="px-5 py-3 font-medium">Depth</th>
                      <th className="px-5 py-3 font-medium">Time (UTC)</th>
                      <th className="px-5 py-3 font-medium">Significance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Array.isArray(earthquakes) ? earthquakes : []).slice(0, 20).map((eq: any, i: number) => (
                      <tr key={i} className="border-b border-gray-800 hover:bg-gray-800/50">
                        <td className="px-5 py-3 text-gray-200">{eq.place || 'Unknown region'}</td>
                        <td className="px-5 py-3">
                          <span className="font-bold" style={{ color: (eq.magnitude ?? 0) >= 5 ? '#ef4444' : (eq.magnitude ?? 0) >= 4 ? '#f97316' : '#eab308' }}>
                            M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '--'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-400">{typeof eq.depth_km === 'number' ? `${eq.depth_km.toFixed(1)} km` : '--'}</td>
                        <td className="px-5 py-3 text-gray-400">{eq.time_str || 'N/A'}</td>
                        <td className="px-5 py-3 text-gray-400 text-xs">
                          {(eq.magnitude ?? 0) >= 6 ? 'Strong — potentially damaging' : (eq.magnitude ?? 0) >= 5 ? 'Moderate — widely felt' : (eq.magnitude ?? 0) >= 4 ? 'Light — noticeable near epicenter' : 'Minor — instrumentally recorded only'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Volcanic Table */}
        {(selectedTab === 'all' || selectedTab === 'volcanic') && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">Volcanic Alert Status</h2>
              <p className="text-xs text-gray-500 mt-0.5">USGS Volcano Hazards Program alert levels for monitored volcanoes worldwide</p>
            </div>
            {volcanoes.length === 0 ? (
              <div className="px-5 py-8 text-center text-gray-500 text-sm">No volcano data available</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="px-5 py-3 font-medium">Volcano</th>
                      <th className="px-5 py-3 font-medium">Alert Level</th>
                      <th className="px-5 py-3 font-medium">Aviation Color</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Array.isArray(volcanoes) ? volcanoes : []).filter((v: any) => v.alert_level && v.alert_level.toLowerCase() !== 'normal').slice(0, 15).map((v: any, i: number) => (
                      <tr key={i} className="border-b border-gray-800 hover:bg-gray-800/50">
                        <td className="px-5 py-3 text-gray-200 font-medium">{v.name || 'Unnamed'}</td>
                        <td className="px-5 py-3">
                          <span className="px-2 py-0.5 rounded text-xs font-bold uppercase" style={{ backgroundColor: getSeverityColor(v.alert_level) + '22', color: getSeverityColor(v.alert_level) }}>
                            {v.alert_level}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-400">{v.aviation_color_code || v.aviation_color || '--'}</td>
                        <td className="px-5 py-3 text-gray-400 text-xs">{v.status || 'Monitoring active'}</td>
                      </tr>
                    ))}
                    {volcanoes.filter((v: any) => v.alert_level && v.alert_level.toLowerCase() !== 'normal').length === 0 && (
                      <tr><td colSpan={4} className="px-5 py-6 text-center text-green-400 text-sm">All monitored volcanoes at Normal background alert level</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Storms Table */}
        {(selectedTab === 'all' || selectedTab === 'storm') && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">Active Tropical Systems</h2>
              <p className="text-xs text-gray-500 mt-0.5">Named storms tracked by NOAA NHC (Atlantic/East Pacific) and JTWC (Western Pacific)</p>
            </div>
            {storms.length === 0 ? (
              <div className="px-5 py-8 text-center text-green-400 text-sm">No active tropical systems currently being tracked globally</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="px-5 py-3 font-medium">System Name</th>
                      <th className="px-5 py-3 font-medium">Category</th>
                      <th className="px-5 py-3 font-medium">Max Wind</th>
                      <th className="px-5 py-3 font-medium">Movement</th>
                      <th className="px-5 py-3 font-medium">Basin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Array.isArray(storms) ? storms : []).map((s: any, i: number) => (
                      <tr key={i} className="border-b border-gray-800 hover:bg-gray-800/50">
                        <td className="px-5 py-3 text-gray-200 font-medium">{s.name || 'Unnamed System'}</td>
                        <td className="px-5 py-3">
                          <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: getSeverityColor(s.category) + '22', color: getSeverityColor(s.category) }}>
                            {s.category || 'Tropical Depression'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-400">{typeof s.wind_mph === 'number' ? `${Math.round(s.wind_mph)} mph` : '--'}</td>
                        <td className="px-5 py-3 text-gray-400 text-xs">{s.movement || 'Direction unknown'}</td>
                        <td className="px-5 py-3 text-gray-400">{s.basin || 'Unknown basin'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Floods Table */}
        {(selectedTab === 'all' || selectedTab === 'flood') && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">Active Flood Warnings</h2>
              <p className="text-xs text-gray-500 mt-0.5">Flood events reported through GDACS (Global Disaster Alert and Coordination System)</p>
            </div>
            {floods.length === 0 ? (
              <div className="px-5 py-8 text-center text-gray-500 text-sm">No active flood warnings from GDACS at this time</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="px-5 py-3 font-medium">Event</th>
                      <th className="px-5 py-3 font-medium">Severity</th>
                      <th className="px-5 py-3 font-medium">Reported</th>
                      <th className="px-5 py-3 font-medium">Coordinates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Array.isArray(floods) ? floods : []).map((f: any, i: number) => (
                      <tr key={i} className="border-b border-gray-800 hover:bg-gray-800/50">
                        <td className="px-5 py-3 text-gray-200">{f.name || 'Flood Event'}</td>
                        <td className="px-5 py-3">
                          <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: getSeverityColor(f.severity) + '22', color: getSeverityColor(f.severity) }}>
                            {f.severity || 'Moderate'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-400">{f.date || 'N/A'}</td>
                        <td className="px-5 py-3 text-gray-500 text-xs">{typeof f.lat === 'number' && typeof f.lon === 'number' ? `${f.lat.toFixed(2)}°, ${f.lon.toFixed(2)}°` : '--'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Wildfires Table */}
        {(selectedTab === 'all' || selectedTab === 'fire') && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">Thermal Anomaly Detections (Wildfire Indicators)</h2>
              <p className="text-xs text-gray-500 mt-0.5">NASA FIRMS satellite-detected thermal anomalies — high-confidence fire pixels in last 24 hours</p>
            </div>
            {wildfires.length === 0 ? (
              <div className="px-5 py-8 text-center text-gray-500 text-sm">No high-confidence fire detections in the current window</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="px-5 py-3 font-medium">Detection ID</th>
                      <th className="px-5 py-3 font-medium">Brightness</th>
                      <th className="px-5 py-3 font-medium">Confidence</th>
                      <th className="px-5 py-3 font-medium">Satellite</th>
                      <th className="px-5 py-3 font-medium">Coordinates</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Array.isArray(wildfires) ? wildfires : []).slice(0, 25).map((w: any, i: number) => (
                      <tr key={i} className="border-b border-gray-800 hover:bg-gray-800/50">
                        <td className="px-5 py-3 text-gray-200 text-xs font-mono">{w.acq_id || `DET-${i}`}</td>
                        <td className="px-5 py-3 text-gray-400">{typeof w.brightness === 'number' ? `${Math.round(w.brightness)} K` : '--'}</td>
                        <td className="px-5 py-3">
                          <span className={`text-xs font-medium ${typeof w.confidence === 'number' && w.confidence >= 80 ? 'text-red-400' : 'text-yellow-400'}`}>
                            {typeof w.confidence === 'number' ? `${w.confidence}%` : '--'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-400 text-xs">{w.satellite || 'Unknown'}</td>
                        <td className="px-5 py-3 text-gray-500 text-xs">{typeof w.lat === 'number' && typeof w.lon === 'number' ? `${w.lat.toFixed(2)}°, ${w.lon.toFixed(2)}°` : '--'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Context */}
      <div className="px-6 py-4 border-t border-gray-800 bg-gray-900">
        <p className="text-xs text-gray-500 leading-relaxed">
          Data sources: USGS Earthquake Hazards Program (M2.5+ global feed, 7-day window), USGS Volcano Hazards Program (alert levels), NOAA National Hurricane Center & JTWC (tropical systems), GDACS Global Disaster Alert System (floods), NASA FIRMS (thermal anomaly detections). All timestamps in UTC. Auto-refreshes every 5 minutes. This dashboard provides situational awareness only — always consult official civil protection agencies for emergency decisions.
        </p>
      </div>
    </div>
  );
};
export default HazardsPremiumDarkThemeDefa_03;