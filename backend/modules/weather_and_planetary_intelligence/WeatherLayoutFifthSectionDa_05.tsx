import React, { useCallback, useEffect, useState } from 'react';
const WeatherLayoutFifthSectionDa_05:  React.FC = () => {
  const [forecastData, setForecastData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedDay, setExpandedDay] = useState<number | null>(null);

  const fetchForecast = React.useCallback(async (lat: number, lon: number) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/daily?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('Failed to fetch forecast');
      const data = await res.json();
      setForecastData(Array.isArray(data?.days) ? data.days : []);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to load forecast data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchForecast(pos.coords.latitude, pos.coords.longitude),
      () => {
        setError('Location access denied — enter your city above.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchForecast]);

  const getConditionIcon = (description: string): React.ReactNode => {
    const d = (description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={22} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={22} className="text-blue-300" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-blue-400" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={22} className="text-gray-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-gray-300" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={22} className="text-yellow-300" />;
    return <Cloud size={22} className="text-gray-400" />;
  };

  const getUVLabel = (uvi: number): string => {
    if (uvi >= 11) return 'Extreme';
    if (uvi >= 8) return 'Very High';
    if (uvi >= 6) return 'High';
    if (uvi >= 3) return 'Moderate';
    return 'Low';
  };

  const getUVColor = (uvi: number): string => {
    if (uvi >= 11) return 'text-fuchsia-400';
    if (uvi >= 8) return 'text-red-400';
    if (uvi >= 6) return 'text-orange-400';
    if (uvi >= 3) return 'text-yellow-400';
    return 'text-green-400';
  };

  if (loading) {
    return (
      <div className="w-full flex items-center justify-center py-16">
        <Loader2 size={28} className="animate-spin text-blue-400 mr-3" />
        <span className="text-slate-300 text-lg">Loading 14-Day Forecast...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full p-6 bg-slate-800/60 rounded-xl border border-red-500/30 text-center">
        <p className="text-red-400 text-sm">{error}</p>
      </div>
    );
  }

  if (forecastData.length === 0) {
    return (
      <div className="w-full p-6 bg-slate-800/60 rounded-xl border border-slate-700 text-center">
        <p className="text-slate-400 text-sm">No forecast data available</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center gap-3 mb-4">
        <Calendar size={22} className="text-blue-400" />
        <h2 className="text-xl font-bold text-white tracking-tight">14-Day Detailed Forecast</h2>
        <span className="text-xs text-slate-500 ml-auto">{forecastData.length} days</span>
      </div>

      {(Array.isArray(forecastData) ? forecastData : []).map((day: any, idx: number) => {
        const isExpanded = expandedDay === idx;
        const dayTemp = typeof day.day_temp === 'number' ? day.day_temp : typeof day.temp_max === 'number' ? day.temp_max : null;
        const nightTemp = typeof day.night_temp === 'number' ? day.night_temp : typeof day.temp_min === 'number' ? day.temp_min : null;
        const high = typeof day.high === 'number' ? day.high : dayTemp;
        const low = typeof day.low === 'number' ? day.low : nightTemp;
        const dayDesc = day.day_description || day.description || '';
        const nightDesc = day.night_description || '';
        const precipPct = typeof day.precip_chance === 'number' ? day.precip_chance : typeof day.precip_pct === 'number' ? day.precip_pct : 0;
        const precipAmt = typeof day.precip_amount === 'number' ? day.precip_amount : 0;
        const windSpeed = typeof day.wind_speed === 'number' ? day.wind_speed : 0;
        const windDir = typeof day.wind_direction === 'number' ? day.wind_direction : typeof day.wind_deg === 'number' ? day.wind_deg : 0;
        const humidity = typeof day.humidity === 'number' ? day.humidity : 0;
        const uvi = typeof day.uvi === 'number' ? day.uvi : 0;
        const sunrise = day.sunrise || '--';
        const sunset = day.sunset || '--';
        const dateStr = day.date || day.dt_text || '';
        const dayName = day.day_name || '';

        const windDirLabel = (deg: number): string => {
          const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
          return dirs[Math.round(deg / 22.5) % 16];
        };

        return (
          <div
            key={idx}
            className={`rounded-xl border transition-all duration-200 ${isExpanded ? 'bg-slate-800/90 border-blue-500/40 shadow-lg shadow-blue-500/5' : 'bg-slate-800/50 border-slate-700/50 hover:border-slate-600/70'}`}
          >
            <button
              onClick={() => setExpandedDay(isExpanded ? null : idx)}
              className="w-full flex items-center gap-4 p-4 text-left cursor-pointer"
            >
              <div className="flex-shrink-0 w-20">
                <p className="text-sm font-semibold text-white">{dayName || `Day ${idx + 1}`}</p>
                <p className="text-xs text-slate-400">{dateStr}</p>
              </div>

              <div className="flex-shrink-0">
                {getConditionIcon(dayDesc)}
              </div>

              <div className="flex items-center gap-3 flex-shrink-0">
                <span className="text-lg font-bold text-white">{high !== null ? `${Math.round(high)}°` : '--°'}</span>
                <span className="text-sm text-slate-400">{low !== null ? `${Math.round(low)}°` : '--°'}</span>
              </div>

              <div className="flex-1 min-w-0 hidden sm:block">
                <p className="text-xs text-slate-300 truncate">{dayDesc}</p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <Droplets size={14} className="text-blue-400" />
                <span className="text-xs text-slate-300">{Math.round(precipPct)}%</span>
              </div>

              <ChevronDown
                size={18}
                className={`text-slate-400 transition-transform duration-200 flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {isExpanded && (
              <div className="px-4 pb-4 border-t border-slate-700/50">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  {/* DAYTIME PANEL */}
                  <div className="bg-slate-900/60 rounded-lg p-4 border border-amber-500/20">
                    <div className="flex items-center gap-2 mb-3">
                      <Sun size={18} className="text-amber-400" />
                      <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wide">Daytime</h3>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-white">{dayTemp !== null ? `${Math.round(dayTemp)}°F` : '--°F'}</span>
                        <span className="text-xs text-slate-400">High</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{dayDesc || 'No daytime description available'}</p>
                      <div className="grid grid-cols-2 gap-2 mt-3">
                        <div className="flex items-center gap-1.5">
                          <Droplets size={13} className="text-blue-400" />
                          <span className="text-xs text-slate-300">{typeof day.day_precip_pct === 'number' ? `${Math.round(day.day_precip_pct)}%` : `${Math.round(precipPct)}%`}</span>
                          {precipAmt > 0 && <span className="text-xs text-slate-500">({precipAmt.toFixed(2)} in)</span>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Wind size={13} className="text-cyan-400" />
                          <span className="text-xs text-slate-300">{typeof day.day_wind_speed === 'number' ? Math.round(day.day_wind_speed) : Math.round(windSpeed)} mph {windDirLabel(windDir)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Gauge size={13} className="text-purple-400" />
                          <span className="text-xs text-slate-300">UV {typeof day.uvi === 'number' ? day.uvi.toFixed(1) : '--'}</span>
                          <span className={`text-xs ${getUVColor(uvi)}`}>{getUVLabel(uvi)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Sunrise size={13} className="text-orange-400" />
                          <span className="text-xs text-slate-300">{sunrise}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* NIGHT PANEL */}
                  <div className="bg-slate-900/60 rounded-lg p-4 border border-indigo-500/20">
                    <div className="flex items-center gap-2 mb-3">
                      <Moon size={18} className="text-indigo-400" />
                      <h3 className="text-sm font-semibold text-indigo-300 uppercase tracking-wide">Overnight</h3>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-white">{nightTemp !== null ? `${Math.round(nightTemp)}°F` : '--°F'}</span>
                        <span className="text-xs text-slate-400">Low</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{nightDesc || dayDesc || 'No overnight description available'}</p>
                      <div className="grid grid-cols-2 gap-2 mt-3">
                        <div className="flex items-center gap-1.5">
                          <Droplets size={13} className="text-blue-400" />
                          <span className="text-xs text-slate-300">{typeof day.night_precip_pct === 'number' ? `${Math.round(day.night_precip_pct)}%` : `${Math.round(precipPct)}%`}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Wind size={13} className="text-cyan-400" />
                          <span className="text-xs text-slate-300">{typeof day.night_wind_speed === 'number' ? Math.round(day.night_wind_speed) : Math.round(windSpeed)} mph</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Droplet size={13} className="text-teal-400" />
                          <span className="text-xs text-slate-300">Humidity {humidity}%</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Sunset size={13} className="text-rose-400" />
                          <span className="text-xs text-slate-300">{sunset}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ADDITIONAL DETAILS ROW */}
                <div className="mt-3 flex flex-wrap gap-4 px-1">
                  <div className="flex items-center gap-1.5">
                    <Thermometer size={13} className="text-red-400" />
                    <span className="text-xs text-slate-400">Range: {high !== null && low !== null ? `${Math.round(low)}° – ${Math.round(high)}°F` : '--'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Umbrella size={13} className="text-blue-400" />
                    <span className="text-xs text-slate-400">Precip: {Math.round(precipPct)}% chance{precipAmt > 0 ? `, ~${precipAmt.toFixed(2)} in expected` : ''}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Navigation size={13} className="text-emerald-400" />
                    <span className="text-xs text-slate-400">Wind: {Math.round(windSpeed)} mph from {windDirLabel(windDir)} ({windDir}°)</span>
                  </div>
                  {typeof day.moon_phase === 'string' && day.moon_phase && (
                    <div className="flex items-center gap-1.5">
                      <Moon size={13} className="text-slate-300" />
                      <span className="text-xs text-slate-400">{day.moon_phase}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
export default WeatherLayoutFifthSectionDa_05;