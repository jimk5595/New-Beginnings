import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloudRain } from 'lucide-react';



const WeatherQwenBUsedForQuick_09:  React.FC = () => {
  const [currentData, setCurrentData] = useState<any>(null);
  const [hourlyData, setHourlyData] = useState<any[]>([]);
  const [dailyData, setDailyData] = useState<any[]>([]);
  const [radarData, setRadarData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [coords, setCoords] = useState<{lat: number; lon: number} | null>(null);
  const coordsRef = useRef<{lat: number; lon: number}>({lat: 0, lon: 0});
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const allFramesRef = useRef<any[]>([]);
  const [currentFrameIdx, setCurrentFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [city, setCity] = useState<string>('');
  const [state_, setState_] = useState<string>('');
  const [country, setCountry] = useState<string>('');

  function getConditionIcon(description: string): React.ReactNode {
    const d = (description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={20} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={20} className="text-blue-300" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={20} className="text-blue-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={20} className="text-gray-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={20} className="text-yellow-400" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={20} className="text-gray-500" />;
    return <Cloud size={20} className="text-gray-400" />;
  }

  function windDirLabel(deg: number): string {
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  }

  const fetchAll = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setLocationError(null);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setLocationError('⏱ Request timed out — please retry.');
    }, 10000);
    try {
      const base = '/api/weather_and_planetary_intelligence';
      const [curRes, hrRes, dyRes, rdRes] = await Promise.all([
        fetch(`${base}/weather/current?lat=${lat}&lon=${lon}`),
        fetch(`${base}/weather/hourly?lat=${lat}&lon=${lon}`),
        fetch(`${base}/weather/daily?lat=${lat}&lon=${lon}`),
        fetch(`${base}/weather/radar?lat=${lat}&lon=${lon}`)
      ]);
      clearTimeout(timeoutId);
      if (curRes.ok) {
        const cd = await curRes.json();
        setCurrentData(cd);
        setCity(cd.city || '');
        setState_(cd.state || '');
        setCountry(cd.country || '');
      } else {
        setLocationError('Weather data unavailable — service temporarily down.');
      }
      if (hrRes.ok) {
        const hd = await hrRes.json();
        setHourlyData(Array.isArray(hd.items) ? hd.items : []);
      }
      if (dyRes.ok) {
        const dd = await dyRes.json();
        setDailyData(Array.isArray(dd.days) ? dd.days : []);
      }
      if (rdRes.ok) {
        const rdd = await rdRes.json();
        setRadarData(rdd);
        const past = Array.isArray(rdd.past_frames) ? rdd.past_frames : [];
        const now = Array.isArray(rdd.nowcast_frames) ? rdd.nowcast_frames : [];
        allFramesRef.current = [...past, ...now];
        setCurrentFrameIdx(past.length > 0 ? past.length - 1 : 0);
      }
    } catch (e: any) {
      clearTimeout(timeoutId);
      setLocationError(`Network error: ${e?.message || 'unknown'}. Please retry.`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('📍 Geolocation not supported — use the search bar.');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        coordsRef.current = {lat, lon};
        setCoords({lat, lon});
        setLat(lon);
        setLon(lat);
      },
      () => {
        setLocationError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    if (coords) {
      fetchAll(coords.lat, coords.lon);
    }
  }, [coords, fetchAll]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (coords) fetchAll(coords.lat, coords.lon);
    }, 300000);
    return () => clearInterval(interval);
  }, [coords, fetchAll]);

  useEffect(() => {
    if (!playing || allFramesRef.current.length === 0) return;
    const iv = setInterval(() => {
      setCurrentFrameIdx(prev => (prev + 1) % allFramesRef.current.length);
    }, 400);
    return () => clearInterval(iv);
  }, [playing]);

  useEffect(() => {
    const radarPoll = setInterval(() => {
      if (coords) {
        fetch(`/api/weather_and_planetary_intelligence/weather/radar?lat=${coords.lat}&lon=${coords.lon}`)
          .then(r => r.ok ? r.json() : null)
          .then(rd => {
            if (rd) {
              allFramesRef.current = [...past, ...now];
              setRadarData(rd);
            }
          }).catch(() => {});
      }
    }, 60000);
    return () => clearInterval(radarPoll);
  }, [coords]);

  const handleSearchKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !searchQuery.trim()) return;
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/geocode?q=${encodeURIComponent(searchQuery.trim())}`);
      if (res.ok) {
        const gd = await res.json();
        if (gd.lat && gd.lon) {
          coordsRef.current = {lat: gd.lat, lon: gd.lon};
          setCoords({lat: gd.lat, lon: gd.lon});
          setCity(gd.name || searchQuery);
          setState_(gd.state || '');
          setCountry(gd.country || '');
          fetchAll(gd.lat, gd.lon);
        }
      }
    } catch {}
  };

  const runAiAnalysis = async () => {
    setAiLoading(true);
    try {
        const res = await fetch('/api/ai/quick-analysis', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({lat: coordsRef.current.lat, lon: coordsRef.current.lon})
      });
      if (res.ok) {
        const ad = await res.json();
        setAiAnalysis(ad.analysis || 'No analysis available.');
      }
    } catch {}
    setAiLoading(false);
  };

  const currentFrame = allFramesRef.current[currentFrameIdx];
  const frameTimestamp = currentFrame ? new Date(currentFrame.time * 1000).toLocaleTimeString('en-US', {hour:'2-digit', minute:'2-digit'}) : '--:--';
  const pastCount = radarData?.past_frames?.length ?? 0;
  const forecastCount = radarData?.nowcast_frames?.length ?? 0;

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 text-white overflow-y-auto" style={{overflowY: 'auto'}}>
      {/* Search Bar */}
      <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-sm border-b border-slate-700 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              className="w-full pl-10 pr-4 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <button onClick={() => coords && fetchAll(coords.lat, coords.lon)} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium transition-colors">
            Refresh
          </button>
        </div>
      </div>

      {locationError && (
        <div className="max-w-4xl mx-auto mt-4 px-4">
          <div className="bg-amber-900/40 border border-amber-600 rounded-lg p-3 flex items-center justify-between">
            <span className="text-amber-300 text-sm">{locationError}</span>
            <button onClick={() => { setLoading(true); coords && fetchAll(coords.lat, coords.lon); }} className="text-amber-200 hover:text-white text-sm font-medium underline">Retry</button>
          </div>
        </div>
      )}

      {loading && !currentData && (
        <div className="flex items-center justify-center py-20">
          <div className="text-center">
            <Loader2 size={32} className="animate-spin text-blue-400 mx-auto mb-3" />
            <p className="text-slate-400">Detecting your location...</p>
          </div>
        </div>
      )}

      {currentData && (
        <div className="max-w-4xl mx-auto px-4 pb-8">
          {/* Hero Section */}
          <div className="mt-6 bg-gradient-to-br from-blue-900/60 to-indigo-900/40 rounded-2xl p-6 border border-blue-700/30" style={{padding: '1.5rem'}}>
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-2xl font-bold text-white">
                  {city && state_ ? `${city}, ${state_}` : city && country ? `${city}, ${country}` : city || `Region ${coordsRef.current.lat.toFixed(2)}, ${coordsRef.current.lon.toFixed(2)}`}
                </h1>
                <p className="text-slate-300 text-sm mt-1">{new Date().toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric'})}</p>
                <div className="mt-4 flex items-end gap-3">
                  <span className="text-5xl font-light leading-none" style={{fontSize: '5rem'}}>{typeof currentData.temp === 'number' ? Math.round(currentData.temp) : '--'}°F</span>
                  <div className="mb-2">
                    <p className="text-slate-300 text-sm">Feels like {typeof currentData.feels_like === 'number' ? Math.round(currentData.feels_like) : '--'}°F</p>
                    <p className="text-slate-400 text-xs mt-1">{currentData.description || ''}</p>
                  </div>
                </div>
              </div>
              <div className="text-right">
                {getConditionIcon(currentData.description || '')}
                <div className="mt-2 space-y-1 text-sm text-slate-300">
                  <div className="flex items-center gap-2 justify-end">
                    <Wind size={14} className="text-blue-400" />
                    <span>{typeof currentData.wind_speed_mph === 'number' ? Math.round(currentData.wind_speed_mph) : '--'} mph {windDirLabel(currentData.wind_deg || 0)}</span>
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <Droplets size={14} className="text-cyan-400" />
                    <span>{typeof currentData.humidity === 'number' ? currentData.humidity : '--'}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Conditions Grid */}
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              {label:'Pressure', value: typeof currentData.pressure === 'number' ? `${currentData.pressure} inHg` : '--', sub: currentData.pressure_trend || '', icon: <Gauge size={16} className="text-purple-400"/>},
              {label:'UV Index', value: typeof currentData.uvi === 'number' ? String(currentData.uvi) : '--', sub: typeof currentData.uvi === 'number' ? (currentData.uvi >= 8 ? 'Very High' : currentData.uvi >= 6 ? 'High' : currentData.uvi >= 3 ? 'Moderate' : 'Low') : '', icon: <Sun size={16} className="text-yellow-400"/>},
              {label:'Visibility', value: typeof currentData.visibility === 'number' ? `${Math.round(currentData.visibility)} mi` : '--', sub:'', icon: <Eye size={16} className="text-teal-400"/>},
              {label:'Air Quality', value: typeof currentData.aqi === 'number' ? String(currentData.aqi) : '--', sub: typeof currentData.aqi === 'number' ? (currentData.aqi <= 50 ? 'Good' : currentData.aqi <= 100 ? 'Moderate' : 'Unhealthy') : '', icon: <Activity size={16} className="text-orange-400"/>},
            ].map((item, i) => (
              <div key={i} className="bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
                <div className="flex items-center gap-2 mb-2">{item.icon}<span className="text-xs text-slate-400 uppercase tracking-wide">{item.label}</span></div>
                <p className="text-lg font-semibold text-white">{item.value}</p>
                {item.sub && <p className="text-xs text-slate-400 mt-1">{item.sub}</p>}
              </div>
            ))}
          </div>

          {/* Pollen Row */}
          {(currentData.pollen_tree || currentData.pollen_grass || currentData.pollen_ragweed) && (
            <div className="mt-3 bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
              <div className="flex items-center gap-2 mb-2"><Flower2 size={16} className="text-green-400"/><span className="text-xs text-slate-400 uppercase tracking-wide">Pollen Levels</span></div>
              <div className="flex gap-6 text-sm">
                <span className="text-slate-300">Tree: <span className="text-white font-medium">{currentData.pollen_tree || 'N/A'}</span></span>
                <span className="text-slate-300">Grass: <span className="text-white font-medium">{currentData.pollen_grass || 'N/A'}</span></span>
                <span className="text-slate-300">Ragweed: <span className="text-white font-medium">{currentData.pollen_ragweed || 'N/A'}</span></span>
              </div>
            </div>
          )}

          {/* Hourly Forecast Strip */}
          <div className="mt-6">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2"><Clock size={18} className="text-blue-400"/>Hourly Forecast</h2>
            <div className="flex gap-2 overflow-x-auto pb-3 scrollbar-thin">
              {(Array.isArray(hourlyData) ? hourlyData : []).slice(0, 24).map((hour: any, i: number) => (
                <div key={i} className="flex-shrink-0 bg-slate-800/60 rounded-xl p-3 border border-slate-700/50 text-center min-w-[80px]">
                  <p className="text-xs text-slate-400">{hour.time || '--'}</p>
                  <div className="my-2 flex justify-center">{getConditionIcon(hour.description || '')}</div>
                  <p className="text-sm font-semibold">{typeof hour.temp === 'number' ? Math.round(hour.temp) : '--'}°</p>
                  <p className="text-xs text-blue-400 mt-1">{typeof hour.precip_chance === 'number' ? Math.round(hour.precip_chance) : 0}%</p>
                </div>
              ))}
              {hourlyData.length === 0 && <p className="text-slate-500 text-sm py-4">Hourly data loading...</p>}
            </div>
          </div>

          {/* Temperature Chart */}
          {hourlyData.length > 0 && (
            <div className="mt-4 bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Temperature Trend (Next 24h)</h3>
              <div style={{width:'100%', height:200}}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={Array.isArray(hourlyData) ? hourlyData.slice(0, 24) : []}>
                    <defs>
                      <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="time" tick={{fill:'#94a3b8', fontSize:10}} interval={3} />
                    <YAxis tick={{fill:'#94a3b8', fontSize:10}} unit="°F" />
                    <Tooltip contentStyle={{backgroundColor:'#1e293b', border:'1px solid #475569', borderRadius:'8px', color:'#fff'}} />
                    <Area type="monotone" dataKey="temp" stroke="#3b82f6" fill="url(#tempGrad)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Radar Section */}
          <div className="mt-6">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2"><Radio size={18} className="text-red-400"/>Live Atmospheric Radar</h2>
            <div ref={el => { if (el && !mapRef.current) { const m = L?.map(el, {scrollWheelZoom:false}).setView([coordsRef.current.lat, coordsRef.current.lon], 8); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution:'© OSM'}).addTo(m); setTimeout(() => m.invalidateSize(), 150); mapRef.current = m; markerLayerRef.current = L.layerGroup().addTo(m); }}}
              style={{height:'480px', width:'100%', maxHeight:'70vh'}}
              className="rounded-xl border border-slate-700/50 overflow-hidden"
            />
            {allFramesRef.current.length > 0 && (
              <div className="mt-3 bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-slate-400">Past: {pastCount} frames | {forecastCount > 0 ? `Forecast: ${forecastCount} frames` : 'No forecast data'}</span>
                  <span className="text-xs text-slate-300 font-mono">{frameTimestamp}</span>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={() => setPlaying(p => !p)} className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors">
                    {playing ? <PauseCircle size={20} className="text-blue-400"/> : <PlayCircle size={20} className="text-blue-400"/>}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={allFramesRef.current.length - 1}
                    value={currentFrameIdx}
                    onChange={(e) => { setCurrentFrameIdx(Number(e.target.value)); setPlaying(false); }}
                    className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                  <span className="text-xs text-slate-500">PAST</span>
                  {forecastCount > 0 && <span className="text-xs text-slate-500">FUTURE</span>}
                </div>
              </div>
            )}
          </div>

          {/* 14-Day Forecast */}
          <div className="mt-6">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2"><Calendar size={18} className="text-indigo-400"/>14-Day Forecast</h2>
            <div className="space-y-2">
              {(Array.isArray(dailyData) ? dailyData : []).slice(0, 14).map((day: any, i: number) => (
                <div key={i} className="bg-slate-800/60 rounded-xl border border-slate-700/50 overflow-hidden">
                  <button
                    onClick={() => setExpandedDay(expandedDay === i ? null : i)}
                    className="w-full flex items-center justify-between p-4 hover:bg-slate-700/30 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-slate-200 w-32">{day.date || '--'}</span>
                      {getConditionIcon(day.day_description || day.description || '')}
                      <span className="text-sm text-slate-400 hidden md:inline">{day.day_description || day.description || ''}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-white">{typeof day.day_temp === 'number' ? Math.round(day.day_temp) : '--'}°</span>
                      <span className="text-sm text-slate-400">{typeof day.night_temp === 'number' ? Math.round(day.night_temp) : '--'}°</span>
                      <ChevronDown size={16} className={`text-slate-400 transition-transform ${expandedDay === i ? 'rotate-180' : ''}`} />
                    </div>
                  </button>
                  {expandedDay === i && (
                    <div className="border-t border-slate-700/50 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Day Panel */}
                      <div className="bg-slate-900/40 rounded-lg p-4 border border-slate-700/30">
                        <div className="flex items-center gap-2 mb-3">
                          <Sun size={16} className="text-yellow-400" />
                          <span className="text-sm font-semibold text-yellow-300">Daytime</span>
                        </div>
                        <p className="text-2xl font-light text-white mb-2">{typeof day.day_temp === 'number' ? Math.round(day.day_temp) : '--'}°F</p>
                        <p className="text-sm text-slate-300 mb-2">{day.day_description || ''}</p>
                        <div className="space-y-1 text-xs text-slate-400">
                          <p>Precipitation: {typeof day.day_precip_pct === 'number' ? Math.round(day.day_precip_pct) : 0}%</p>
                          <p>Wind: {typeof day.day_wind_speed === 'number' ? Math.round(day.day_wind_speed) : '--'} mph</p>
                          <p>UV Index: {typeof day.uvi === 'number' ? day.uvi : '--'}</p>
                          {day.sunrise && <p>Sunrise: {day.sunrise}</p>}
                        </div>
                      </div>
                      {/* Night Panel */}
                      <div className="bg-slate-900/40 rounded-lg p-4 border border-slate-700/30">
                        <div className="flex items-center gap-2 mb-3">
                          <Moon size={16} className="text-indigo-400" />
                          <span className="text-sm font-semibold text-indigo-300">Overnight</span>
                        </div>
                        <p className="text-2xl font-light text-white mb-2">{typeof day.night_temp === 'number' ? Math.round(day.night_temp) : '--'}°F</p>
                        <p className="text-sm text-slate-300 mb-2">{day.night_description || ''}</p>
                        <div className="space-y-1 text-xs text-slate-400">
                          <p>Precipitation: {typeof day.night_precip_pct === 'number' ? Math.round(day.night_precip_pct) : 0}%</p>
                          <p>Wind: {typeof day.night_wind_speed === 'number' ? Math.round(day.night_wind_speed) : '--'} mph</p>
                          {day.sunset && <p>Sunset: {day.sunset}</p>}
                          {day.moon_phase && <p>Moon: {day.moon_phase}</p>}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {dailyData.length === 0 && <p className="text-slate-500 text-sm py-4">Daily forecast loading...</p>}
            </div>
          </div>

          {/* AI Analysis Panel */}
          <div className="mt-6 bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Brain size={18} className="text-purple-400"/>AI Meteorological Analysis
              </h2>
              <button
                onClick={runAiAnalysis}
                disabled={aiLoading}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-600 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
              >
                {aiLoading ? <><Loader2 size={14} className="animate-spin"/>Analyzing...</> : <><Sparkles size={14}/>Generate Analysis</>}
              </button>
            </div>
            {aiAnalysis ? (
              <div className="prose prose-invert prose-sm max-w-none">
                <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">{aiAnalysis}</p>
              </div>
            ) : (
              <p className="text-slate-500 text-sm">Click "Generate Analysis" for an AI-powered meteorological assessment using multi-source data synthesis.</p>
            )}
          </div>

          {/* Precipitation Probability Chart */}
          {hourlyData.length > 0 && (
            <div className="mt-4 bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Precipitation Probability (Next 24h)</h3>
              <div style={{width:'100%', height:200}}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={Array.isArray(hourlyData) ? hourlyData.slice(0, 24) : []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="time" tick={{fill:'#94a3b8', fontSize:10}} interval={3} />
                    <YAxis tick={{fill:'#94a3b8', fontSize:10}} unit="%" domain={[0, 100]} />
                    <Tooltip contentStyle={{backgroundColor:'#1e293b', border:'1px solid #475569', borderRadius:'8px', color:'#fff'}} />
                    <Bar dataKey="precip_chance" fill="#3b82f6" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default WeatherQwenBUsedForQuick_09;