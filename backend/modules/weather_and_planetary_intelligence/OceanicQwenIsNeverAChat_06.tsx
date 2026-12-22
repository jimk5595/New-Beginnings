import React, { useCallback, useEffect, useRef, useState } from 'react';
const OceanicQwenIsNeverAChat_06:  React.FC = () => {
  const [oceanData, setOceanData] = useState<any>(null);
  const [forecast, setForecast] = useState<any[]>([]);
  const [currentVectors, setCurrentVectors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'currents' | 'waves' | 'forecast'>('overview');
  const [selectedRegion, setSelectedRegion] = useState('North Atlantic');
  const [showSST, setShowSST] = useState(false);
  const [aiBriefing, setAiBriefing] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const sstLayerRef = useRef<any>(null);

  const regions: Record<string, { lat: number; lon: number }> = {
    'North Atlantic': { lat: 40.0, lon: -40.0 },
    'Gulf Stream': { lat: 35.0, lon: -65.0 },
    'Equatorial Pacific': { lat: 0.0, lon: -150.0 },
    'South Atlantic': { lat: -30.0, lon: -20.0 },
    'Indian Ocean': { lat: -20.0, lon: 75.0 },
    'North Pacific': { lat: 40.0, lon: 160.0 },
    'Mediterranean Sea': { lat: 35.0, lon: 18.0 },
    'Caribbean Sea': { lat: 15.0, lon: -75.0 },
    'Bering Sea': { lat: 55.0, lon: -175.0 },
    'Coral Sea': { lat: -15.0, lon: 150.0 }
  };

  const fetchData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOceanData(data);
      setForecast(Array.isArray(data?.daily_forecast) ? data.daily_forecast : []);
      setCurrentVectors(Array.isArray(data?.current_vectors) ? data.current_vectors : []);
    } catch (e: any) {
      setError(e.message || 'Failed to fetch ocean data');
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const coords = regions[selectedRegion] || regions['North Atlantic'];
    fetchData(coords.lat, coords.lon);
  }, [selectedRegion, fetchData]);

  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
    const L = window.L;
    const coords = regions[selectedRegion] || regions['North Atlantic'];
    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: true,
      minZoom: 2,
      maxZoom: 8
    }).setView([coords.lat, coords.lon], 3);
    map.setMaxBounds([[-85, -180], [85, 180]]);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      zIndex: 100
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [selectedRegion]);

  useEffect(() => {
    if (!mapInstanceRef.current || !markerLayerRef.current || !window.L) return;
    const L = window.L;
    markerLayerRef.current.clearLayers();

    if (Array.isArray(currentVectors) && currentVectors.length > 0) {
      currentVectors.forEach((v: any) => {
        if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
        const speed = typeof v.speed_kt === 'number' ? v.speed_kt : 0;
        const dir = typeof v.direction_deg === 'number' ? v.direction_deg : 0;
        const arrowLen = Math.max(1.5, Math.min(6, speed * 1.2));
        const rad = ((dir - 90) * Math.PI) / 180;
        const endLat = v.lat + arrowLen * Math.sin(rad);
        const endLon = v.lon + arrowLen * Math.cos(rad);

        L.polyline([[v.lat, v.lon], [endLat, endLon]], {
          color: speed > 3 ? '#ef4444' : speed > 1.5 ? '#f59e0b' : '#3b82f6',
          weight: 3,
          opacity: 0.85
        }).addTo(markerLayerRef.current!);

        const headLen = arrowLen * 0.3;
        const perpRad1 = ((dir - 90 - 30) * Math.PI) / 180;
        const perpRad2 = ((dir - 90 + 30) * Math.PI) / 180;
        L.polyline([
          [endLat, endLon],
          [endLat - headLen * Math.sin(perpRad1), endLon - headLen * Math.cos(perpRad1)]
        ], { color: speed > 3 ? '#ef4444' : speed > 1.5 ? '#f59e0b' : '#3b82f6', weight: 2, opacity: 0.85 }).addTo(markerLayerRef.current!);
        L.polyline([
          [endLat, endLon],
          [endLat - headLen * Math.sin(perpRad2), endLon - headLen * Math.cos(perpRad2)]
        ], { color: speed > 3 ? '#ef4444' : speed > 1.5 ? '#f59e0b' : '#3b82f6', weight: 2, opacity: 0.85 }).addTo(markerLayerRef.current!);

        L.circleMarker([v.lat, v.lon], {
          radius: 4,
          fillColor: speed > 3 ? '#ef4444' : speed > 1.5 ? '#f59e0b' : '#3b82f6',
          fillOpacity: 0.9,
          color: '#fff',
          weight: 1
        }).bindPopup(`<b>Current Vector</b><br>Speed: ${speed.toFixed(2)} kt<br>Direction: ${dir.toFixed(0)}°<br>Lat: ${v.lat.toFixed(2)}, Lon: ${v.lon.toFixed(2)}`).addTo(markerLayerRef.current!);
      });
    }
  }, [currentVectors]);

  useEffect(() => {
    if (!mapInstanceRef.current || !window.L) return;
    const L = window.L;
    if (showSST && oceanData?.owm_api_key) {
      if (!sstLayerRef.current) {
        sstLayerRef.current = L.tileLayer(
          `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${oceanData.owm_api_key}`,
          { opacity: 0.65, zIndex: 200, attribution: '©OpenWeatherMap' }
        ).addTo(mapInstanceRef.current);
      } else {
        sstLayerRef.current.addTo(mapInstanceRef.current);
      }
    } else if (sstLayerRef.current) {
      sstLayerRef.current.remove();
    }
  }, [showSST, oceanData]);

  const generateAIBriefing = async () => {
    setAiLoading(true);
    try {
      const coords = regions[selectedRegion] || regions['North Atlantic'];
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) {
        const data = await res.json();
        const marinReport = data?.domain_reports?.['Marin Kai'] || '';
        setAiBriefing(marinReport || 'No marine analysis available at this time.');
      } else {
        setAiBriefing('AI briefing service temporarily unavailable.');
      }
    } catch {
      setAiBriefing('Failed to connect to AI analysis service.');
    } finally {
      setAiLoading(false);
    }
  };

  const compassLabel = (deg: number): string => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  const getWaveIcon = (height: number): string => {
    if (height > 4) return '🌊';
    if (height > 2) return '🌊';
    if (height > 1) return '〰️';
    return '💧';
  };

  const getSSTColor = (temp: number): string => {
    if (temp > 28) return '#ef4444';
    if (temp > 24) return '#f97316';
    if (temp > 18) return '#eab308';
    if (temp > 12) return '#22c55e';
    if (temp > 6) return '#3b82f6';
    return '#6366f1';
  };

  if (loading && !oceanData) {
    return (
      <div className="flex flex-col items-center justify-center w-full" style={{ minHeight: '60vh' }}>
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-cyan-400 mb-4"></div>
        <p className="text-cyan-300 text-lg">Acquiring oceanic intelligence...</p>
        <p className="text-slate-500 text-sm mt-1">Fetching marine telemetry for {selectedRegion}</p>
      </div>
    );
  }

  return (
    <div className="w-full" style={{ backgroundColor: '#0a0e1a', minHeight: '100vh' }}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🌊</span>
            <div>
              <h1 className="text-xl font-bold text-white">Oceanic Intelligence</h1>
              <p className="text-xs text-slate-400">Real-time marine conditions, currents, and wave analysis</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="bg-slate-800 text-white text-sm rounded px-3 py-1.5 border border-slate-700 focus:border-cyan-500 outline-none"
            >
              {Object.keys(regions).map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <button
              onClick={() => setShowSST(prev => !prev)}
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${showSST ? 'bg-orange-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
            >
              SST {showSST ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={generateAIBriefing}
              disabled={aiLoading}
              className="px-3 py-1.5 rounded text-sm font-medium bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-50 transition-colors"
            >
              {aiLoading ? 'Analyzing...' : 'AI Marine Briefing'}
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mx-4 mt-3 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-300 text-sm flex items-center justify-between">
          <span>⚠️ {error}</span>
          <button
            onClick={() => { const c = regions[selectedRegion]; fetchData(c.lat, c.lon); }}
            className="px-2 py-1 bg-red-700 rounded text-white text-xs hover:bg-red-600"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stat Cards Row */}
      <div className="px-4 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Sea Surface Temp', value: oceanData?.sea_surface_temp != null ? `${Number(oceanData.sea_surface_temp).toFixed(1)}°F` : '--', icon: '🌡️', color: getSSTColor(Number(oceanData?.sea_surface_temp ?? 0)) },
          { label: 'Wave Height', value: oceanData?.wave_height != null ? `${Number(oceanData.wave_height).toFixed(1)} m` : '--', icon: getWaveIcon(Number(oceanData?.wave_height ?? 0)), color: '#3b82f6' },
          { label: 'Wave Period', value: oceanData?.wave_period != null ? `${Number(oceanData.wave_period).toFixed(1)} s` : '--', icon: '⏱️', color: '#8b5cf6' },
          { label: 'Swell Height', value: oceanData?.swell_height != null ? `${Number(oceanData.swell_height).toFixed(1)} m` : '--', icon: '📐', color: '#06b6d4' },
          { label: 'Swell Direction', value: oceanData?.swell_direction_label || (oceanData?.swell_direction != null ? compassLabel(Number(oceanData.swell_direction)) : '--'), icon: '🧭', color: '#10b981' },
          { label: 'Current Speed', value: oceanData?.current_speed != null ? `${Number(oceanData.current_speed).toFixed(2)} kt` : '--', icon: '💨', color: '#f59e0b' }
        ].map((stat, i) => (
          <div key={i} className="bg-slate-900 rounded-lg p-3 border border-slate-800">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-base">{stat.icon}</span>
              <span className="text-xs text-slate-400 uppercase tracking-wide">{stat.label}</span>
            </div>
            <div className="text-lg font-bold" style={{ color: stat.color }}>{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Tab Navigation */}
      <div className="px-4 flex gap-1 border-b border-slate-800">
        {(['overview', 'currents', 'waves', 'forecast'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 ${activeTab === tab ? 'border-cyan-400 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <div className="p-4">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* Map */}
            <div className="rounded-lg overflow-hidden border border-slate-800 relative" style={{ height: '480px', width: '100%', maxHeight: '70vh' }}>
              <div ref={mapRef} style={{ height: '100%', width: '100%' }}></div>
              {/* Map Legend */}
              <div className="absolute bottom-3 left-3 bg-slate-900/90 rounded-lg p-3 text-xs z-[1000]" style={{ pointerEvents: 'none' }}>
                <div className="font-semibold text-white mb-2">Current Vectors</div>
                <div className="flex items-center gap-2 mb-1"><span className="w-3 h-0.5 bg-red-500 inline-block"></span><span className="text-slate-300">&gt; 3 kt (Strong)</span></div>
                <div className="flex items-center gap-2 mb-1"><span className="w-3 h-0.5 bg-yellow-500 inline-block"></span><span className="text-slate-300">1.5–3 kt (Moderate)</span></div>
                <div className="flex items-center gap-2 mb-1"><span className="w-3 h-0.5 bg-blue-500 inline-block"></span><span className="text-slate-300">&lt; 1.5 kt (Light)</span></div>
                {showSST && (
                  <>
                    <div className="mt-2 pt-2 border-t border-slate-700 font-semibold text-white mb-1">SST Overlay Active</div>
                    <div className="flex items-center gap-1">
                      <span className="w-16 h-2 rounded" style={{ background: 'linear-gradient(to right, #6366f1, #3b82f6, #22c55e, #eab308, #f97316, #ef4444)' }}></span>
                    </div>
                    <div className="flex justify-between text-slate-400 mt-0.5"><span>Cold</span><span>Warm</span></div>
                  </>
                )}
              </div>
              {/* Region Label */}
              <div className="absolute top-3 left-3 bg-slate-900/80 rounded px-3 py-1.5 text-sm text-white z-[1000]">
                📍 {selectedRegion} ({regions[selectedRegion]?.lat?.toFixed(1)}°, {regions[selectedRegion]?.lon?.toFixed(1)}°)
              </div>
            </div>

            {/* Current Conditions Detail */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
                <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
                  <span>🌡️</span> Thermal Analysis
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Sea Surface Temperature</span>
                    <span className="text-white font-medium">{oceanData?.sea_surface_temp != null ? `${Number(oceanData.sea_surface_temp).toFixed(1)}°F` : '--'}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Thermal Classification</span>
                    <span className="font-medium" style={{ color: getSSTColor(Number(oceanData?.sea_surface_temp ?? 0)) }}>
                      {Number(oceanData?.sea_surface_temp ?? 0) > 28 ? 'Tropical Warm' : Number(oceanData?.sea_surface_temp ?? 0) > 22 ? 'Subtropical' : Number(oceanData?.sea_surface_temp ?? 0) > 15 ? 'Temperate' : Number(oceanData?.sea_surface_temp ?? 0) > 8 ? 'Cool Temperate' : 'Polar/Cold'}
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full mt-2" style={{ background: 'linear-gradient(to right, #6366f1, #3b82f6, #22c55e, #eab308, #f97316, #ef4444)', position: 'relative' }}>
                    {oceanData?.sea_surface_temp != null && (
                      <div className="absolute top-[-4px] w-1 h-5 bg-white rounded" style={{ left: `${Math.max(0, Math.min(100, ((Number(oceanData.sea_surface_temp) + 10) / 100) * 100))}%` }}></div>
                    )}
                  </div>
                  <div className="flex justify-between text-xs text-slate-500"><span>-10°F</span><span>90°F</span></div>
                </div>
              </div>

              <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
                <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
                  <span>🌀</span> Wave & Swell Summary
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Primary Wave Height</span>
                    <span className="text-white font-medium">{oceanData?.wave_height != null ? `${Number(oceanData.wave_height).toFixed(1)} m (${(Number(oceanData.wave_height) * 3.281).toFixed(1)} ft)` : '--'}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Dominant Period</span>
                    <span className="text-white font-medium">{oceanData?.wave_period != null ? `${Number(oceanData.wave_period).toFixed(1)} s` : '--'}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Swell Height</span>
                    <span className="text-white font-medium">{oceanData?.swell_height != null ? `${Number(oceanData.swell_height).toFixed(1)} m` : '--'}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Swell Direction</span>
                    <span className="text-white font-medium">{oceanData?.swell_direction_label || (oceanData?.swell_direction != null ? `${compassLabel(Number(oceanData.swell_direction))} (${Number(oceanData.swell_direction).toFixed(0)}°)` : '--')}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Sea State</span>
                    <span className="font-medium text-white">
                      {Number(oceanData?.wave_height ?? 0) < 0.5 ? 'Calm (Glassy)' : Number(oceanData?.wave_height ?? 0) < 1.25 ? 'Smooth' : Number(oceanData?.wave_height ?? 0) < 2.5 ? 'Slight' : Number(oceanData?.wave_height ?? 0) < 4 ? 'Moderate' : 'Rough'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* AI Briefing Panel */}
            {aiBriefing && (
              <div className="bg-purple-950/30 rounded-lg p-4 border border-purple-800">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-purple-300 font-semibold flex items-center gap-2">
                    <span>🤖</span> Marin Kai — Marine Analysis
                  </h3>
                  <button
                    onClick={() => setAiBriefing(null)}
                    className="text-purple-400 hover:text-white text-sm px-2 py-1"
                  >
                    ✕ Close
                  </button>
                </div>
                <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{aiBriefing}</p>
              </div>
            )}
          </div>
        )}

        {/* Currents Tab */}
        {activeTab === 'currents' && (
          <div className="space-y-4">
            <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
              <h3 className="text-white font-semibold mb-3">Ocean Current Vectors — {selectedRegion}</h3>
              {Array.isArray(currentVectors) && currentVectors.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-700">
                        <th className="text-left py-2 px-3">Sample Point</th>
                        <th className="text-right py-2 px-3">Latitude</th>
                        <th className="text-right py-2 px-3">Longitude</th>
                        <th className="text-right py-2 px-3">Speed (kt)</th>
                        <th className="text-right py-2 px-3">Direction</th>
                        <th className="text-right py-2 px-3">Compass</th>
                        <th className="text-left py-2 px-3">Intensity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(currentVectors) ? currentVectors : []).map((v: any, i: number) => (
                        <tr key={i} className="border-b border-slate-800 hover:bg-slate-800/50">
                          <td className="py-2 px-3 text-white">{v.name || `Point ${i + 1}`}</td>
                          <td className="py-2 px-3 text-right text-slate-300">{typeof v.lat === 'number' ? v.lat.toFixed(2) : '--'}</td>
                          <td className="py-2 px-3 text-right text-slate-300">{typeof v.lon === 'number' ? v.lon.toFixed(2) : '--'}</td>
                          <td className="py-2 px-3 text-right font-medium" style={{ color: v.speed_kt > 3 ? '#ef4444' : v.speed_kt > 1.5 ? '#f59e0b' : '#3b82f6' }}>
                            {typeof v.speed_kt === 'number' ? v.speed_kt.toFixed(2) : '--'}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-300">{typeof v.direction_deg === 'number' ? `${v.direction_deg.toFixed(0)}°` : '--'}</td>
                          <td className="py-2 px-3 text-right text-slate-300">{typeof v.direction_deg === 'number' ? compassLabel(v.direction_deg) : '--'}</td>
                          <td className="py-2 px-3">
                            <div className="w-full bg-slate-700 rounded-full h-2" style={{ maxWidth: '100px' }}>
                              <div className="h-2 rounded-full" style={{
                                width: `${Math.min(100, (Number(v.speed_kt ?? 0) / 5) * 100)}%`,
                                backgroundColor: v.speed_kt > 3 ? '#ef4444' : v.speed_kt > 1.5 ? '#f59e0b' : '#3b82f6'
                              }}></div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-slate-400 text-center py-8">
                  <p>Current vector data unavailable for this region.</p>
                  <p className="text-xs text-slate-500 mt-1">Try selecting a different ocean basin.</p>
                </div>
              )}
            </div>

            {/* Current direction summary */}
            {Array.isArray(currentVectors) && currentVectors.length > 0 && (
              <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
                <h3 className="text-white font-semibold mb-3">Regional Current Summary</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-slate-800 rounded p-3 text-center">
                    <div className="text-xs text-slate-400 mb-1">Avg Speed</div>
                    <div className="text-lg font-bold text-cyan-400">
                      {(currentVectors.reduce((s: number, v: any) => s + (Number(v.speed_kt) || 0), 0) / currentVectors.length).toFixed(2)} kt
                    </div>
                  </div>
                  <div className="bg-slate-800 rounded p-3 text-center">
                    <div className="text-xs text-slate-400 mb-1">Max Speed</div>
                    <div className="text-lg font-bold text-red-400">
                      {Math.max(...currentVectors.map((v: any) => Number(v.speed_kt) || 0)).toFixed(2)} kt
                    </div>
                  </div>
                  <div className="bg-slate-800 rounded p-3 text-center">
                    <div className="text-xs text-slate-400 mb-1">Min Speed</div>
                    <div className="text-lg font-bold text-blue-400">
                      {Math.min(...currentVectors.map((v: any) => Number(v.speed_kt) || 0)).toFixed(2)} kt
                    </div>
                  </div>
                  <div className="bg-slate-800 rounded p-3 text-center">
                    <div className="text-xs text-slate-400 mb-1">Vector Points</div>
                    <div className="text-lg font-bold text-white">{currentVectors.length}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Waves Tab */}
        {activeTab === 'waves' && (
          <div className="space-y-4">
            <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
              <h3 className="text-white font-semibold mb-3">Wave Analysis — {selectedRegion}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-800 rounded-lg p-4">
                  <div className="text-xs text-slate-400 uppercase mb-2">Significant Wave Height</div>
                  <div className="text-3xl font-bold text-cyan-400">
                    {oceanData?.wave_height != null ? `${Number(oceanData.wave_height).toFixed(1)}` : '--'}
                  </div>
                  <div className="text-sm text-slate-400">meters</div>
                  <div className="mt-2 text-xs text-slate-500">
                    {oceanData?.wave_height != null ? `${(Number(oceanData.wave_height) * 3.281).toFixed(1)} feet` : ''}
                  </div>
                </div>
                <div className="bg-slate-800 rounded-lg p-4">
                  <div className="text-xs text-slate-400 uppercase mb-2">Peak Period</div>
                  <div className="text-3xl font-bold text-purple-400">
                    {oceanData?.wave_period != null ? `${Number(oceanData.wave_period).toFixed(1)}` : '--'}
                  </div>
                  <div className="text-sm text-slate-400">seconds</div>
                  <div className="mt-2 text-xs text-slate-500">
                    {Number(oceanData?.wave_period ?? 0) > 12 ? 'Long-period swell' : Number(oceanData?.wave_period ?? 0) > 8 ? 'Mixed swell' : 'Wind sea dominant'}
                  </div>
                </div>
                <div className="bg-slate-800 rounded-lg p-4">
                  <div className="text-xs text-slate-400 uppercase mb-2">Swell Energy</div>
                  <div className="text-3xl font-bold text-emerald-400">
                    {oceanData?.swell_height != null ? `${Number(oceanData.swell_height).toFixed(1)}` : '--'}
                  </div>
                  <div className="text-sm text-slate-400">meters</div>
                  <div className="mt-2 text-xs text-slate-500">
                    From {oceanData?.swell_direction_label || (oceanData?.swell_direction != null ? compassLabel(Number(oceanData.swell_direction)) : '--')}
                  </div>
                </div>
              </div>
            </div>

            {/* Douglas Sea Scale */}
            <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
              <h3 className="text-white font-semibold mb-3">Douglas Sea State Scale</h3>
              <div className="space-y-1">
                {[
                  { code: 0, desc: 'Calm (glassy)', range: '0 m', color: '#22c55e' },
                  { code: 1, desc: 'Smooth (rippled)', range: '0–0.1 m', color: '#22c55e' },
                  { code: 2, desc: 'Slight', range: '0.1–0.5 m', color: '#3b82f6' },
                  { code: 3, desc: 'Moderate', range: '0.5–1.25 m', color: '#3b82f6' },
                  { code: 4, desc: 'Rough', range: '1.25–2.5 m', color: '#f59e0b' },
                  { code: 5, desc: 'Very rough', range: '2.5–4 m', color: '#f59e0b' },
                  { code: 6, desc: 'High', range: '4–6 m', color: '#ef4444' },
                  { code: 7, desc: 'Very high', range: '6–9 m', color: '#ef4444' },
                  { code: 8, desc: 'Phenomenal', range: '9+ m', color: '#dc2626' }
                ].map((scale) => {
                  const wh = Number(oceanData?.wave_height ?? -1);
                  let isActive = false;
                  if (scale.code === 0 && wh >= 0 && wh <= 0) isActive = true;
                  else if (scale.code === 1 && wh > 0 && wh <= 0.1) isActive = true;
                  else if (scale.code === 2 && wh > 0.1 && wh <= 0.5) isActive = true;
                  else if (scale.code === 3 && wh > 0.5 && wh <= 1.25) isActive = true;
                  else if (scale.code === 4 && wh > 1.25 && wh <= 2.5) isActive = true;
                  else if (scale.code === 5 && wh > 2.5 && wh <= 4) isActive = true;
                  else if (scale.code === 6 && wh > 4 && wh <= 6) isActive = true;
                  else if (scale.code === 7 && wh > 6 && wh <= 9) isActive = true;
                  else if (scale.code === 8 && wh > 9) isActive = true;
                  return (
                    <div key={scale.code} className={`flex items-center gap-3 px-3 py-2 rounded ${isActive ? 'bg-slate-700 border border-cyan-500' : 'bg-slate-800/50'}`}>
                      <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold" style={{ backgroundColor: scale.color, color: '#fff' }}>
                        {scale.code}
                      </span>
                      <span className={`text-sm flex-1 ${isActive ? 'text-white font-semibold' : 'text-slate-400'}`}>{scale.desc}</span>
                      <span className="text-xs text-slate-500">{scale.range}</span>
                      {isActive && <span className="text-cyan-400 text-xs">◀ CURRENT</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Forecast Tab */}
        {activeTab === 'forecast' && (
          <div className="space-y-4">
            <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
              <h3 className="text-white font-semibold mb-3">7-Day Marine Forecast — {selectedRegion}</h3>
              {Array.isArray(forecast) && forecast.length > 0 ? (
                <div className="flex flex-wrap gap-3">
                  {(Array.isArray(forecast) ? forecast : []).map((day: any, i: number) => (
                    <div key={i} className="bg-slate-800 rounded-lg p-4 border border-slate-700 flex-1" style={{ minWidth: '140px', flexBasis: '140px' }}>
                      <div className="text-sm font-semibold text-white mb-2">
                        {day.date || `Day ${i + 1}`}
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Wave</span>
                          <span className="text-cyan-300 font-medium">{typeof day.wave_height_ft === 'number' ? `${day.wave_height_ft.toFixed(1)} ft` : typeof day.wave_height_ft === 'number' ? '--' : '--'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Period</span>
                          <span className="text-purple-300 font-medium">{typeof day.wave_period_s === 'number' ? `${day.wave_period_s.toFixed(1)} s` : '--'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Wind</span>
                          <span className="text-yellow-300 font-medium">{typeof day.wind_speed_mph === 'number' ? `${Math.round(day.wind_speed_mph)} mph` : '--'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Visibility</span>
                          <span className="text-green-300 font-medium">{typeof day.visibility_mi === 'number' ? `${day.visibility_mi.toFixed(1)} mi` : '--'}</span>
                        </div>
                        {typeof day.temp_f === 'number' && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Temp</span>
                            <span className="text-orange-300 font-medium">{day.temp_f.toFixed(0)}°F</span>
                          </div>
                        )}
                        {typeof day.swell_direction_deg === 'number' && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Swell Dir</span>
                            <span className="text-emerald-300 font-medium">{compassLabel(day.swell_direction_deg)}</span>
                          </div>
                        )}
                      </div>
                      {/* Mini wave bar */}
                      <div className="mt-2 w-full bg-slate-700 rounded-full h-1.5">
                        <div className="h-1.5 rounded-full bg-cyan-500" style={{ width: `${Math.min(100, (Number(day.wave_height_ft ?? 0) / 20) * 100)}%` }}></div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-slate-400 text-center py-8">
                  <p>No 7-day marine forecast data available.</p>
                  <p className="text-xs text-slate-500 mt-1">The forecast may be loading or the region has limited coverage.</p>
                </div>
              )}
            </div>

            {/* Marine Advisory */}
            <div className="bg-slate-900 rounded-lg p-4 border border-slate-800">
              <h3 className="text-white font-semibold mb-3">Marine Advisory</h3>
              <div className="space-y-2">
                {Number(oceanData?.wave_height ?? 0) > 2.5 && (
                  <div className="flex items-start gap-2 p-3 bg-red-900/20 border border-red-800 rounded-lg">
                    <span className="text-red-400">⚠️</span>
                    <div>
                      <div className="text-red-300 font-medium text-sm">Small Craft Advisory Likely</div>
                      <div className="text-slate-400 text-xs mt-1">Wave heights exceeding 2.5m. Small craft should exercise caution.</div>
                    </div>
                  </div>
                )}
                {Number(oceanData?.wave_height ?? 0) > 4 && (
                  <div className="flex items-start gap-2 p-3 bg-red-900/30 border border-red-700 rounded-lg">
                    <span className="text-red-400">🚨</span>
                    <div>
                      <div className="text-red-300 font-medium text-sm">High Surf Warning</div>
                      <div className="text-slate-400 text-xs mt-1">Dangerous wave conditions. All small watercraft should remain in port.</div>
                    </div>
                  </div>
                )}
                {Number(oceanData?.current_speed ?? 0) > 3 && (
                  <div className="flex items-start gap-2 p-3 bg-orange-900/20 border border-orange-800 rounded-lg">
                    <span className="text-orange-400">💨</span>
                    <div>
                      <div className="text-orange-300 font-medium text-sm">Strong Current Alert</div>
                      <div className="text-slate-400 text-xs mt-1">Current speeds exceeding 3 knots in the region. Plan navigation accordingly.</div>
                    </div>
                  </div>
                )}
                {Number(oceanData?.wave_height ?? 0) <= 2.5 && Number(oceanData?.current_speed ?? 0) <= 3 && (
                  <div className="flex items-start gap-2 p-3 bg-green-900/20 border border-green-800 rounded-lg">
                    <span className="text-green-400">✅</span>
                    <div>
                      <div className="text-green-300 font-medium text-sm">Conditions Favorable</div>
                      <div className="text-slate-400 text-xs mt-1">Wave heights and current speeds within normal range for the selected region.</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Status */}
      <div className="px-4 py-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>Oceanic Intelligence • Data: Open-Meteo Marine API, OWM, NOAA</span>
        <span>{oceanData?.timestamp ? `Updated: ${new Date(oceanData.timestamp).toLocaleTimeString()}` : 'Live'}</span>
      </div>
    </div>
  );
};
export default OceanicQwenIsNeverAChat_06;