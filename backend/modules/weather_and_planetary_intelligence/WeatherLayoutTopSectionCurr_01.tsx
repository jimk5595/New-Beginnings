import React, { useCallback, useEffect, useState } from 'react';
const WeatherLayoutTopSectionCurr_01:  React.FC = () => {
  const [coords, setCoords] = React.useState<{ lat: number; lon: number } | null>(null);
  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [currentTime, setCurrentTime] = React.useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const fetchWeatherData = React.useCallback(async (lat: number, lon: number) => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('Failed to fetch weather data');
      const json = await res.json();
      setData(json);
    } catch (e: any) {
      setError(e.message || 'Weather data unavailable');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported — use search below.');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(c);
        fetchWeatherData(c.lat, c.lon);
      },
      () => {
        setError('Location access denied — enter your city above.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchWeatherData]);

  React.useEffect(() => {
    if (coords) fetchWeatherData(coords.lat, coords.lon);
  }, [coords, fetchWeatherData]);

  const getConditionIcon = (desc: string): React.ReactNode => {
    const d = (desc || '').toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={48} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={48} className="text-blue-200" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={48} className="text-blue-400" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={48} className="text-slate-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={48} className="text-slate-500" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={48} className="text-yellow-400" />;
    return <CloudSun size={48} className="text-yellow-300" />;
  };

  const getMoonPhaseIcon = (phase: number): React.ReactNode => {
    if (phase < 0.05 || phase > 0.95) return <Disc size={28} className="text-yellow-100" />;
    if (phase > 0.2 && phase < 0.3) return <CircleDot size={28} className="text-yellow-200" />;
    if (phase > 0.45 && phase < 0.55) return <Disc size={28} className="text-yellow-300" />;
    return <CircleDot size={28} className="text-yellow-200" />;
  };

  const moonPhaseLabel = (phase: number): string => {
    if (phase < 0.05 || phase > 0.95) return 'Full Moon';
    if (phase < 0.2) return 'Waxing Crescent';
    if (phase < 0.3) return 'First Quarter';
    if (phase < 0.45) return 'Waxing Gibbous';
    if (phase < 0.55) return 'Full Moon';
    if (phase < 0.7) return 'Waning Gibbous';
    if (phase < 0.8) return 'Last Quarter';
    return 'Waning Crescent';
  };

  const dayProgress = (() => {
    const now = currentTime.getHours() * 60 + currentTime.getMinutes();
    const sunrise = data?.sunrise_minutes ?? 360;
    const sunset = data?.sunset_minutes ?? 1080;
    const totalDay = sunset - sunrise;
    if (totalDay <= 0) return 0;
    const elapsed = Math.max(0, Math.min(totalDay, now - sunrise));
    return Math.round((elapsed / totalDay) * 100);
  })();

  if (loading) {
    return (
      <div className="w-full flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-blue-400" />
          <span className="text-slate-400 text-sm">Detecting your location...</span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="w-full px-6 py-8">
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-6 text-center">
          <MapPinOff size={32} className="mx-auto text-red-400 mb-3" />
          <p className="text-red-300 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  const city = data?.city || '--';
  const state = data?.state || '';
  const country = data?.country || '';
  const locationStr = state ? `${city}, ${state}` : country ? `${city}, ${country}` : city;
  const temp = typeof data?.temp === 'number' ? data.temp : 0;
  const feelsLike = typeof data?.feels_like === 'number' ? data.feels_like : temp;
  const high = typeof data?.high === 'number' ? data.high : '--';
  const low = typeof data?.low === 'number' ? data.low : '--';
  const description = data?.description || 'Conditions currently unavailable';
  const humidity = typeof data?.humidity === 'number' ? data.humidity : '--';
  const windSpeed = typeof data?.wind_speed_mph === 'number' ? data.wind_speed_mph : '--';
  const windDeg = typeof data?.wind_deg === 'number' ? data.wind_deg : 0;
  const pressure = typeof data?.pressure === 'number' ? data.pressure : '--';
  const visibility = typeof data?.visibility === 'number' ? data.visibility : '--';
  const uvi = typeof data?.uvi === 'number' ? data.uvi : '--';
  const sunrise = data?.sunrise || '--:--';
  const sunset = data?.sunset || '--:--';
  const moonPhase = typeof data?.moon_phase === 'number' ? data.moon_phase : 0.5;
  const uvLabel = typeof uvi === 'number' ? (uvi >= 8 ? 'Very High' : uvi >= 6 ? 'High' : uvi >= 3 ? 'Moderate' : 'Low') : '--';

  const windDirLabel = (() => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(windDeg / 22.5) % 16];
  })();

  const timeStr = currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const dateStr = currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="w-full relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 opacity-90" />
      <div className="relative z-10 px-6 py-6 max-w-4xl mx-auto">
        {/* Location & Time Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Navigation2 size={18} className="text-blue-400" />
              <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">{locationStr}</h1>
            </div>
            <p className="text-slate-400 text-sm">{dateStr} • {timeStr}</p>
          </div>
          <div className="flex items-center gap-2 bg-slate-800/50 rounded-lg px-3 py-2 border border-slate-700/50">
            {getMoonPhaseIcon(moonPhase)}
            <div>
              <p className="text-xs text-slate-400">{moonPhaseLabel(moonPhase)}</p>
              <p className="text-xs text-slate-500">{Math.round(moonPhase * 100)}% illuminated</p>
            </div>
          </div>
        </div>

        {/* Main Temperature Display */}
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 mb-6">
          <div className="flex flex-col items-center md:items-start">
            <div className="flex items-center gap-4">
              <span className="text-7xl md:text-8xl font-extralight text-white leading-none tracking-tighter">
                {Math.round(temp)}°
              </span>
              <div className="flex flex-col gap-1">
                {getConditionIcon(description)}
              </div>
            </div>
            <p className="text-slate-300 text-base mt-2">
              Feels like <span className="text-white font-medium">{Math.round(feelsLike)}°F</span>
            </p>
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-slate-200 text-sm leading-relaxed mb-4">{description}</p>
            
            {/* High/Low */}
            <div className="flex items-center gap-4 mb-4">
              <div className="flex items-center gap-1.5">
                <ArrowUpRight size={16} className="text-red-400" />
                <span className="text-white font-semibold text-lg">{typeof high === 'number' ? Math.round(high) : '--'}°</span>
                <span className="text-slate-500 text-xs ml-0.5">H</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ArrowDownRight size={16} className="text-blue-400" />
                <span className="text-white font-semibold text-lg">{typeof low === 'number' ? Math.round(low) : '--'}°</span>
                <span className="text-slate-500 text-xs ml-0.5">L</span>
              </div>
            </div>

            {/* Quick Stats Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-slate-800/40 rounded-lg px-3 py-2 border border-slate-700/30">
                <div className="flex items-center gap-1.5 mb-1">
                  <Droplets size={14} className="text-blue-400" />
                  <span className="text-slate-400 text-xs">Humidity</span>
                </div>
                <p className="text-white font-semibold text-sm">{humidity}%</p>
              </div>
              <div className="bg-slate-800/40 rounded-lg px-3 py-2 border border-slate-700/30">
                <div className="flex items-center gap-1.5 mb-1">
                  <Wind size={14} className="text-teal-400" />
                  <span className="text-slate-400 text-xs">Wind</span>
                </div>
                <p className="text-white font-semibold text-sm">{windSpeed} mph {windDirLabel}</p>
              </div>
              <div className="bg-slate-800/40 rounded-lg px-3 py-2 border border-slate-700/30">
                <div className="flex items-center gap-1.5 mb-1">
                  <Gauge size={14} className="text-purple-400" />
                  <span className="text-slate-400 text-xs">Pressure</span>
                </div>
                <p className="text-white font-semibold text-sm">{pressure}"</p>
              </div>
              <div className="bg-slate-800/40 rounded-lg px-3 py-2 border border-slate-700/30">
                <div className="flex items-center gap-1.5 mb-1">
                  <Eye size={14} className="text-emerald-400" />
                  <span className="text-slate-400 text-xs">Visibility</span>
                </div>
                <p className="text-white font-semibold text-sm">{visibility} mi</p>
              </div>
            </div>
          </div>
        </div>

        {/* UV Index Bar */}
        <div className="bg-slate-800/40 rounded-lg px-4 py-3 border border-slate-700/30 mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <SunDim size={16} className="text-yellow-400" />
              <span className="text-slate-300 text-sm">UV Index</span>
            </div>
            <span className="text-white font-semibold text-sm">{typeof uvi === 'number' ? uvi.toFixed(1) : '--'} — {uvLabel}</span>
          </div>
          <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${typeof uvi === 'number' ? Math.min(100, (uvi / 11) * 100) : 0}%`,
                background: typeof uvi === 'number'
                  ? uvi >= 8 ? '#dc2626' : uvi >= 6 ? '#f97316' : uvi >= 3 ? '#eab308' : '#22c55e'
                  : '#475569'
              }}
            />
          </div>
        </div>

        {/* Sunrise/Sunset Progress */}
        <div className="bg-slate-800/40 rounded-lg px-4 py-3 border border-slate-700/30">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Sunrise size={16} className="text-orange-400" />
              <span className="text-slate-300 text-sm">Sunrise</span>
              <span className="text-white font-medium text-sm">{sunrise}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white font-medium text-sm">{sunset}</span>
              <span className="text-slate-300 text-sm">Sunset</span>
              <Sunset size={16} className="text-indigo-400" />
            </div>
          </div>
          <div className="relative w-full h-3 bg-slate-700 rounded-full overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-r from-orange-500/30 via-yellow-400/40 to-indigo-500/30 rounded-full" />
            <div
              className="absolute top-0 left-0 h-full bg-gradient-to-r from-orange-400 via-yellow-400 to-orange-500 rounded-full transition-all duration-700"
              style={{ width: `${dayProgress}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-yellow-300 rounded-full shadow-lg shadow-yellow-400/50 border-2 border-white transition-all duration-700"
              style={{ left: `calc(${dayProgress}% - 6px)` }}
            />
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-xs text-slate-500">5:42 AM</span>
            <span className="text-xs text-yellow-400 font-medium">{dayProgress}% of daylight</span>
            <span className="text-xs text-slate-500">6:01 PM</span>
          </div>
        </div>

        {/* Confidence Badge */}
        {data?.confidence && (
          <div className="mt-3 flex items-center gap-2">
            <ShieldCheck size={14} className={
              data.confidence === 'High' ? 'text-green-400' :
              data.confidence === 'Moderate' ? 'text-yellow-400' : 'text-red-400'
            } />
            <span className="text-xs text-slate-400">
              Forecast confidence: <span className="text-slate-200 font-medium">{data.confidence}</span>
              {data.model_count ? ` (${data.model_count} models averaged)` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
export default WeatherLayoutTopSectionCurr_01;