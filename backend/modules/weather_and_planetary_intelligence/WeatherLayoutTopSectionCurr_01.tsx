import React, { useCallback, useEffect, useState } from 'react';



const WeatherLayoutTopSectionCurr_01:  React.FC = () => {
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locationError, setLocationError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [currentData, setCurrentData] = useState<any>(null);
  const [dailyData, setDailyData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string>('');
  const [clock, setClock] = useState<Date>(new Date());

  useEffect(() => {
    const tick = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let settled = false;
    const failTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        setLocationError('📍 Location access timed out — use the search bar to enter your city.');
        setLoading(false);
      }
    }, 9000);
    if (!navigator.geolocation) {
      clearTimeout(failTimer);
      setLocationError('📍 Geolocation not supported — use the search bar to enter your city.');
      setLoading(false);
      return () => {};
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(failTimer);
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(failTimer);
        setLocationError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    return () => clearTimeout(failTimer);
  }, []);

  const fetchWeather = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setFetchError('');
    const guard = setTimeout(() => {
      setLoading(false);
      setFetchError('Weather data request timed out. Please retry.');
    }, 10000);
    try {
      const base = '/api/weather_and_planetary_intelligence';
      const [curRes, dayRes] = await Promise.all([
        fetch(`${base}/weather/current?lat=${lat}&lon=${lon}`),
        fetch(`${base}/weather/daily?lat=${lat}&lon=${lon}`)
      ]);
      const cur = curRes.ok ? await curRes.json() : {};
      const day = dayRes.ok ? await dayRes.json() : {};
      setCurrentData(cur && typeof cur === 'object' ? cur : {});
      setDailyData(day && typeof day === 'object' ? day : {});
      if (!curRes.ok && !dayRes.ok) {
        setFetchError('Live weather data temporarily unavailable. Please retry.');
      }
    } catch (e) {
      setCurrentData({});
      setDailyData({});
      setFetchError('Network error fetching live conditions. Please retry.');
    } finally {
      clearTimeout(guard);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (coords) fetchWeather(coords.lat, coords.lon);
  }, [coords, fetchWeather]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/geocode?q=${encodeURIComponent(searchQuery.trim())}`);
      if (res.ok) {
        const data = await res.json();
        const results = Array.isArray(data?.results) ? data.results : [];
        setSearchResults(results);
        if (results.length === 1 && typeof results[0].lat === 'number') {
          selectLocation(results[0]);
        } else if (results.length === 0) {
          setFetchError(`No locations found for "${searchQuery}".`);
        }
      } else {
        setFetchError('Location search unavailable. Try again shortly.');
      }
    } catch (e) {
      setFetchError('Location search failed. Check connection and retry.');
    } finally {
      setSearching(false);
    }
  };

  const selectLocation = (loc: any) => {
    if (typeof loc?.lat !== 'number' || typeof loc?.lon !== 'number') return;
    setSearchResults([]);
    setSearchQuery('');
    setLocationError('');
    setCoords({ lat: loc.lat, lon: loc.lon });
  };

  const today = dailyData && Array.isArray(dailyData.days) && dailyData.days.length > 0 ? dailyData.days[0] : null;
  const num = (v: any): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
  const fmtTemp = (v: any): string => { const n = num(v); return n !== null ? `${Math.round(n)}°` : '--'; };

  const sunriseStr: string = currentData?.sunrise ?? today?.sunrise ?? '';
  const sunsetStr: string = currentData?.sunset ?? today?.sunset ?? '';
  const parseTimeToMinutes = (s: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(String(s).trim());
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const ap = (m[3] || '').toUpperCase();
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  };
  const nowMin = clock.getHours() * 60 + clock.getMinutes();
  const riseMin = parseTimeToMinutes(sunriseStr);
  const setMin = parseTimeToMinutes(sunsetStr);
  const dayProgress: number = riseMin !== null && setMin !== null && setMin > riseMin
    ? Math.max(0, Math.min(100, ((nowMin - riseMin) / (setMin - riseMin)) * 100))
    : 0;
  const isDaytime = riseMin !== null && setMin !== null && nowMin >= riseMin && nowMin <= setMin;

  const moonPhase: string = String(currentData?.moon_phase ?? today?.moon_phase ?? '');
  const getMoonIcon = (): React.ReactNode => {
    const p = moonPhase.toLowerCase();
    if (p.includes('new')) return <CircleDot size={22} className="text-slate-400" />;
    if (p.includes('full')) return <Sun size={22} className="text-amber-200" />;
    if (p.includes('crescent')) return <Moon size={22} className="text-indigo-300" />;
    if (p.includes('quarter') || p.includes('half')) return <Moon size={22} className="text-slate-300" />;
    return <Moon size={22} className="text-indigo-200" />;
  };

  const description: string = String(currentData?.description ?? '');
  const cityName: string = currentData?.city
    ? `${currentData.city}${currentData.state ? ', ' + currentData.state : currentData.country ? ', ' + currentData.country : ''}`
    : '';

  const getHeroIcon = (): React.ReactNode => {
    const d = description.toLowerCase();
    if (d.includes('thunder') || d.includes('storm')) return <CloudLightning size={44} className="text-yellow-300" />;
    if (d.includes('snow') || d.includes('sleet')) return <Cloud size={44} className="text-blue-200" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={44} className="text-blue-300" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={44} className="text-slate-300" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={44} className="text-amber-300" />;
    return <Cloud size={44} className="text-slate-300" />;
  };

  return (
    <div className="w-full rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 border border-slate-700/60 shadow-2xl text-white" style={{ padding: '1.5rem', maxHeight: '28rem', overflowY: 'auto' }}>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex items-center gap-2 flex-1 min-w-[220px]">
          <MapPin size={16} className="text-indigo-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
            placeholder="Search city..."
            className="w-full bg-slate-800/80 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-indigo-400"
          />
          <button onClick={handleSearch} disabled={searching} className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg px-3 py-1.5 text-sm font-medium flex items-center gap-1">
            {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Search
          </button>
        </div>
        <button onClick={() => { if (coords) fetchWeather(coords.lat, coords.lon); }} className="bg-slate-700 hover:bg-slate-600 rounded-lg px-3 py-1.5 text-sm flex items-center gap-1">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {(Array.isArray(searchResults) ? searchResults : []).length > 1 && (
        <div className="mb-3 bg-slate-800 border border-slate-600 rounded-lg overflow-hidden">
          {(Array.isArray(searchResults) ? searchResults : []).map((r: any, i: number) => (
            <button key={`${r.name}-${i}`} onClick={() => selectLocation(r)} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-700 border-b border-slate-700 last:border-b-0">
              {r.name}{r.state ? `, ${r.state}` : ''}{r.country ? `, ${r.country}` : ''}
            </button>
          ))}
        </div>
      )}

      {locationError && !coords && (
        <div className="mb-3 bg-amber-900/40 border border-amber-600/50 rounded-lg px-3 py-2 text-sm text-amber-200">{locationError}</div>
      )}
      {fetchError && (
        <div className="mb-3 bg-red-900/40 border border-red-600/50 rounded-lg px-3 py-2 text-sm text-red-200 flex items-center justify-between gap-2">
          <span>{fetchError}</span>
          {coords && <button onClick={() => fetchWeather(coords.lat, coords.lon)} className="underline font-medium shrink-0">Retry</button>}
        </div>
      )}

      {loading && !currentData && (
        <div className="flex items-center justify-center gap-3 py-10 text-slate-300">
          <Loader2 size={24} className="animate-spin text-indigo-400" />
          <span className="text-sm">{coords ? 'Acquiring live atmospheric intelligence...' : 'Detecting your location...'}</span>
        </div>
      )}

      {!loading && !coords && !currentData && (
        <div className="py-8 text-center text-slate-400 text-sm">Enter your city above to load live current conditions.</div>
      )}

      {currentData && (
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 text-xl md:text-2xl font-semibold tracking-tight">
            <MapPin size={20} className="text-indigo-400" />
            <span>{cityName || (coords ? `${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)}` : 'Unknown location')}</span>
          </div>
          <div className="text-sm text-slate-400 mt-0.5">
            {clock.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · {clock.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>

          <div className="flex items-center justify-center gap-4 mt-2">
            {getHeroIcon()}
            <div className="font-extrabold leading-none bg-gradient-to-b from-white to-slate-300 bg-clip-text text-transparent" style={{ fontSize: '5rem' }}>
              {fmtTemp(currentData.temp)}
            </div>
          </div>
          <div className="text-base text-slate-300 -mt-1">Feels like {fmtTemp(currentData.feels_like)}</div>

          {description && (
            <p className="mt-2 max-w-2xl text-sm md:text-base text-slate-200 leading-relaxed">{description}</p>
          )}

          <div className="flex items-center gap-4 mt-2 text-sm font-medium">
            <span className="flex items-center gap-1 text-red-300"><ArrowUp size={15} /> H: {fmtTemp(today?.high ?? today?.day_temp ?? currentData.high)}</span>
            <span className="flex items-center gap-1 text-blue-300"><ArrowDown size={15} /> L: {fmtTemp(today?.low ?? today?.night_temp ?? currentData.low)}</span>
          </div>

          <div className="w-full max-w-xl mt-3">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
              <span className="flex items-center gap-1"><Sunrise size={14} className="text-amber-300" /> {sunriseStr || '--'}</span>
              <span className="text-slate-400">{isDaytime ? `${Math.round(dayProgress)}% of daylight elapsed` : 'Nighttime'}</span>
              <span className="flex items-center gap-1"><Sunset size={14} className="text-orange-400" /> {sunsetStr || '--'}</span>
            </div>
            <div className="relative w-full h-2 rounded-full bg-slate-700 overflow-hidden">
              <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 transition-all duration-700" style={{ width: `${dayProgress}%` }} />
            </div>
            <div className="relative w-full h-0">
              <div className="absolute -top-3 w-3 h-3 rounded-full bg-white border-2 border-amber-400 shadow" style={{ left: `calc(${dayProgress}% - 6px)` }} />
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4 text-sm text-slate-300 bg-slate-800/60 border border-slate-700 rounded-full px-4 py-1.5">
            {getMoonIcon()}
            <span>{moonPhase || 'Moon phase data unavailable'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
export default WeatherLayoutTopSectionCurr_01;