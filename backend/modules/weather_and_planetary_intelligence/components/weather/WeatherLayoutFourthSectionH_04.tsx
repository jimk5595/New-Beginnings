import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloudRain } from 'lucide-react';



const WeatherLayoutFourthSectionH_04:  React.FC = () => {
  const [hourlyData, setHourlyData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchHourly = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/hourly?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setHourlyData(Array.isArray(data.items) ? data.items : []);
    } catch (e: any) {
      setError(e.message || 'Failed to load hourly forecast');
      setHourlyData([]);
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
    const timeout = setTimeout(() => {
      setError('Location request timed out — use search bar.');
      setLoading(false);
    }, 10000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timeout);
        fetchHourly(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        clearTimeout(timeout);
        setError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    return () => clearTimeout(timeout);
  }, [fetchHourly]);

  const getConditionIcon = (description: string): React.ReactNode => {
    const d = (description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning size={22} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet')) return <Wind size={22} className="text-blue-300" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-blue-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-gray-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={22} className="text-yellow-300" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={22} className="text-gray-300" />;
    return <Cloud size={22} className="text-gray-400" />;
  };

  const handleRetry = () => {
    if (navigator.geolocation) {
      setLoading(true);
      setError(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchHourly(pos.coords.latitude, pos.coords.longitude),
        () => { setError('Location still denied.'); setLoading(false); },
        { timeout: 8000, maximumAge: 30000 }
      );
    }
  };

  if (loading) {
    return (
      <div className="w-full py-6 px-4">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-4">
          <Loader2 size={16} className="animate-spin" />
          <span>Loading 48-hour forecast...</span>
        </div>
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="min-w-[110px] h-[180px] rounded-xl bg-slate-800/50 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full py-6 px-4">
        <div className="bg-red-900/20 border border-red-700/40 rounded-xl p-4 flex items-center justify-between">
          <p className="text-red-300 text-sm">{error}</p>
          <button onClick={handleRetry} className="ml-4 px-3 py-1.5 bg-red-700 hover:bg-red-600 text-white text-xs rounded-lg font-medium transition-colors">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (hourlyData.length === 0) {
    return (
      <div className="w-full py-6 px-4">
        <p className="text-slate-400 text-sm">No hourly forecast data available.</p>
      </div>
    );
  }

  return (
    <div className="w-full py-6 px-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <Timer size={18} className="text-cyan-400" />
          48-Hour Forecast
        </h3>
        <span className="text-xs text-slate-500">{hourlyData.length} hours</span>
      </div>
      <div ref={scrollRef} className="flex gap-3 overflow-x-auto pb-3 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-700" style={{ scrollBehavior: 'smooth' }}>
        {(Array.isArray(hourlyData) ? hourlyData : []).slice(0, 48).map((hour: any, idx: number) => (
          <div
            key={idx}
            className="min-w-[120px] flex-shrink-0 bg-gradient-to-b from-slate-800 to-slate-900 border border-slate-700/50 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-cyan-600/50 transition-colors"
          >
            <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
              {typeof hour.time === 'string' ? hour.time : '--'}
            </span>

            <div className="my-1">
              {getConditionIcon(hour.description)}
            </div>

            <span className="text-xl font-bold text-white">
              {typeof hour.temp === 'number' ? `${Math.round(hour.temp)}°` : '--'}
            </span>

            <div className="w-full space-y-1.5 mt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 flex items-center gap-1">
                  <Droplets size={11} className="text-blue-400" />
                  Precip
                </span>
                <span className="text-blue-300 font-medium">
                  {typeof hour.precip_chance === 'number' ? `${Math.round(hour.precip_chance)}%` : '--'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 flex items-center gap-1">
                  <Wind size={11} className="text-teal-400" />
                  Wind
                </span>
                <span className="text-teal-300 font-medium">
                  {typeof hour.wind_speed === 'number' ? `${Math.round(hour.wind_speed)} mph` : '--'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 flex items-center gap-1">
                  <Thermometer size={11} className="text-orange-400" />
                  Feels
                </span>
                <span className="text-orange-300 font-medium">
                  {typeof hour.feels_like === 'number' ? `${Math.round(hour.feels_like)}°` : '--'}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
export default WeatherLayoutFourthSectionH_04;