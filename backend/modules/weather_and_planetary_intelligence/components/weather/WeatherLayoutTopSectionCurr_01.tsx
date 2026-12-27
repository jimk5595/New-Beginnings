import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudRain, MapPin } from 'lucide-react';



const WeatherLayoutTopSectionCurr_01:  React.FC = () => {
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const coordsRef = useRef<{ lat: number; lon: number }>({ lat: 0, lon: 0 });
  const [currentData, setCurrentData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const fetchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const tick = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  const fetchWeatherData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setLocationError(null);
    if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current);
    fetchTimeoutRef.current = setTimeout(() => {
      setLoading(false);
      setLocationError('⏱ Request timed out — please retry.');
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current);
      setCurrentData(data);
      setLoading(false);
    } catch (err: any) {
      if (fetchTimeoutRef.current) clearTimeout(fetchTimeoutRef.current);
      setLoading(false);
      setLocationError(`Failed to load weather: ${err?.message || 'Unknown error'}`);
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
        const { latitude, longitude } = pos.coords;
        coordsRef.current = { lat: latitude, lon: longitude };
        setCoords({ lat: latitude, lon: longitude });
        setLat(latitude);
        setLon(longitude);
        fetchWeatherData(latitude, longitude);
      },
      () => {
        setLocationError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    if (coords) fetchWeatherData(coords.lat, coords.lon);
  }, [coords]);

  const handleSearchKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !searchQuery.trim()) return;
    try {
      const geoRes = await fetch(
        `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(searchQuery)}&limit=1&appid=${process.env.REACT_APP_OWM_KEY || ''}`
      );
      if (!geoRes.ok) throw new Error('Geocoding failed');
      const results = await geoRes.json();
      if (!Array.isArray(results) || results.length === 0) {
        setLocationError('City not found — try a different search term.');
        return;
      }
      const loc = results[0];
      const newLat = loc.lat;
      const newLon = loc.lon;
      coordsRef.current = { lat: newLat, lon: newLon };
      setCoords({ lat: newLat, lon: newLon });
      setLat(newLat);
      setLon(newLon);
      fetchWeatherData(newLat, newLon);
      setSearchQuery('');
    } catch {
      setLocationError('Search failed — please try again.');
    }
  };

  const getConditionIcon = (description: string): React.ReactNode => {
    const d = (description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={28} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={28} className="text-blue-200" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={28} className="text-blue-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={28} className="text-gray-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={28} className="text-yellow-300" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={28} className="text-gray-300" />;
    return <Cloud size={28} className="text-gray-300" />;
  };

  const getMoonPhaseIcon = (phase: string): React.ReactNode => {
    const p = (phase || '').toLowerCase();
    if (p.includes('full')) return <span className="text-2xl">🌕</span>;
    if (p.includes('new')) return <span className="text-2xl">🌑</span>;
    if (p.includes('first quarter') || p.includes('waxing')) return <span className="text-2xl">🌓</span>;
    if (p.includes('last quarter') || p.includes('waning')) return <span className="text-2xl">🌗</span>;
    if (p.includes('crescent')) return <span className="text-2xl">🌒</span>;
    if (p.includes('gibbous')) return <span className="text-2xl">🌔</span>;
    return <span className="text-2xl">🌙</span>;
  };

  const dayProgress = useMemo(() => {
    const now = currentTime.getHours() * 60 + currentTime.getMinutes();
    const sunriseMin = currentData?.sunrise_minutes ?? 360;
    const sunsetMin = currentData?.sunset_minutes ?? 1080;
    const span = sunsetMin - sunriseMin;
    if (span <= 0) return 50;
    const pct = ((now - sunriseMin) / span) * 100;
    return Math.max(0, Math.min(100, Math.round(pct)));
  }, [currentTime, currentData]);

  const displayCity = currentData?.city && currentData?.state
    ? `${currentData.city}, ${currentData.state}`
    : currentData?.city && currentData?.country
      ? `${currentData.city}, ${currentData.country}`
      : currentData?.city || null;

  if (loading && !currentData) {
    return (
      <div className="flex flex-col items-center justify-center py-16 w-full">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-400 mb-4" />
        <p className="text-slate-300 text-lg">Detecting your location...</p>
      </div>
    );
  }

  return (
    <div className="w-full relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 shadow-2xl">
      {/* Background atmospheric glow */}
      <div className="absolute inset-0 opacity-20 pointer-events-none">
        <div className="absolute top-[-40%] right-[-20%] w-[500px] h-[500px] rounded-full bg-blue-500 blur-[120px]" />
        <div className="absolute bottom-[-30%] left-[-10%] w-[400px] h-[400px] rounded-full bg-indigo-600 blur-[100px]" />
      </div>

      <div className="relative z-10 p-6 md:p-8" style={{ padding: '1.5rem' }}>
        {/* Search Bar */}
        <div className="flex items-center gap-2 mb-4">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search city..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-800/60 border border-slate-700 text-slate-200 text-sm placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>
          {locationError && (
            <div className="flex items-center gap-2 text-amber-400 text-xs bg-amber-900/30 px-3 py-1.5 rounded-lg">
              <span>{locationError}</span>
              <button onClick={() => { setLocationError(null); if (coords) fetchWeatherData(coords.lat, coords.lon); }} className="text-amber-300 hover:text-amber-100 underline">Retry</button>
            </div>
          )}
        </div>

        {/* City Name & Time Row */}
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <MapPin size={20} className="text-blue-400" />
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              {displayCity || (coords ? `${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)}` : 'Locating...')}
            </h1>
          </div>
          <div className="text-right">
            <p className="text-slate-300 text-sm font-medium">
              {currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </p>
            <p className="text-slate-400 text-xs">
              {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          </div>
        </div>

        {/* Main Temperature Display */}
        <div className="flex flex-col md:flex-row md:items-center gap-6 mt-4">
          {/* Left: Big Temp */}
          <div className="flex-shrink-0 text-center md:text-left">
            <div className="flex items-end gap-1">
              <span className="text-white font-extralight leading-none" style={{ fontSize: '4.5rem' }}>
                {typeof currentData?.temp === 'number' ? Math.round(currentData.temp) : '--'}
              </span>
              <span className="text-blue-300 text-xl font-light mb-3">°F</span>
            </div>
            <p className="text-slate-400 text-sm mt-1">
              Feels like{' '}
              <span className="text-slate-200 font-semibold">
                {typeof currentData?.feels_like === 'number' ? Math.round(currentData.feels_like) : '--'}°F
              </span>
            </p>
          </div>

          {/* Center: Condition + Icon */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 mb-2">
              {getConditionIcon(currentData?.description || '')}
              <span className="text-slate-200 text-lg font-medium capitalize">
                {currentData?.condition || 'Loading...'}
              </span>
            </div>
            <p className="text-slate-300 text-sm leading-relaxed max-w-lg">
              {typeof currentData?.description === 'string' && currentData.description.length > 0
                ? currentData.description
                : 'Fetching current conditions...'}
            </p>
            {/* Confidence badge */}
            {currentData?.confidence && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/60 border border-slate-700">
                <Gauge size={12} className={currentData.confidence === 'High' ? 'text-green-400' : currentData.confidence === 'Moderate' ? 'text-yellow-400' : 'text-orange-400'} />
                <span className="text-xs text-slate-400">
                  {currentData.confidence} confidence · {typeof currentData.model_count === 'number' ? currentData.model_count : '?'} models
                </span>
              </div>
            )}
          </div>

          {/* Right: H/L + Moon */}
          <div className="flex flex-col items-center gap-3 flex-shrink-0">
            <div className="flex gap-4">
              <div className="text-center">
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-0.5">High</p>
                <p className="text-red-400 text-xl font-semibold">
                  {typeof currentData?.high_temp === 'number' ? Math.round(currentData.high_temp) : '--'}°
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-0.5">Low</p>
                <p className="text-blue-400 text-xl font-semibold">
                  {typeof currentData?.low_temp === 'number' ? Math.round(currentData.low_temp) : '--'}°
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-slate-800/40 px-3 py-1.5 rounded-lg">
              {getMoonPhaseIcon(currentData?.moon_phase || '')}
              <span className="text-xs text-slate-400">{currentData?.moon_phase || '--'}</span>
            </div>
          </div>
        </div>

        {/* Sunrise / Sunset Progress Bar */}
        <div className="mt-6 bg-slate-800/30 rounded-xl p-4 border border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Sun size={14} className="text-yellow-400" />
              <span className="text-xs text-slate-400">
                Sunrise: <span className="text-slate-200 font-medium">{currentData?.sunrise || '--:--'}</span>
              </span>
            </div>
            <span className="text-xs text-slate-500">{dayProgress}% of daylight</span>
            <div className="flex items-center gap-2">
              <Moon size={14} className="text-indigo-400" />
              <span className="text-xs text-slate-400">
                Sunset: <span className="text-slate-200 font-medium">{currentData?.sunset || '--:--'}</span>
              </span>
            </div>
          </div>
          <div className="relative h-2 bg-slate-700/50 rounded-full overflow-hidden">
            <div
              className="absolute top-0 left-0 h-full rounded-full transition-all duration-1000 ease-out"
              style={{
                width: `${dayProgress}%`,
                background: 'linear-gradient(90deg, #fbbf24, #f59e0b, #3b82f6)'
              }}
            />
            {/* Sun position marker */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-yellow-400 border-2 border-slate-900 shadow-lg transition-all duration-1000"
              style={{ left: `calc(${dayProgress}% - 6px)` }}
            />
          </div>
        </div>

        {/* Quick Stats Row */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800 flex items-center gap-2">
            <Wind size={16} className="text-cyan-400 flex-shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Wind</p>
              <p className="text-sm text-slate-200 font-medium">
                {typeof currentData?.wind_speed_mph === 'number' ? Math.round(currentData.wind_speed_mph) : '--'} mph
                {typeof currentData?.wind_gust_mph === 'number' && currentData.wind_gust_mph > 0 && (
                  <span className="text-slate-500 ml-1">G{Math.round(currentData.wind_gust_mph)}</span>
                )}
              </p>
            </div>
          </div>
          <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800 flex items-center gap-2">
            <Droplets size={16} className="text-blue-400 flex-shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Humidity</p>
              <p className="text-sm text-slate-200 font-medium">
                {typeof currentData?.humidity === 'number' ? currentData.humidity : '--'}%
              </p>
            </div>
          </div>
          <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800 flex items-center gap-2">
            <Gauge size={16} className="text-purple-400 flex-shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Pressure</p>
              <p className="text-sm text-slate-200 font-medium">
                {typeof currentData?.pressure === 'number' ? currentData.pressure.toFixed(2) : '--'} inHg
              </p>
            </div>
          </div>
          <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-800 flex items-center gap-2">
            <Eye size={16} className="text-teal-400 flex-shrink-0" />
            <div>
              <p className="text-xs text-slate-500">Visibility</p>
              <p className="text-sm text-slate-200 font-medium">
                {typeof currentData?.visibility === 'number' ? currentData.visibility.toFixed(1) : '--'} mi
              </p>
            </div>
          </div>
        </div>

        {/* Dew Point & UV extras */}
        {(typeof currentData?.dew_point === 'number' || typeof currentData?.uvi === 'number') && (
          <div className="mt-3 flex flex-wrap gap-3">
            {typeof currentData?.dew_point === 'number' && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Droplets size={12} className="text-blue-500" />
                Dew Point: <span className="text-slate-300">{currentData.dew_point.toFixed(1)}°F</span>
              </div>
            )}
            {typeof currentData?.uvi === 'number' && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Sun size={12} className="text-yellow-500" />
                UV Index: <span className="text-slate-300">{currentData.uvi.toFixed(1)}</span>
                <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                  currentData.uvi >= 8 ? 'bg-red-900/50 text-red-300' :
                  currentData.uvi >= 6 ? 'bg-orange-900/50 text-orange-300' :
                  currentData.uvi >= 3 ? 'bg-yellow-900/50 text-yellow-300' :
                  'bg-green-900/50 text-green-300'
                }`}>
                  {currentData.uvi >= 11 ? 'Extreme' : currentData.uvi >= 8 ? 'Very High' : currentData.uvi >= 6 ? 'High' : currentData.uvi >= 3 ? 'Moderate' : 'Low'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Persona Analysis collapsible */}
        {currentData?.persona_analysis && (
          <details className="mt-4 group">
            <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center gap-1.5 select-none">
              <span className="text-blue-400">◆</span> Meteorological Analysis
              <span className="text-[10px] text-slate-600 group-open:hidden">(click to expand)</span>
            </summary>
            <div className="mt-2 p-3 bg-slate-800/30 rounded-lg border border-slate-800 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
              {currentData.persona_analysis}
            </div>
          </details>
        )}
      </div>
    </div>
  );
};
export default WeatherLayoutTopSectionCurr_01;