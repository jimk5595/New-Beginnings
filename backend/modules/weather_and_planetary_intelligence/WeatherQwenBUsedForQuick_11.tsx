import React, { useCallback, useEffect, useState } from 'react';
const WeatherQwenBUsedForQuick_11:  React.FC = () => {
  const [summary, setSummary] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [currentData, setCurrentData] = useState<any>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const fetchCurrentData = React.useCallback(async (lat: number, lon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = await res.json();
        setCurrentData(data);
        return data;
      }
    } catch {}
    return null;
  }, []);

  const generateQuickSummary = React.useCallback(async (data: any) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ai/quick-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temp: data?.temp ?? 0,
          feels_like: data?.feels_like ?? 0,
          humidity: data?.humidity ?? 0,
          wind_speed: data?.wind_speed_mph ?? 0,
          wind_dir: data?.wind_deg ?? 0,
          description: data?.description ?? '',
          pressure: data?.pressure ?? 0,
          visibility: data?.visibility ?? 0,
          uv_index: data?.uvi ?? 0,
          city: data?.city ?? 'Unknown',
          state: data?.state ?? ''
        })
      });
      if (res.ok) {
        const result = await res.json();
        setSummary(result.summary || "No summary available.");
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      } else {
        setError("Quick summary service unavailable.");
      }
    } catch {
      setError("Failed to connect to analysis service.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let coords: { lat: number; lon: number } | null = null;
    const init = async () => {
      if (!navigator.geolocation) {
        coords = { lat: 40.7128, lon: -74.0060 };
      } else {
        navigator.geolocation.getCurrentPosition(
          (pos) => { coords = { lat: pos.coords.latitude, lon: pos.coords.longitude }; },
          () => { coords = { lat: 40.7128, lon: -74.0060 }; },
          { timeout: 8000, maximumAge: 30000 }
        );
      }
      await new Promise(r => setTimeout(r, 2000));
      const c = coords || { lat: 40.7128, lon: -74.0060 };
      const data = await fetchCurrentData(c.lat, c.lon);
      if (data) generateQuickSummary(data);
    };
    init();
  }, []);

  useEffect(() => {
    const interval = setInterval(async () => {
      if (currentData) {
        const lat = currentData.lat || 40.7128;
        const lon = currentData.lon || -74.0060;
        const fresh = await fetchCurrentData(lat, lon);
        if (fresh) generateQuickSummary(fresh);
      }
    }, 600000);
    return () => clearInterval(interval);
  }, [currentData]);

  const getConditionIcon = (desc: string): React.ReactNode => {
    const d = (desc || '').toLowerCase();
    if (d.includes('thunder') || d.includes('storm')) return <CloudLightning size={28} className="text-yellow-400" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={28} className="text-blue-400" />;
    if (d.includes('snow') || d.includes('blizzard')) return <Cloud size={28} className="text-blue-200" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={28} className="text-gray-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={28} className="text-yellow-300" />;
    return <Cloud size={28} className="text-gray-300" />;
  };

  return (
    <div className="w-full bg-slate-900 rounded-xl border border-slate-700 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Beaker size={18} className="text-purple-400" />
          <h3 className="text-sm font-semibold text-purple-300 uppercase tracking-wider">Quick Analysis</h3>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-900/50 text-purple-300 border border-purple-700/50">Qwen 7B</span>
        </div>
        {lastUpdated && (
          <span className="text-[10px] text-slate-500">Updated {lastUpdated}</span>
        )}
      </div>

      {currentData && (
        <div className="flex items-center gap-3 bg-slate-800/60 rounded-lg p-3">
          {getConditionIcon(currentData.description)}
          <div>
            <div className="text-2xl font-bold text-white">{typeof currentData.temp === 'number' ? `${Math.round(currentData.temp)}°F` : '--'}</div>
            <div className="text-xs text-slate-400">{currentData.city || 'Locating'}{currentData.state ? `, ${currentData.state}` : ''}</div>
          </div>
          <div className="ml-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div className="text-slate-500">Feels Like</div>
            <div className="text-slate-200 font-medium">{typeof currentData.feels_like === 'number' ? `${Math.round(currentData.feels_like)}°F` : '--'}</div>
            <div className="text-slate-500">Humidity</div>
            <div className="text-slate-200 font-medium">{currentData.humidity != null ? `${currentData.humidity}%` : '--'}</div>
            <div className="text-slate-500">Wind</div>
            <div className="text-slate-200 font-medium">{typeof currentData.wind_speed_mph === 'number' ? `${Math.round(currentData.wind_speed_mph)} mph` : '--'}</div>
            <div className="text-slate-500">Pressure</div>
            <div className="text-slate-200 font-medium">{typeof currentData.pressure === 'number' ? `${currentData.pressure.toFixed(1)} inHg` : '--'}</div>
          </div>
        </div>
      )}

      <div className="min-h-[80px] bg-slate-800/40 rounded-lg p-4 border border-slate-700/50">
        {loading && (
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            <Loader2 size={16} className="animate-spin" />
            Generating quick summary...
          </div>
        )}
        {error && !loading && (
          <div className="text-red-400 text-sm flex items-center gap-2">
            <XCircle size={14} />
            {error}
          </div>
        )}
        {!loading && !error && summary && (
          <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{summary}</p>
        )}
        {!loading && !error && !summary && (
          <p className="text-sm text-slate-500 italic">Awaiting weather data for analysis...</p>
        )}
      </div>

      <button
        onClick={() => currentData && generateQuickSummary(currentData)}
        disabled={loading || !currentData}
        className="w-full py-2 px-4 rounded-lg text-xs font-medium transition-colors
          ${loading || !currentData ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-purple-700 hover:bg-purple-600 text-white'}"
      >
        {loading ? 'Analyzing...' : 'Refresh Quick Summary'}
      </button>

      <div className="text-[10px] text-slate-600 text-center">
        Powered by Qwen 7B — single-source quick explanations. For multi-model synthesis, see AI Lab.
      </div>
    </div>
  );
};
export default WeatherQwenBUsedForQuick_11;