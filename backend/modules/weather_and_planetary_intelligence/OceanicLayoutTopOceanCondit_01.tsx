import React, { useCallback, useEffect, useState } from 'react';
const OceanicLayoutTopOceanCondit_01:  React.FC = () => {
  const [oceanData, setOceanData] = useState<any>(null);
  const [tideData, setTideData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState('North Atlantic');

  const regions: Record<string, { lat: number; lon: number }> = {
    'North Atlantic': { lat: 40.0, lon: -40.0 },
    'South Pacific': { lat: -25.0, lon: -140.0 },
    'Indian Ocean': { lat: -20.0, lon: 75.0 },
    'North Pacific': { lat: 35.0, lon: 160.0 },
    'Gulf Stream': { lat: 35.0, lon: -65.0 },
    'Mediterranean': { lat: 35.0, lon: 18.0 }
  };

  const fetchOceanData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('Ocean data unavailable');
      const data = await res.json();
      setOceanData(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load ocean conditions');
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTideData = React.useCallback(async (lat: number, lon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/tides?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = await res.json();
        setTideData(Array.isArray(data.tides) ? data.tides : []);
      }
    } catch {
      setTideData([]);
    }
  }, []);

  useEffect(() => {
    const region = regions[selectedRegion];
    if (region) {
      fetchOceanData(region.lat, region.lon);
      fetchTideData(region.lat, region.lon);
    }
  }, [selectedRegion, fetchOceanData, fetchTideData]);

  const getWaveIcon = (height: number): React.ReactNode => {
    if (height > 4) return <Waves size={20} className="text-red-400" />;
    if (height > 2) return <Waves size={20} className="text-yellow-400" />;
    return <Waves size={20} className="text-blue-400" />;
  };

  const getSSTColor = (temp: number): string => {
    if (temp < 5) return 'text-cyan-300';
    if (temp < 15) return 'text-blue-300';
    if (temp < 22) return 'text-emerald-300';
    if (temp < 28) return 'text-yellow-300';
    return 'text-orange-300';
  };

  const directionToCompass = (deg: number): string => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  if (loading && !oceanData) {
    return (
      <div className="w-full p-6 bg-slate-900 rounded-xl border border-slate-700">
        <div className="flex items-center gap-3 mb-4">
          <Anchor size={24} className="text-blue-400 animate-pulse" />
          <h2 className="text-xl font-bold text-white">Ocean Conditions Dashboard</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => (
            <div key={i} className="bg-slate-800 rounded-lg p-4 animate-pulse">
              <div className="h-4 bg-slate-700 rounded w-20 mb-2"></div>
              <div className="h-8 bg-slate-700 rounded w-16"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const sst = typeof oceanData?.sea_surface_temp === 'number' ? oceanData.sea_surface_temp : null;
  const waveH = typeof oceanData?.wave_height === 'number' ? oceanData.wave_height : null;
  const waveP = typeof oceanData?.wave_period === 'number' ? oceanData.wave_period : null;
  const swellH = typeof oceanData?.swell_height === 'number' ? oceanData.swell_height : null;
  const swellDir = typeof oceanData?.swell_direction === 'number' ? oceanData.swell_direction : null;
  const currentSpeed = typeof oceanData?.current_speed === 'number' ? oceanData.current_speed : null;
  const currentDir = typeof oceanData?.current_direction === 'number' ? oceanData.current_direction : null;

  return (
    <div className="w-full p-6 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 rounded-xl border border-slate-700 shadow-2xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-500/20 rounded-lg">
            <Waves size={24} className="text-blue-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Ocean Conditions Dashboard</h2>
            <p className="text-xs text-slate-400 mt-0.5">{selectedRegion} • Live Marine Intelligence</p>
          </div>
        </div>
        <select
          value={selectedRegion}
          onChange={(e) => setSelectedRegion(e.target.value)}
          className="bg-slate-700 text-white text-sm rounded-lg px-3 py-2 border border-slate-600 focus:border-blue-500 focus:outline-none cursor-pointer"
        >
          {Object.keys(regions).map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-2">
          <AlertTriangle size={16} className="text-red-400" />
          <span className="text-red-300 text-sm">{error}</span>
        </div>
      )}

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {/* Sea Surface Temperature */}
        <div className="bg-slate-800/80 backdrop-blur rounded-lg p-4 border border-slate-700/50 hover:border-cyan-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-2">
            <Thermometer size={14} className="text-cyan-400" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Sea Temp</span>
          </div>
          <div className={`text-2xl font-bold ${getSSTColor(sst ?? 0)}`}>
            {sst !== null ? `${Math.round(sst * 9/5 + 32)}°F` : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {sst !== null ? `${sst.toFixed(1)}°C` : 'Awaiting data'}
          </div>
        </div>

        {/* Wave Height */}
        <div className="bg-slate-800/80 backdrop-blur rounded-lg p-4 border border-slate-700/50 hover:border-blue-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-2">
            {getWaveIcon(waveH ?? 0)}
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Wave Height</span>
          </div>
          <div className="text-2xl font-bold text-white">
            {waveH !== null ? `${waveH.toFixed(1)}m` : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {waveH !== null ? `${(waveH * 3.281).toFixed(1)} ft` : 'Awaiting data'}
          </div>
        </div>

        {/* Wave Period */}
        <div className="bg-slate-800/80 backdrop-blur rounded-lg p-4 border border-slate-700/50 hover:border-indigo-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-2">
            <Timer size={14} className="text-indigo-400" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Period</span>
          </div>
          <div className="text-2xl font-bold text-white">
            {waveP !== null ? `${waveP.toFixed(1)}s` : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {waveP !== null ? (waveP > 8 ? 'Long swell' : waveP > 5 ? 'Moderate' : 'Short period') : 'Awaiting data'}
          </div>
        </div>

        {/* Swell Direction */}
        <div className="bg-slate-800/80 backdrop-blur rounded-lg p-4 border border-slate-700/50 hover:border-teal-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-2">
            <Navigation2 size={14} className="text-teal-400" style={{ transform: `rotate(${swellDir ?? 0}deg)` }} />
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Swell Dir</span>
          </div>
          <div className="text-2xl font-bold text-white">
            {swellDir !== null ? directionToCompass(swellDir) : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {swellDir !== null ? `${Math.round(swellDir)}° • ${typeof swellH === 'number' ? swellH.toFixed(1) + 'm' : ''}` : 'Awaiting data'}
          </div>
        </div>

        {/* Current Speed */}
        <div className="bg-slate-800/80 backdrop-blur rounded-lg p-4 border border-slate-700/50 hover:border-emerald-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-2">
            <Gauge size={14} className="text-emerald-400" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Current</span>
          </div>
          <div className="text-2xl font-bold text-white">
            {currentSpeed !== null ? `${currentSpeed.toFixed(1)} kt` : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {currentSpeed !== null ? (currentSpeed > 3 ? 'Strong' : currentSpeed > 1.5 ? 'Moderate' : 'Slack') : 'Awaiting data'}
          </div>
        </div>

        {/* Current Direction */}
        <div className="bg-slate-800/80 backdrop-blur rounded-lg p-4 border border-slate-700/50 hover:border-purple-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-2">
            <Compass size={14} className="text-purple-400" style={{ transform: `rotate(${currentDir ?? 0}deg)` }} />
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Flow Dir</span>
          </div>
          <div className="text-2xl font-bold text-white">
            {currentDir !== null ? directionToCompass(currentDir) : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {currentDir !== null ? `${Math.round(currentDir)}° bearing` : 'Awaiting data'}
          </div>
        </div>
      </div>

      {/* Tide Prediction Section */}
      <div className="bg-slate-800/60 backdrop-blur rounded-lg border border-slate-700/50 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-700/50 bg-slate-800/80">
          <TrendingUp size={16} className="text-blue-400" />
          <h3 className="text-sm font-semibold text-white">7-Day Tide Prediction</h3>
          <span className="ml-auto text-[10px] text-slate-500">High & Low Times</span>
        </div>
        <div className="overflow-x-auto">
          {(Array.isArray(tideData) ? tideData : []).length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 text-[11px] uppercase tracking-wider border-b border-slate-700/30">
                  <th className="px-4 py-2 text-left font-medium">Date</th>
                  <th className="px-4 py-2 text-left font-medium">High Tide 1</th>
                  <th className="px-4 py-2 text-left font-medium">Low Tide</th>
                  <th className="px-4 py-2 text-left font-medium">High Tide 2</th>
                  <th className="px-4 py-2 text-left font-medium">Range</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(tideData) ? tideData : []).slice(0, 7).map((tide: any, idx: number) => (
                  <tr key={idx} className="border-b border-slate-700/20 hover:bg-slate-700/20 transition-colors">
                    <td className="px-4 py-2.5 text-white font-medium">
                      {tide.date || tide.day || `Day ${idx + 1}`}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1 text-blue-300">
                        <ArrowUp size={12} />
                        {tide.high_tide_1 || tide.high1 || '--:--'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1 text-orange-300">
                        <ArrowDown size={12} />
                        {tide.low_tide || tide.low || '--:--'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1 text-blue-300">
                        <ArrowUp size={12} />
                        {tide.high_tide_2 || tide.high2 || '--:--'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">
                      {typeof tide.range_ft === 'number' ? `${tide.range_ft.toFixed(1)} ft` : '--'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-6 text-center">
              <div className="flex items-center justify-center gap-2 text-slate-500">
                <Clock size={16} />
                <span className="text-sm">Tide predictions loading or unavailable for this region</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Status */}
      <div className="mt-4 flex items-center justify-between text-[10px] text-slate-500">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${oceanData ? 'bg-green-500' : 'bg-yellow-500'} animate-pulse`} />
          <span>{oceanData ? 'Live data active' : 'Connecting...'}</span>
        </div>
        <span>
          Region: {regions[selectedRegion]?.lat?.toFixed(2)}°{regions[selectedRegion]?.lat >= 0 ? 'N' : 'S'},{' '}
          {Math.abs(regions[selectedRegion]?.lon ?? 0).toFixed(2)}°{regions[selectedRegion]?.lon >= 0 ? 'E' : 'W'}
        </span>
      </div>
    </div>
  );
};
export default OceanicLayoutTopOceanCondit_01;