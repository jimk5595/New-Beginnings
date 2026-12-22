import React, { useCallback, useEffect, useRef, useState } from 'react';
const WeatherQwenIsNeverAChat_08:  React.FC = () => {
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);
  const [current, setCurrent] = useState<any>(null);
  const [hourly, setHourly] = useState<any[]>([]);
  const [daily, setDaily] = useState<any[]>([]);
  const [radarFrames, setRadarFrames] = useState<{ past: any[]; nowcast: any[] }>({ past: [], nowcast: [] });
  const [airQuality, setAirQuality] = useState<any>(null);
  const [pollen, setPollen] = useState<any>(null);
  const [modelComparison, setModelComparison] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cityName, setCityName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'forecast' | 'radar' | 'models'>('forecast');
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const radarLayerRef = useRef<any>(null);
  const [radarFrameIdx, setRadarFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const API_BASE = '/api/weather_and_planetary_intelligence';

  useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
      },
      () => {
        setError('Location access denied — use search bar below.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  const fetchAllWeatherData = useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    try {
      const [curRes, hrRes, dyRes, radRes, aqRes, polRes, modRes] = await Promise.allSettled([
        fetch(`${API_BASE}/weather/current?lat=${targetLat}&lon=${targetLon}`),
        fetch(`${API_BASE}/weather/hourly?lat=${targetLat}&lon=${targetLon}`),
        fetch(`${API_BASE}/weather/daily?lat=${targetLat}&lon=${targetLon}`),
        fetch(`${API_BASE}/weather/radar?lat=${targetLat}&lon=${targetLon}`),
        fetch(`${API_BASE}/weather/air_quality?lat=${targetLat}&lon=${targetLon}`),
        fetch(`${API_BASE}/weather/pollen?lat=${targetLat}&lon=${targetLon}`),
        fetch(`${API_BASE}/ailab/models?lat=${targetLat}&lon=${targetLon}`),
      ]);

      if (curRes.status === 'fulfilled' && curRes.value.ok) {
        const d = await curRes.value.json();
        setCurrent(d);
        setCityName(d.city ? `${d.city}, ${d.state || d.country}` : '');
      } else {
        setError('Failed to load current conditions');
      }

      if (hrRes.status === 'fulfilled' && hrRes.value.ok) {
        const d = await hrRes.value.json();
        setHourly(Array.isArray(d.items) ? d.items : []);
      }

      if (dyRes.status === 'fulfilled' && dyRes.value.ok) {
        const d = await dyRes.value.json();
        setDaily(Array.isArray(d.days) ? d.days : Array.isArray(d.items) ? d.items : []);
      }

      if (radRes.status === 'fulfilled' && radRes.value.ok) {
        const d = await radRes.value.json();
        setRadarFrames({
          past: Array.isArray(d.past_frames) ? d.past_frames : [],
          nowcast: Array.isArray(d.nowcast_frames) ? d.nowcast_frames : [],
        });
      }

      if (aqRes.status === 'fulfilled' && aqRes.value.ok) {
        setAirQuality(await aqRes.value.json());
      }

      if (polRes.status === 'fulfilled' && polRes.value.ok) {
        setPollen(await polRes.value.json());
      }

      if (modRes.status === 'fulfilled' && modRes.value.ok) {
        const d = await modRes.value.json();
        setModelComparison(Array.isArray(d.comparison_points) ? d.comparison_points : []);
      }
    } catch (e: any) {
      setError(e.message || 'Data fetch failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (lat !== null && lon !== null) {
      fetchAllWeatherData(lat, lon);
    }
  }, [lat, lon, fetchAllWeatherData]);

  useEffect(() => {
    if (!mapRef.current || !lat || !lon || leafletMapRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: false }).setView([lat, lon], 8);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OSM',
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    leafletMapRef.current = map;
  }, [lat, lon]);

  useEffect(() => {
    if (!leafletMapRef.current || radarFrames.past.length === 0) return;
    const L = (window as any).L;
    if (!L) return;
    if (radarLayerRef.current) {
      leafletMapRef.current.removeLayer(radarLayerRef.current);
    }
    const allFrames = [...radarFrames.past, ...radarFrames.nowcast];
    const frame = allFrames[radarFrameIdx];
    if (frame && frame.path) {
      radarLayerRef.current = L.tileLayer(`https://radar.weather.gov${frame.path}`, {
        opacity: 0.6,
      }).addTo(leafletMapRef.current);
    }
  }, [radarFrameIdx, radarFrames]);

  useEffect(() => {
    if (!isPlaying) return;
    const allFrames = [...radarFrames.past, ...radarFrames.nowcast];
    const interval = setInterval(() => {
      setRadarFrameIdx((prev) => (prev + 1) % Math.max(allFrames.length, 1));
    }, 400);
    return () => clearInterval(interval);
  }, [isPlaying, radarFrames]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/weather/search?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const d = await res.json();
        if (d.lat && d.lon) {
          setLat(d.lat);
          setLon(d.lon);
          if (leafletMapRef.current) {
            leafletMapRef.current.setView([d.lat, d.lon], 8);
          }
        }
      }
    } catch {}
  };

  const triggerAIAnalysis = async () => {
    setAiLoading(true);
    try {
      const res = await fetch(`${API_BASE}/weather/ai_analysis?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const d = await res.json();
        setAiAnalysis(d.analysis || d.persona_analysis || 'No analysis available');
      }
    } catch {
      setAiAnalysis('AI analysis unavailable');
    } finally {
      setAiLoading(false);
    }
  };

  const getConditionIcon = (desc: string): JSX.Element => {
    const d = (desc || '').toLowerCase();
    if (d.includes('thunder') || d.includes('storm')) return <CloudLightning size={22} className="text-yellow-400" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-blue-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={22} className="text-blue-200" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-gray-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={22} className="text-yellow-300" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={22} className="text-gray-300" />;
    return <Cloud size={22} className="text-gray-400" />;
  };

  const allRadarFrames = [...radarFrames.past, ...radarFrames.nowcast];
  const currentRadarTime = allRadarFrames[radarFrameIdx]?.time
    ? new Date(allRadarFrames[radarFrameIdx].time * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    : '--:--';

  if (loading && !current) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-slate-950 text-white">
        <Loader2 size={40} className="animate-spin text-blue-400 mb-4" />
        <p className="text-lg font-medium">Detecting your location...</p>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-slate-950 text-white overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-700 px-4 py-3">
        <div className="flex items-center gap-3 max-w-7xl mx-auto">
          <Gauge size={28} className="text-blue-400" />
          <h1 className="text-xl font-bold tracking-tight">Weather Intelligence</h1>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Search city..."
              className="bg-slate-800 text-white px-3 py-1.5 rounded-lg text-sm border border-slate-600 focus:border-blue-500 outline-none w-48"
            />
            <button onClick={handleSearch} className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors">
              Search
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="max-w-7xl mx-auto px-4 mt-3">
          <div className="bg-red-900/40 border border-red-700 rounded-lg px-4 py-2 text-red-300 text-sm flex items-center gap-2">
            <AlertTriangle size={16} />
            {error}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
        {/* Hero / Current Conditions */}
        {current && (
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-6 border border-slate-700 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full -translate-y-1/2 translate-x-1/4" />
            <div className="relative z-10">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-slate-400 text-sm font-medium">{cityName || 'Your Location'}</p>
                  <div className="flex items-end gap-3 mt-1">
                    <span className="text-6xl font-light tracking-tighter">{Math.round(current.temp ?? 0)}°</span>
                    <div className="mb-2">
                      {getConditionIcon(current.description || '')}
                      <p className="text-slate-300 text-sm mt-1">{current.description || 'N/A'}</p>
                    </div>
                  </div>
                  <p className="text-slate-400 text-xs mt-2">
                    Feels like {Math.round(current.feels_like ?? 0)}° · H:{Math.round(current.high ?? 0)}° L:{Math.round(current.low ?? 0)}°
                  </p>
                </div>
                <button
                  onClick={triggerAIAnalysis}
                  disabled={aiLoading}
                  className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors"
                >
                  {aiLoading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                  AI Analysis
                </button>
              </div>

              {/* Quick Stats Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mt-5">
                {[
                  { label: 'Wind', value: `${Math.round(current.wind_speed_mph ?? 0)} mph`, icon: <Wind size={16} /> },
                  { label: 'Humidity', value: `${current.humidity ?? '--'}%`, icon: <Droplets size={16} /> },
                  { label: 'Pressure', value: `${current.pressure ?? '--'} hPa`, icon: <Gauge size={16} /> },
                  { label: 'Visibility', value: `${typeof current.visibility === 'number' ? (current.visibility * 0.000621371).toFixed(1) : '--'} mi`, icon: <Eye size={16} /> },
                  { label: 'UV Index', value: `${current.uvi ?? '--'}`, icon: <SunDim size={16} /> },
                  { label: 'Dew Point', value: `${Math.round(current.dew_point ?? 0)}°`, icon: <Thermometer size={16} /> },
                ].map((stat, i) => (
                  <div key={i} className="bg-slate-700/40 rounded-xl px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
                      {stat.icon}
                      {stat.label}
                    </div>
                    <p className="text-white font-semibold text-sm">{stat.value}</p>
                  </div>
                ))}
              </div>

              {/* Air Quality & Pollen */}
              {(airQuality || pollen) && (
                <div className="flex flex-wrap gap-3 mt-4">
                  {airQuality && (
                    <div className="bg-emerald-900/30 border border-emerald-700/50 rounded-lg px-3 py-2 text-xs">
                      <span className="text-emerald-400 font-medium">AQI:</span>{' '}
                      <span className="text-white">{airQuality.aqi ?? airQuality.index ?? '--'}</span>
                      {airQuality.category && <span className="text-emerald-300 ml-1">({airQuality.category})</span>}
                    </div>
                  )}
                  {pollen && (
                    <div className="bg-amber-900/30 border border-amber-700/50 rounded-lg px-3 py-2 text-xs">
                      <span className="text-amber-400 font-medium">Pollen:</span>{' '}
                      <span className="text-white">
                        Tree: {pollen.tree ?? '--'} · Grass: {pollen.grass ?? '--'} · Weed: {pollen.weed ?? '--'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AI Analysis Result */}
        {aiAnalysis && (
          <div className="bg-purple-900/20 border border-purple-700/50 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-purple-300 font-semibold text-sm">
                <Sparkles size={16} />
                AI Meteorological Analysis
              </div>
              <button onClick={() => setAiAnalysis(null)} className="text-slate-400 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{aiAnalysis}</p>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex gap-1 bg-slate-800 rounded-xl p-1 w-fit">
          {(['forecast', 'radar', 'models'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${
                activeTab === tab ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* FORECAST TAB */}
        {activeTab === 'forecast' && (
          <div className="space-y-4">
            {/* Hourly Strip */}
            <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700">
              <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <Timer size={16} className="text-blue-400" />
                48-Hour Forecast
              </h3>
              <div className="flex gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin' }}>
                {(Array.isArray(hourly) ? hourly : []).slice(0, 48).map((h, i) => (
                  <div key={i} className="flex-shrink-0 bg-slate-700/50 rounded-xl px-3 py-3 text-center min-w-[80px]">
                    <p className="text-xs text-slate-400">{h.time || '--'}</p>
                    <div className="my-2 flex justify-center">{getConditionIcon(h.description || '')}</div>
                    <p className="text-white font-semibold text-sm">{Math.round(h.temp ?? 0)}°</p>
                    <p className="text-slate-500 text-xs mt-0.5">
                      {typeof h.precip_chance_pct === 'number' ? `${Math.round(h.precip_chance_pct)}%` : ''}
                    </p>
                    <p className="text-slate-500 text-xs">{Math.round(h.wind_speed ?? 0)} mph</p>
                  </div>
                ))}
                {hourly.length === 0 && <p className="text-slate-500 text-sm py-4">No hourly data available</p>}
              </div>
            </div>

            {/* 14-Day Forecast */}
            <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700">
              <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <Calendar size={16} className="text-blue-400" />
                14-Day Forecast
              </h3>
              <div className="space-y-1">
                {(Array.isArray(daily) ? daily : []).slice(0, 14).map((day, i) => (
                  <div key={i}>
                    <button
                      onClick={() => setExpandedDay(expandedDay === i ? null : i)}
                      className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-slate-700/50 transition-colors text-left"
                    >
                      <span className="text-sm text-slate-300 w-28 flex-shrink-0">{day.date || `Day ${i + 1}`}</span>
                      <div className="flex-shrink-0">{getConditionIcon(day.description || day.day_description || '')}</div>
                      <span className="text-sm text-slate-400 flex-1 truncate">
                        {day.description || day.day_description || 'N/A'}
                      </span>
                      <span className="text-xs text-slate-500 w-16 text-right">
                        {typeof day.precip_chance_pct === 'number' ? `${Math.round(day.precip_chance_pct)}%` : ''}
                      </span>
                      <span className="text-white font-semibold text-sm w-20 text-right">
                        {Math.round(day.high ?? day.day_temp ?? 0)}° / {Math.round(day.low ?? day.night_temp ?? 0)}°
                      </span>
                      {expandedDay === i ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
                    </button>
                    {expandedDay === i && (
                      <div className="grid grid-cols-2 gap-3 px-4 py-3 bg-slate-700/30 rounded-lg mx-3 mb-2">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-yellow-400 text-xs font-semibold">
                            <Sun size={14} /> Daytime
                          </div>
                          <p className="text-white text-sm font-medium">{Math.round(day.day_temp ?? day.high ?? 0)}°F</p>
                          <p className="text-slate-400 text-xs">{day.day_description || day.description || 'N/A'}</p>
                          <p className="text-slate-500 text-xs">UV: {day.uvi ?? '--'} · Wind: {Math.round(day.day_wind_speed ?? day.wind_speed ?? 0)} mph</p>
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-indigo-400 text-xs font-semibold">
                            <Moon size={14} /> Overnight
                          </div>
                          <p className="text-white text-sm font-medium">{Math.round(day.night_temp ?? day.low ?? 0)}°F</p>
                          <p className="text-slate-400 text-xs">{day.night_description || 'N/A'}</p>
                          <p className="text-slate-500 text-xs">Humidity: {day.humidity ?? '--'}%</p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {daily.length === 0 && <p className="text-slate-500 text-sm py-4">No daily forecast data</p>}
              </div>
            </div>
          </div>
        )}

        {/* RADAR TAB */}
        {activeTab === 'radar' && (
          <div className="space-y-3">
            <div className="bg-slate-800/60 rounded-xl border border-slate-700 overflow-hidden">
              <div ref={mapRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
            </div>
            {/* Radar Controls */}
            <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="bg-blue-600 hover:bg-blue-500 p-2 rounded-lg transition-colors"
                >
                  {isPlaying ? <PauseCircle size={20} /> : <PlayCircle size={20} />}
                </button>
                <div className="flex-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(allRadarFrames.length - 1, 0)}
                    value={radarFrameIdx}
                    onChange={(e) => setRadarFrameIdx(parseInt(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                  <div className="flex justify-between text-xs text-slate-500 mt-1">
                    <span>PAST</span>
                    <span className="text-white font-medium">{currentRadarTime}</span>
                    <span>{allRadarFrames.some((f: any, idx: number) => idx >= radarFrames.past.length) ? 'FORECAST' : 'NO FORECAST DATA'}</span>
                  </div>
                </div>
                <div className="text-xs text-slate-400">
                  Past: {radarFrames.past.length} frames | Forecast: {radarFrames.nowcast.length} frames
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODELS TAB */}
        {activeTab === 'models' && (
          <div className="space-y-3">
            <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700">
              <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                <GitCompareArrows size={16} className="text-blue-400" />
                Ensemble Model Comparison — Next 24 Hours
              </h3>
              {modelComparison.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-700">
                        <th className="text-left py-2 px-2">Hour</th>
                        <th className="text-right py-2 px-2 text-orange-400">GFS</th>
                        <th className="text-right py-2 px-2 text-blue-400">ECMWF</th>
                        <th className="text-right py-2 px-2 text-green-400">ICON</th>
                        <th className="text-right py-2 px-2 text-purple-400">HRRR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(modelComparison) ? modelComparison : []).slice(0, 24).map((row, i) => (
                        <tr key={i} className="border-b border-slate-800 hover:bg-slate-700/30">
                          <td className="py-2 px-2 text-slate-300">{row.hour_label || row.hour || `+${i}h`}</td>
                          <td className="py-2 px-2 text-right text-orange-300">
                            {typeof row.gfs_temp === 'number' ? `${row.gfs_temp.toFixed(1)}°` : '--'}
                          </td>
                          <td className="py-2 px-2 text-right text-blue-300">
                            {typeof row.ecmwf_temp === 'number' ? `${row.ecmwf_temp.toFixed(1)}°` : '--'}
                          </td>
                          <td className="py-2 px-2 text-right text-green-300">
                            {typeof row.icon_temp === 'number' ? `${row.icon_temp.toFixed(1)}°` : '--'}
                          </td>
                          <td className="py-2 px-2 text-right text-purple-300">
                            {typeof row.hrrr_temp === 'number' ? `${row.hrrr_temp.toFixed(1)}°` : '--'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-slate-500 text-sm py-4">No model comparison data available</p>
              )}
            </div>

            {/* Spread Summary */}
            {modelComparison.length > 0 && (
              <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700">
                <h4 className="text-sm font-semibold text-slate-300 mb-2">Model Divergence Summary</h4>
                {(() => {
                  const temps = modelComparison.filter((r: any) => typeof r.gfs_temp === 'number');
                  if (temps.length === 0) return <p className="text-slate-500 text-xs">Insufficient data</p>;
                  const spreads = temps.map((r: any) => {
                    const vals = [r.gfs_temp, r.ecmwf_temp, r.icon_temp].filter((v: any) => typeof v === 'number');
                    return vals.length > 1 ? Math.max(...vals) - Math.min(...vals) : 0;
                  });
                  const avgSpread = spreads.reduce((a: number, b: number) => a + b, 0) / spreads.length;
                  const confidence = avgSpread < 3 ? 'High' : avgSpread < 7 ? 'Moderate' : 'Low';
                  const confColor = avgSpread < 3 ? 'text-green-400' : avgSpread < 7 ? 'text-yellow-400' : 'text-red-400';
                  return (
                    <div className="flex items-center gap-4">
                      <div>
                        <span className="text-slate-400 text-xs">Avg Spread:</span>
                        <span className="text-white font-semibold ml-1">{avgSpread.toFixed(1)}°F</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-xs">Confidence:</span>
                        <span className={`font-semibold ml-1 ${confColor}`}>{confidence}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-xs">Models:</span>
                        <span className="text-white font-semibold ml-1">{temps.length} hours compared</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
export default WeatherQwenIsNeverAChat_08;