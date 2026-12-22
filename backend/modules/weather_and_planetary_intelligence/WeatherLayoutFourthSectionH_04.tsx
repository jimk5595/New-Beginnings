import React, { useCallback, useEffect, useRef, useState } from 'react';
const WeatherLayoutFourthSectionH_04:  React.FC = () => {
  const [hourlyData, setHourlyData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const getConditionIcon = (desc: string): React.ReactNode => {
    const d = (desc || '').toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={22} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet') || d.includes('ice')) return <Wind size={22} className="text-blue-300" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-blue-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-gray-400" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={22} className="text-gray-300" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={22} className="text-yellow-300" />;
    return <Cloud size={22} className="text-gray-400" />;
  };

  const fetchHourly = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/hourly?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
      setHourlyData(items.slice(0, 48));
    } catch (e: any) {
      setError(e?.message || 'Failed to load hourly forecast');
      setHourlyData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      fetchHourly(40.7128, -74.006);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        fetchHourly(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        fetchHourly(40.7128, -74.006);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchHourly]);

  if (loading) {
    return (
      <div className="w-full py-6 px-4">
        <div className="flex items-center gap-3 mb-4">
          <Clock size={20} className="text-blue-400" />
          <h3 className="text-lg font-semibold text-white">48-Hour Forecast</h3>
        </div>
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex-shrink-0 w-[140px] h-[220px] rounded-xl bg-slate-800/50 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && hourlyData.length === 0) {
    return (
      <div className="w-full py-6 px-4">
        <div className="flex items-center gap-3 mb-4">
          <Clock size={20} className="text-blue-400" />
          <h3 className="text-lg font-semibold text-white">48-Hour Forecast</h3>
        </div>
        <div className="rounded-xl bg-slate-800/40 border border-slate-700 p-6 text-center">
          <p className="text-slate-400 text-sm mb-3">{error}</p>
          <button
            onClick={() => {
              if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                  (pos) => fetchHourly(pos.coords.latitude, pos.coords.longitude),
                  () => fetchHourly(40.7128, -74.006),
                  { timeout: 8000, maximumAge: 30000 }
                );
              } else {
                fetchHourly(40.7128, -74.006);
              }
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full py-6 px-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Clock size={20} className="text-blue-400" />
          <h3 className="text-lg font-semibold text-white">48-Hour Forecast</h3>
        </div>
        <span className="text-xs text-slate-500">{hourlyData.length} hours available</span>
      </div>
      <div
        ref={scrollRef}
        className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-700"
        style={{ WebkitOverflowScrolling: 'touch' as any }}
      >
        {(Array.isArray(hourlyData) ? hourlyData : []).map((hour: any, idx: number) => {
          const precipChance = typeof hour.precip_chance === 'number'
            ? hour.precip_chance
            : typeof hour.precip_chance_pct === 'number'
              ? hour.precip_chance_pct
              : 0;
          const temp = typeof hour.temp === 'number' ? hour.temp : typeof hour.temperature === 'number' ? hour.temperature : 0;
          const feelsLike = typeof hour.feels_like === 'number' ? hour.feels_like : temp;
          const windSpeed = typeof hour.wind_speed === 'number' ? hour.wind_speed : 0;
          const timeStr = hour.time || hour.label || '';
          const desc = hour.description || '';
          const isNow = idx === 0;

          return (
            <div
              key={idx}
              className={`flex-shrink-0 w-[148px] rounded-xl border p-4 flex flex-col gap-2 transition-all duration-200 hover:border-blue-500/60 ${
                isNow
                  ? 'bg-blue-950/50 border-blue-500/50 shadow-lg shadow-blue-500/10'
                  : 'bg-slate-800/40 border-slate-700/50'
              }`}
            >
              {/* Time */}
              <div className="flex items-center justify-between">
                <span className={`text-xs font-semibold ${isNow ? 'text-blue-300' : 'text-slate-400'}`}>
                  {timeStr}
                </span>
                {isNow && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-medium">
                    NOW
                  </span>
                )}
              </div>

              {/* Icon + Temperature */}
              <div className="flex items-center gap-2">
                {getConditionIcon(desc)}
                <span className="text-2xl font-bold text-white">
                  {typeof temp === 'number' ? Math.round(temp) : '--'}°
                </span>
              </div>

              {/* Description */}
              <p className="text-[11px] text-slate-400 leading-tight line-clamp-2 min-h-[28px]">
                {desc || 'N/A'}
              </p>

              {/* Feels Like */}
              <div className="flex items-center gap-1.5 text-xs">
                <Thermometer size={13} className="text-orange-400 flex-shrink-0" />
                <span className="text-slate-500">Feels</span>
                <span className="text-slate-300 font-medium">
                  {typeof feelsLike === 'number' ? Math.round(feelsLike) : '--'}°F
                </span>
              </div>

              {/* Precipitation Chance */}
              <div className="flex items-center gap-1.5 text-xs">
                <Droplets size={13} className="text-cyan-400 flex-shrink-0" />
                <span className="text-slate-500">Precip</span>
                <span className={`font-medium ${precipChance > 50 ? 'text-cyan-300' : 'text-slate-300'}`}>
                  {Math.round(precipChance)}%
                </span>
              </div>

              {/* Wind Speed */}
              <div className="flex items-center gap-1.5 text-xs">
                <Wind size={13} className="text-emerald-400 flex-shrink-0" />
                <span className="text-slate-500">Wind</span>
                <span className="text-slate-300 font-medium">
                  {typeof windSpeed === 'number' ? Math.round(windSpeed) : '--'} mph
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
export default WeatherLayoutFourthSectionH_04;