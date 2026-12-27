import React, { useCallback, useEffect, useState } from 'react';
import { CloudRain } from 'lucide-react';



const WeatherLayoutFifthSectionDa_05:  React.FC = () => {
  const [dailyData, setDailyData] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [expandedDay, setExpandedDay] = React.useState<number | null>(null);
  const [coords, setCoords] = React.useState<{lat: number; lon: number} | null>(null);

  const getConditionIcon = (description: string): React.ReactNode => {
    const d = description.toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={22} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={22} className="text-blue-300" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-blue-400" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={22} className="text-gray-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-gray-300" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={22} className="text-yellow-400" />;
    return <Cloud size={22} className="text-gray-400" />;
  };

  const fetchDailyForecast = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/daily?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDailyData(Array.isArray(data?.days) ? data.days : Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e.message || 'Failed to load forecast');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported — use search bar.');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(c);
        fetchDailyForecast(c.lat, c.lon);
      },
      () => {
        setError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (loading) {
        setError('Request timed out after 10 seconds.');
        setLoading(false);
      }
    }, 10000);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <div className="w-full py-8 px-4">
        <div className="flex items-center justify-center gap-3 text-slate-400">
          <Loader2 size={20} className="animate-spin" />
          <span>Loading 14-Day Forecast...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full py-6 px-4">
        <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 text-center">
          <p className="text-red-300 mb-3">{error}</p>
          <button
            onClick={() => coords && fetchDailyForecast(coords.lat, coords.lon)}
            className="px-4 py-2 bg-red-700 hover:bg-red-600 text-white rounded-md text-sm font-medium"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const days = Array.isArray(dailyData) ? dailyData : [];

  return (
    <div className="w-full py-6 px-4 space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Calendar size={20} className="text-blue-400" />
        <h2 className="text-xl font-bold text-white">14-Day Detailed Forecast</h2>
      </div>

      {days.length === 0 && (
        <div className="text-slate-400 text-center py-8">No forecast data available.</div>
      )}

      {days?.map((day: any, idx: number) => {
        const isExpanded = expandedDay === idx;
        return (
          <div
            key={idx}
            className="bg-slate-800/80 border border-slate-700 rounded-xl overflow-hidden transition-all duration-200"
          >
            {/* Collapsed Row */}
            <button
              onClick={() => setExpandedDay(isExpanded ? null : idx)}
              className="w-full flex items-center justify-between px-5 py-4 hover:bg-slate-700/50 transition-colors text-left"
            >
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-slate-700 rounded-full">
                  {getConditionIcon(day.day_description || day.description || '')}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-white font-semibold text-base truncate">{day.date || `Day ${idx + 1}`}</div>
                  <div className="text-slate-400 text-sm truncate mt-0.5">
                    {typeof day.day_description === 'string' ? day.day_description?.slice(0, 60) : ''}{typeof day.day_description === 'string' && day.day_description.length > 60 ? '...' : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 flex-shrink-0 ml-3">
                <div className="text-right">
                  <span className="text-white font-bold text-lg">{typeof day.day_temp === 'number' ? Math.round(day.day_temp) : '--'}°</span>
                  <span className="text-slate-500 font-medium text-lg ml-1">/ {typeof day.night_temp === 'number' ? Math.round(day.night_temp) : '--'}°</span>
                </div>
                <ChevronDown
                  size={18}
                  className={`text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                />
              </div>
            </button>

            {/* Expanded Detail Panels */}
            {isExpanded && (
              <div className="border-t border-slate-700 px-5 pb-5 pt-4">
                {/* Full Description */}
                <p className="text-slate-300 text-sm mb-4 leading-relaxed">
                  {day.day_description || day.description || 'Forecast details unavailable.'}
                </p>

                {/* Day / Night Split Panels */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* DAYTIME Panel */}
                  <div className="bg-slate-900/60 border border-slate-600 rounded-lg p-4 space-y-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Sun size={18} className="text-yellow-400" />
                      <span className="text-yellow-300 font-semibold text-sm uppercase tracking-wide">Daytime</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-400">High</span>
                        <span className="text-white font-medium">{typeof day.day_temp === 'number' ? `${Math.round(day.day_temp)}°F` : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Precip</span>
                        <span className="text-white font-medium">{typeof day.day_precip_pct === 'number' ? `${Math.round(day.day_precip_pct)}%` : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Wind</span>
                        <span className="text-white font-medium">{typeof day.day_wind_speed === 'number' ? `${Math.round(day.day_wind_speed)} mph` : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">UV Index</span>
                        <span className="text-white font-medium">
                          {typeof day.uvi === 'number'
                            ? `${day.uvi.toFixed(1)} (${day.uvi >= 8 ? 'Very High' : day.uvi >= 6 ? 'High' : day.uvi >= 3 ? 'Moderate' : 'Low'})`
                            : '--'}
                        </span>
                      </div>
                      <div className="flex justify-between col-span-2">
                        <span className="text-slate-400">Description</span>
                        <span className="text-white font-medium text-right max-w-[60%] truncate">{day.day_description || '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Sunrise</span>
                        <span className="text-white font-medium">{typeof day.sunrise === 'string' ? day.sunrise : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Sunset</span>
                        <span className="text-white font-medium">{typeof day.sunset === 'string' ? day.sunset : '--'}</span>
                      </div>
                    </div>
                  </div>

                  {/* OVERNIGHT Panel */}
                  <div className="bg-slate-900/60 border border-slate-600 rounded-lg p-4 space-y-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Moon size={18} className="text-indigo-400" />
                      <span className="text-indigo-300 font-semibold text-sm uppercase tracking-wide">Overnight</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Low</span>
                        <span className="text-white font-medium">{typeof day.night_temp === 'number' ? `${Math.round(day.night_temp)}°F` : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Precip</span>
                        <span className="text-white font-medium">{typeof day.night_precip_pct === 'number' ? `${Math.round(day.night_precip_pct)}%` : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Wind</span>
                        <span className="text-white font-medium">{typeof day.night_wind_speed === 'number' ? `${Math.round(day.night_wind_speed)} mph` : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Humidity</span>
                        <span className="text-white font-medium">{typeof day.humidity === 'number' ? `${Math.round(day.humidity)}%` : '--'}</span>
                      </div>
                      <div className="flex justify-between col-span-2">
                        <span className="text-slate-400">Description</span>
                        <span className="text-white font-medium text-right max-w-[60%] truncate">{day.night_description || '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Moon Phase</span>
                        <span className="text-white font-medium">{typeof day.moon_phase === 'string' ? day.moon_phase : '--'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Precip Amt</span>
                        <span className="text-white font-medium">{typeof day.precip_amount === 'number' ? `${day.precip_amount.toFixed(2)} in` : '--'}</span>
                      </div>
                    </div>
                  </div>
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