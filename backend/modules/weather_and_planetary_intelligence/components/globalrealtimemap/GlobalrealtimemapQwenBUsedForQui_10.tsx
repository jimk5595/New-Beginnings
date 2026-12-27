import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GlobalRealTimeMap, OpenStreetMap } from 'lucide-react';



const GlobalrealtimemapQwenBUsedForQui_10:  React.FC = () => {
  const mapRef = useRef<any>(null);
  const markerLayersRef = useRef<Record<string, any>>({});
  const coordsRef = useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.0060 });

  const [lat, setLat] = useState<number>(0);
  const [lon, setLon] = useState<number>(0);
  const [hazardData, setHazardData] = useState<any>(null);
  const [seismicData, setSeismicData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [showQuakes, setShowQuakes] = useState(true);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [showStorms, setShowStorms] = useState(true);
  const [showFires, setShowFires] = useState(true);
  const [showFloods, setShowFloods] = useState(true);

  const fetchAll = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      setLoading(false);
      setError('Data acquisition timed out — tap Retry.');
    }, 10000);
    try {
      const [hz, sq] = await Promise.all([
        fetch(`/api/weather_and_planetary_intelligence/hazards/summary?lat=${targetLat}&lon=${targetLon}`),
        fetch(`/api/weather_and_planetary_intelligence/seismic/feed`)
      ]);
      if (hz.ok) {
        setHazardData(await hz.json());
      } else {
        setError('Live hazard data temporarily unavailable');
        setHazardData({});
      }
      if (sq.ok) {
        setSeismicData(await sq.json());
      } else {
        setSeismicData({ earthquakes: [], count: 0 });
      }
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e) {
      setError('Network error — retry available');
      setHazardData({});
      setSeismicData({ earthquakes: [], count: 0 });
    } finally {
      clearTimeout(t);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported — using default location.');
      fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        fetchAll(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocationError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
        fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    const id = setInterval(() => fetchAll(coordsRef.current.lat, coordsRef.current.lon), 300000);
    return () => clearInterval(id);
  }, [fetchAll]);

  useEffect(() => {
    if (mapRef.current && lat !== 0 && lon !== 0) {
      mapRef.current.setView([lat, lon], mapRef.current.getZoom());
    }
  }, [lat, lon]);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat: cLat, lon: cLon } = coordsRef.current;
    const map = L?.map(node, {
      zoomControl: true,
      scrollWheelZoom: false,
      minZoom: 2,
      maxZoom: 10
    }).setView([cLat, cLon], 3);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OpenStreetMap contributors',
      zIndex: 100
    }).addTo(map);
    markerLayersRef.current = {
      quakes: L.layerGroup().addTo(map),
      volcanoes: L.layerGroup().addTo(map),
      storms: L.layerGroup().addTo(map),
      fires: L.layerGroup().addTo(map),
      floods: L.layerGroup().addTo(map)
    };
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
  }, []);

  // Earthquake markers
  useEffect(() => {
    const layer = markerLayersRef.current.quakes;
    if (!map || !layer) return;
    layer.clearLayers();
    const items = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
    items?.forEach((eq: any) => {
      const color = eq.depth_km <= 30 ? '#f97316' : eq.depth_km <= 100 ? '#ef4444' : '#a855f7';
      L.circleMarker([eq.lat, eq.lon], {
        radius: Math.max(3, (typeof eq.magnitude === 'number' ? eq.magnitude * 2 : 3)),
        color,
        fillColor: color,
        fillOpacity: 0.65,
        weight: 1
      })
        .bindPopup(
          `<b>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</b><br/>` +
          `${eq.place || 'Unknown'}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>${eq.time_str || ''}`
        )
        .addTo(layer);
    });
    console.log('[GlobalRealTimeMap] quake markers plotted:', items.length);
  }, [seismicData]);

  // Volcano markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    const volcanoes = Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : [];
    const active = volcanoes?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background');
    active?.forEach((v: any) => {
      L.circleMarker([v.lat, v.lon], {
        radius: 8,
        color: '#8b5cf6',
        fillColor: '#8b5cf6',
        fillOpacity: 0.7,
        weight: 2
      })
        .bindPopup(`<b>${v.name || 'Volcano'}</b><br/>Alert: ${v.alert_level}<br/>${v.country || ''}`)
        .addTo(layer);
    });
    console.log('[GlobalRealTimeMap] volcano markers plotted:', active.length);
  }, [hazardData]);

  // Storm markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    const storms = Array.isArray(hazardData?.storms) ? hazardData.storms : [];
    storms?.forEach((s: any) => {
      L.circleMarker([s.lat, s.lon], {
        radius: 10,
        color: '#06b6d4',
        fillColor: '#06b6d4',
        fillOpacity: 0.6,
        weight: 2
      })
        .bindPopup(`<b>${s.name || 'Tropical System'}</b><br/>Type: ${s.type || 'TC'}<br/>${s.category || ''}`)
        .addTo(layer);
    });
    console.log('[GlobalRealTimeMap] storm markers plotted:', storms.length);
  }, [hazardData]);

  // Fire markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    const fires = Array.isArray(hazardData?.fires) ? hazardData.fires : [];
    fires?.forEach((f: any) => {
      L.circleMarker([f.lat, f.lon], {
        radius: 5,
        color: '#f59e0b',
        fillColor: '#f59e0b',
        fillOpacity: 0.7,
        weight: 1
      })
        .bindPopup(`<b>Wildfire</b><br/>Brightness: ${typeof f.brightness === 'number' ? f.brightness.toFixed(1) : 'N/A'}K<br/>Date: ${f.acq_date || 'N/A'}<br/>Confidence: ${f.confidence || 'N/A'}`)
        .addTo(layer);
    });
    console.log('[GlobalRealTimeMap] fire markers plotted:', fires.length);
  }, [hazardData]);

  // Flood markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    const floods = Array.isArray(hazardData?.floods) ? hazardData.floods : [];
    floods?.forEach((fl: any) => {
      L.circleMarker([fl.lat, fl.lon], {
        radius: 8,
        color: '#3b82f6',
        fillColor: '#3b82f6',
        fillOpacity: 0.6,
        weight: 2
      })
        .bindPopup(`<b>${fl.name || 'Flood Event'}</b><br/>Severity: ${fl.severity || 'Unknown'}<br/>Date: ${fl.date || 'N/A'}`)
        .addTo(layer);
    });
    console.log('[GlobalRealTimeMap] flood markers plotted:', floods.length);
  }, [hazardData]);

  const toggleLayer = (key: string, setter: React.Dispatch<React.SetStateAction<boolean>>, current: boolean) => {
    setter(prev => {
      const next = !prev;
      const l = markerLayersRef.current[key];
      if (mapRef.current && l) {
        next ? mapRef.current.addLayer(l) : mapRef.current.removeLayer(l);
      }
      return next;
    });
  };

  const earthquakeCount = seismicData?.count ?? (Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes.length : 0);
  const volcanoCount = Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').length : 0;
  const stormCount = Array.isArray(hazardData?.storms) ? hazardData.storms.length : 0;
  const fireCount = Array.isArray(hazardData?.fires) ? hazardData.fires.length : 0;
  const floodCount = Array.isArray(hazardData?.floods) ? hazardData.floods.length : 0;

  const recentQuakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes?.slice(0, 10) : [];

  return (
    <div className="min-h-screen w-full bg-gray-950 text-white" style={{ overflowY: 'auto' }}>
      {/* Header */}
      <div className="p-4 border-b border-gray-800">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <Globe2 size={28} className="text-cyan-400" />
            <div>
              <h1 className="text-xl font-bold">Global Real-Time Hazard Map</h1>
              <p className="text-xs text-gray-400">
                Live multi-source monitoring — Earthquakes · Volcanoes · Storms · Wildfires · Floods
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <span className="text-xs text-gray-500">Updated: {lastUpdated}</span>
            )}
            <button
              onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)}
              className="flex items-center gap-1 px-3 py-1.5 bg-cyan-700 hover:bg-cyan-600 rounded text-sm transition-colors"
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>
        {locationError && (
          <div className="mt-2 p-2 bg-yellow-900/40 border border-yellow-700 rounded text-yellow-300 text-sm">
            {locationError}
          </div>
        )}
        {error && (
          <div className="mt-2 p-2 bg-red-900/40 border border-red-700 rounded text-red-300 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button
              onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)}
              className="px-2 py-1 bg-red-700 hover:bg-red-600 rounded text-xs"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <Activity size={16} className="text-orange-400" />
            <span className="text-xs text-gray-400">Earthquakes</span>
          </div>
          <div className="text-2xl font-bold text-orange-400">{earthquakeCount}</div>
          <div className="text-xs text-gray-500">7-Day M2.5+</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle size={16} className="text-violet-400" />
            <span className="text-xs text-gray-400">Active Volcanoes</span>
          </div>
          <div className="text-2xl font-bold text-violet-400">{volcanoCount}</div>
          <div className="text-xs text-gray-500">Warning/Watch/Advisory</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <Wind size={16} className="text-cyan-400" />
            <span className="text-xs text-gray-400">Tropical Storms</span>
          </div>
          <div className="text-2xl font-bold text-cyan-400">{stormCount}</div>
          <div className="text-xs text-gray-500">Active worldwide</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <Flame size={16} className="text-amber-400" />
            <span className="text-xs text-gray-400">Wildfire Hotspots</span>
          </div>
          <div className="text-2xl font-bold text-amber-400">{fireCount}</div>
          <div className="text-xs text-gray-500">NASA FIRMS VIIRS</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-1">
            <Droplets size={16} className="text-blue-400" />
            <span className="text-xs text-gray-400">Flood Events</span>
          </div>
          <div className="text-2xl font-bold text-blue-400">{floodCount}</div>
          <div className="text-xs text-gray-500">GDACS Active</div>
        </div>
      </div>

      {/* Layer Toggles */}
      <div className="px-4 pb-3 flex flex-wrap gap-2">
        <button
          onClick={() => toggleLayer('quakes', setShowQuakes, showQuakes)}
          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${showQuakes ? 'bg-orange-700 text-white' : 'bg-gray-800 text-gray-400'}`}
        >
          🌍 Earthquakes
        </button>
        <button
          onClick={() => toggleLayer('volcanoes', setShowVolcanoes, showVolcanoes)}
          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${showVolcanoes ? 'bg-violet-700 text-white' : 'bg-gray-800 text-gray-400'}`}
        >
          🌋 Volcanoes
        </button>
        <button
          onClick={() => toggleLayer('storms', setShowStorms, showStorms)}
          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${showStorms ? 'bg-cyan-700 text-white' : 'bg-gray-800 text-gray-400'}`}
        >
          🌀 Storms
        </button>
        <button
          onClick={() => toggleLayer('fires', setShowFires, showFires)}
          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${showFires ? 'bg-amber-700 text-white' : 'bg-gray-800 text-gray-400'}`}
        >
          🔥 Wildfires
        </button>
        <button
          onClick={() => toggleLayer('floods', setShowFloods, showFloods)}
          className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${showFloods ? 'bg-blue-700 text-white' : 'bg-gray-800 text-gray-400'}`}
        >
          💧 Floods
        </button>
      </div>

      {/* Map Container with Legend Overlay */}
      <div className="px-4 pb-4 relative">
        <div ref={mapCallbackRef} style={{ height: '520px', width: '100%', maxHeight: '70vh' }} className="rounded-lg border border-gray-800" />
        {/* On-map legend */}
        <div
          className="absolute top-6 left-6 bg-gray-900/90 border border-gray-700 rounded-lg p-3 text-xs space-y-1.5"
          style={{ pointerEvents: 'none', zIndex: 1000 }}
        >
          <div className="font-semibold text-gray-300 mb-2 flex items-center gap-1">
            <Layers size={12} /> Map Legend
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#f97316' }} />
            <span className="text-gray-400">Shallow EQ (0–30 km)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#ef4444' }} />
            <span className="text-gray-400">Intermediate EQ (30–100 km)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#a855f7' }} />
            <span className="text-gray-400">Deep EQ (&gt;100 km)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#06b6d4' }} />
            <span className="text-gray-400">Tropical Storm</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#f59e0b' }} />
            <span className="text-gray-400">Wildfire Hotspot</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#3b82f6' }} />
            <span className="text-gray-400">Flood Event</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: '#8b5cf6' }} />
            <span className="text-gray-400">Volcanic Alert</span>
          </div>
        </div>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-950/60 rounded-lg" style={{ zIndex: 1001 }}>
            <div className="text-center">
              <RefreshCw size={24} className="animate-spin text-cyan-400 mx-auto mb-2" />
              <span className="text-sm text-gray-300">Loading Global Map...</span>
            </div>
          </div>
        )}
      </div>

      {/* Recent Earthquakes List */}
      <div className="px-4 pb-4">
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Activity size={18} className="text-orange-400" />
          Recent Significant Earthquakes (M2.5+, Past 7 Days)
        </h2>
        {recentQuakes.length === 0 ? (
          <div className="text-gray-500 text-sm p-4 bg-gray-900 rounded-lg border border-gray-800">
            No significant earthquakes detected in the past 7 days.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400">
                  <th className="text-left py-2 px-2">Magnitude</th>
                  <th className="text-left py-2 px-2">Location</th>
                  <th className="text-left py-2 px-2">Depth</th>
                  <th className="text-left py-2 px-2">Time (UTC)</th>
                  <th className="text-left py-2 px-2">Details</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(recentQuakes) ? recentQuakes : []).map((eq: any, idx: number) => (
                  <tr key={idx} className="border-b border-gray-800/50 hover:bg-gray-900/50">
                    <td className="py-2 px-2">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-xs font-bold"
                        style={{
                          backgroundColor: typeof eq.magnitude === 'number' && eq.magnitude >= 5 ? '#dc2626' : typeof eq.magnitude === 'number' && eq.magnitude >= 4 ? '#ea580c' : '#ca8a04',
                          color: 'white'
                        }}
                      >
                        M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-gray-300">{eq.place || 'Unknown Region'}</td>
                    <td className="py-2 px-2 text-gray-400">
                      {typeof eq.depth_km === 'number' ? `${eq.depth_km.toFixed(1)} km` : 'N/A'}
                    </td>
                    <td className="py-2 px-2 text-gray-400">{eq.time_str || 'N/A'}</td>
                    <td className="py-2 px-2">
                      <button
                        onClick={() => setSelectedEvent(eq)}
                        className="px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded text-xs text-cyan-400 transition-colors"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Panels: Storms / Fires / Floods */}
      <div className="px-4 pb-6" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        {/* Storm Panel */}
        <div className="flex-1 min-w-[280px] bg-gray-900 border border-gray-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-cyan-400 mb-3 flex items-center gap-2">
            <Wind size={16} /> Active Tropical Storms ({stormCount})
          </h3>
          {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).length === 0 ? (
            <p className="text-gray-500 text-xs">No active tropical systems worldwide.</p>
          ) : (
            <div className="space-y-2">
              {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).slice(0, 5).map((s: any, i: number) => (
                <div key={i} className="p-2 bg-gray-800 rounded text-xs">
                  <div className="font-medium text-cyan-300">{s.name || `System ${i + 1}`}</div>
                  <div className="text-gray-400">{s.type || 'Tropical'} {s.category ? `· Cat ${s.category}` : ''}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fire Panel */}
        <div className="flex-1 min-w-[280px] bg-gray-900 border border-gray-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-amber-400 mb-3 flex items-center gap-2">
            <Flame size={16} /> Wildfire Hotspots ({fireCount})
          </h3>
          {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).length === 0 ? (
            <p className="text-gray-500 text-xs">No active hotspot detections from NASA FIRMS.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).slice(0, 8).map((f: any, i: number) => (
                <div key={i} className="p-2 bg-gray-800 rounded text-xs">
                  <div className="text-amber-300">
                    Brightness: {typeof f.brightness === 'number' ? f.brightness.toFixed(1) : 'N/A'}K
                  </div>
                  <div className="text-gray-400">
                    {f.lat?.toFixed?.(2) ?? '?°'}, {f.lon?.toFixed?.(2) ?? '?°'} · {f.acq_date || 'N/A'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Flood Panel */}
        <div className="flex-1 min-w-[280px] bg-gray-900 border border-gray-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-blue-400 mb-3 flex items-center gap-2">
            <Droplets size={16} /> Flood Warnings ({floodCount})
          </h3>
          {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).length === 0 ? (
            <p className="text-gray-500 text-xs">No active flood events from GDACS.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).slice(0, 5).map((fl: any, i: number) => (
                <div key={i} className="p-2 bg-gray-800 rounded text-xs">
                  <div className="font-medium text-blue-300">{fl.name || `Flood Event ${i + 1}`}</div>
                  <div className="text-gray-400">Severity: {fl.severity || 'Unknown'} · {fl.date || 'N/A'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Selected Event Detail Portal */}
      {selectedEvent && ReactDOM.createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={() => setSelectedEvent(null)}>
          <div
            className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Earthquake Detail</h3>
              <button
                onClick={() => setSelectedEvent(null)}
                className="text-gray-400 hover:text-white text-xl leading-none"
              >
                ×
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Magnitude:</span>
                <span className="font-mono font-bold text-orange-400">
                  M{typeof selectedEvent.magnitude === 'number' ? selectedEvent.magnitude.toFixed(1) : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Depth:</span>
                <span className="text-white">
                  {typeof selectedEvent.depth_km === 'number' ? `${selectedEvent.depth_km.toFixed(1)} km` : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Location:</span>
                <span className="text-white text-right max-w-[200px]">{selectedEvent.place || 'Unknown'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Coordinates:</span>
                <span className="text-white font-mono text-xs">
                  {typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(4) : '?'},{' '}
                  {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(4) : '?'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Time (UTC):</span>
                <span className="text-white">{selectedEvent.time_str || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Depth Classification:</span>
                <span className="text-white">
                  {typeof selectedEvent.depth_km === 'number'
                    ? selectedEvent.depth_km <= 30 ? 'Shallow (0–30 km)' : selectedEvent.depth_km <= 100 ? 'Intermediate (30–100 km)' : 'Deep (>100 km)'
                    : 'Unknown'}
                </span>
              </div>
              <div className="pt-2 border-t border-gray-800">
                <span className="text-gray-400 text-xs">Source: USGS Earthquake Hazards Program</span>
              </div>
              <div className="pt-1">
                <span className="text-gray-400 text-xs">
                  {typeof selectedEvent.magnitude === 'number' && selectedEvent.magnitude >= 5.0
                    ? '⚠️ This is a strong earthquake that could cause damage near the epicenter.'
                    : typeof selectedEvent.magnitude === 'number' && selectedEvent.magnitude >= 4.0
                    ? 'Moderate earthquake — may be felt in nearby populated areas.'
                    : 'Minor to light earthquake — typically not felt by people.'}
                </span>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
export default GlobalrealtimemapQwenBUsedForQui_10;