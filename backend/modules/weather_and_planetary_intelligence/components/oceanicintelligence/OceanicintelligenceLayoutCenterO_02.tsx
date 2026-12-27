import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MapIcon } from 'lucide-react';



const OceanicintelligenceLayoutCenterO_02:  React.FC = () => {
  const OCEAN_REGIONS = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 }
  ];

  const [region, setRegion] = useState(OCEAN_REGIONS[0]);
  const [oceanData, setOceanData] = useState<any>(null);
  const [forecast, setForecast] = useState<any[]>([]);
  const [vectors, setVectors] = useState<any[]>([]);
  const [chartData, setChartData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSST, setShowSST] = useState(true);
  const [showCurrents, setShowCurrents] = useState(true);

  const mapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const vectorLayerRef = useRef<any>(null);
  const sstLayerRef = useRef<any>(null);
  const coordsRef = useRef({ lat: 40.0, lon: -40.0 });

  const fetchOceanData = useCallback(async (lat: number, lon: number) => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      const data = res.ok ? await res.json() : {};
      setOceanData(data);
      
      if (Array.isArray(data.daily_forecast)) {
        setForecast(data.daily_forecast);
      }
      
      if (Array.isArray(data.current_vectors)) {
        setVectors(data.current_vectors);
      }
      
      // Build chart data from forecast
      if (Array.isArray(data.daily_forecast) && data.daily_forecast.length > 0) {
        const cd = data.daily_forecast?.map((d: any, idx: number) => ({
          day: `Day ${idx + 1}`,
          wave_height: d.wave_height_ft || 0,
          wind_speed: d.wind_speed_mph || 0
        }));
        setChartData(cd);
      }
      
      if (!res.ok) {
        setError('Live marine data temporarily unavailable from Open-Meteo Marine / OWM.');
      }
    } catch (err) {
      setError('Failed to fetch ocean data. Please retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat, lon } = coordsRef.current;
    const m = L?.map(node, { minZoom: 2, maxZoom: 8, worldCopyJump: true }).setView([lat, lon], 3);
    m.setMaxBounds([[-85, -180], [85, 180]]);
    
    // Base layer
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      zIndex: 100,
      opacity: 1.0,
      attribution: '©CartoDB'
    }).addTo(m);
    
    // Labels-only overlay (always on top)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png', {
      zIndex: 500,
      opacity: 1.0,
      attribution: '©CartoDB'
    }).addTo(m);
    
    markerLayerRef.current = L.layerGroup().addTo(m);
    vectorLayerRef.current = L.layerGroup().addTo(m);
    mapRef.current = m;
    setTimeout(() => m.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(false);
      setError('Marine telemetry timed out — retry or select another region.');
    }, 10000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!region) return;
    coordsRef.current = { lat: region.lat, lon: region.lon };
    fetchOceanData(region.lat, region.lon);
  }, [region, fetchOceanData]);

  useEffect(() => {
    if (mapRef.current && region) {
      mapRef.current.setView([region.lat, region.lon], 3);
      mapRef.current.invalidateSize();
    }
  }, [region]);

  useEffect(() => {
    if (!mapRef.current || !oceanData?.owm_api_key) return;
    const owmKey = oceanData.owm_api_key;
    if (sstLayerRef.current) {
      mapRef.current.removeLayer(sstLayerRef.current);
    }
    sstLayerRef.current = L.tileLayer(
      `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${owmKey}`,
      { opacity: 0.65, zIndex: 200 }
    );
    if (showSST) {
      sstLayerRef.current.addTo(mapRef.current);
    }
  }, [oceanData, showSST]);

  useEffect(() => {
    if (!mapRef.current || !sstLayerRef.current) return;
    if (showSST) {
      sstLayerRef.current.addTo(mapRef.current);
    } else {
      mapRef.current.removeLayer(sstLayerRef.current);
    }
  }, [showSST]);

  useEffect(() => {
    if (!mapRef.current || !vectorLayerRef.current) return;
    vectorLayerRef.current.clearLayers();
    
    (Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : []).forEach((v: any) => {
      const rad = ((v.direction_deg || 0) - 90) * Math.PI / 180;
      const len = 0.8 + (v.speed_kt || 0) * 1.2;
      const endLat = v.lat + Math.sin(-rad) * len * 0.6;
      const endLon = v.lon + Math.cos(rad) * len;
      
      const line = L.polyline([[v.lat, v.lon], [endLat, endLon]], {
        color: '#22d3ee',
        weight: 2 + (v.speed_kt || 0) * 0.5,
        opacity: 0.8
      }).bindPopup(`${typeof v.speed_kt === 'number' ? v.speed_kt.toFixed(2) : '--'} kt @ ${Math.round(v.direction_deg || 0)}°`);
      
      if (showCurrents) {
        line.addTo(vectorLayerRef.current);
      }
    });
  }, [oceanData, showCurrents]);

  const handleRegionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = OCEAN_REGIONS?.find(r => r.name === e.target.value);
    if (selected) {
      coordsRef.current = { lat: selected.lat, lon: selected.lon };
      setRegion(selected);
    }
  };

  const handleRetry = () => {
    if (region) {
      fetchOceanData(region.lat, region.lon);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-slate-950 text-white p-6">
      <div className="w-full max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Waves className="w-8 h-8 text-cyan-400" />
              Oceanic Intelligence
            </h1>
            <p className="text-slate-400 mt-1">Real-time marine monitoring and forecasting</p>
          </div>
          
          <div className="flex items-center gap-3">
            <select
              value={region.name}
              onChange={handleRegionChange}
              className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              {(Array.isArray(OCEAN_REGIONS) ? OCEAN_REGIONS : []).map(r => (
                <option key={r.name} value={r.name}>{r.name}</option>
              ))}
            </select>
            
            <button
              onClick={handleRetry}
              disabled={loading}
              className="bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-700 px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 flex items-center justify-between">
            <span className="text-red-300">{error}</span>
            <button
              onClick={handleRetry}
              className="bg-red-700 hover:bg-red-600 px-4 py-2 rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-8 text-center">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-cyan-400 mb-3" />
            <p className="text-slate-400">Loading Oceanic Intelligence...</p>
          </div>
        )}

        {/* Main Content */}
        {!loading && oceanData && (
          <>
            {/* Stat Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-cyan-400 mb-2">
                  <Waves className="w-4 h-4" />
                  <span className="text-xs font-medium">Wave Height</span>
                </div>
                <p className="text-2xl font-bold">
                  {typeof oceanData?.wave_height === 'number' ? oceanData.wave_height.toFixed(1) : '--'}
                  <span className="text-sm text-slate-400 ml-1">ft</span>
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-blue-400 mb-2">
                  <Activity className="w-4 h-4" />
                  <span className="text-xs font-medium">Wave Period</span>
                </div>
                <p className="text-2xl font-bold">
                  {typeof oceanData?.wave_period === 'number' ? oceanData.wave_period.toFixed(1) : '--'}
                  <span className="text-sm text-slate-400 ml-1">s</span>
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-purple-400 mb-2">
                  <Waves className="w-4 h-4" />
                  <span className="text-xs font-medium">Swell Height</span>
                </div>
                <p className="text-2xl font-bold">
                  {typeof oceanData?.swell_height === 'number' ? oceanData.swell_height.toFixed(1) : '--'}
                  <span className="text-sm text-slate-400 ml-1">ft</span>
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-indigo-400 mb-2">
                  <Compass className="w-4 h-4" />
                  <span className="text-xs font-medium">Swell Dir</span>
                </div>
                <p className="text-2xl font-bold">
                  {oceanData?.swell_direction_label || '--'}
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-orange-400 mb-2">
                  <Thermometer className="w-4 h-4" />
                  <span className="text-xs font-medium">Sea Temp</span>
                </div>
                <p className="text-2xl font-bold">
                  {typeof oceanData?.sea_surface_temp === 'number' ? oceanData.sea_surface_temp.toFixed(1) : '--'}
                  <span className="text-sm text-slate-400 ml-1">°F</span>
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-teal-400 mb-2">
                  <Wind className="w-4 h-4" />
                  <span className="text-xs font-medium">Current</span>
                </div>
                <p className="text-2xl font-bold">
                  {typeof oceanData?.current_speed === 'number' ? oceanData.current_speed.toFixed(1) : '--'}
                  <span className="text-sm text-slate-400 ml-1">kt</span>
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-2 text-emerald-400 mb-2">
                  <Navigation className="w-4 h-4" />
                  <span className="text-xs font-medium">Direction</span>
                </div>
                <p className="text-2xl font-bold">
                  {typeof oceanData?.current_direction === 'number' ? `${Math.round(oceanData.current_direction)}°` : '--'}
                </p>
              </div>
            </div>

            {/* Map Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <MapIcon className="w-5 h-5 text-cyan-400" />
                  Ocean Map — {region.name}
                </h2>
                
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowSST(p => !p)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      showSST ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    SST {showSST ? 'Active' : 'Off'}
                  </button>
                  
                  <button
                    onClick={() => setShowCurrents(p => !p)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      showCurrents ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    Currents {showCurrents ? 'Active' : 'Off'}
                  </button>
                </div>
              </div>
              
              <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
              
              {/* SST Legend */}
              {showSST && (
                <div className="absolute bottom-4 right-4 bg-slate-900/90 border border-slate-700 rounded-lg p-3 pointer-events-none z-[1000]">
                  <p className="text-xs text-slate-400 mb-2">Sea Surface Temperature</p>
                  <div className="flex items-center gap-2">
                    <div className="w-32 h-3 rounded" style={{ background: 'linear-gradient(to right, #3b82f6, #22d3ee, #fbbf24, #ef4444)' }} />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 mt-1">
                    <span>32°F</span>
                    <span>59°F</span>
                    <span>86°F</span>
                  </div>
                </div>
              )}
            </div>

            {/* Wave/SST Chart */}
            {chartData.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <h3 className="text-lg font-semibold mb-4">Marine Conditions Trend</h3>
                <div style={{ width: '100%', height: 320 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="day" stroke="#94a3b8" />
                      <YAxis stroke="#94a3b8" />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }}
                        labelStyle={{ color: '#f1f5f9' }}
                      />
                      <Legend />
                      <Line type="monotone" dataKey="wave_height" stroke="#22d3ee" strokeWidth={2} name="Wave Height (ft)" />
                      <Line type="monotone" dataKey="wind_speed" stroke="#f59e0b" strokeWidth={2} name="Wind Speed (mph)" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 7-Day Marine Forecast */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Eye className="w-5 h-5 text-cyan-400" />
                7-Day Marine Forecast
              </h3>
              
              {Array.isArray(forecast) && forecast.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {(Array.isArray(forecast) ? forecast : []).map((day: any, idx: number) => (
                    <div
                      key={idx}
                      style={{ flex: '1 1 120px', minWidth: '120px' }}
                      className="bg-slate-800 border border-slate-700 rounded-lg p-3"
                    >
                      <p className="text-sm font-medium text-cyan-400 mb-2">
                        Day {idx + 1}
                      </p>
                      <div className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Wave:</span>
                          <span>{typeof day.wave_height_ft === 'number' ? day.wave_height_ft.toFixed(1) : '--'} ft</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Period:</span>
                          <span>{typeof day.wave_period_s === 'number' ? day.wave_period_s.toFixed(0) : '--'} s</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Wind:</span>
                          <span>{typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph.toFixed(0) : '--'} mph</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Vis:</span>
                          <span>{typeof day.visibility_mi === 'number' ? day.visibility_mi.toFixed(0) : '--'} mi</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Temp:</span>
                          <span>{typeof day.temp_f === 'number' ? day.temp_f.toFixed(0) : '--'}°F</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 text-center py-4">No forecast data available</p>
              )}
            </div>

            {/* Persona Briefing */}
            {oceanData?.briefing && (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                  <Droplets className="w-5 h-5 text-cyan-400" />
                  Marin Kai Briefing
                </h3>
                <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {oceanData.briefing}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
export default OceanicintelligenceLayoutCenterO_02;