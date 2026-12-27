import React, { useCallback, useEffect, useState } from 'react';



const OceanicintelligenceLayoutBottomE_03:  React.FC = () => {
  const [forecast, setForecast] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [region, setRegion] = React.useState({ name: 'North Atlantic', lat: 40.0, lon: -40.0 });

  const OCEAN_REGIONS = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 }
  ];

  const fetchForecast = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('Marine forecast unavailable');
      const data = await res.json();
      setForecast(Array.isArray(data?.daily_forecast) ? data.daily_forecast : []);
    } catch (e: any) {
      setError(e.message || 'Failed to load marine forecast');
      setForecast([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!region) return;
    fetchForecast(region.lat, region.lon);
  }, [region]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setLoading(false);
      setError('Marine telemetry timed out — retry or select another region.');
    }, 10000);
    return () => clearTimeout(t);
  }, []);

  const getWindIcon = (mph: number) => {
    if (mph > 30) return <Wind size={16} className="text-red-400" />;
    if (mph > 15) return <Wind size={16} className="text-yellow-400" />;
    return <Wind size={16} className="text-cyan-400" />;
  };

  const getWaveHeight = (ft: number) => {
    if (ft > 8) return 'text-red-400';
    if (ft > 4) return 'text-orange-400';
    if (ft > 2) return 'text-yellow-400';
    return 'text-emerald-400';
  };

  return (
    <div className="w-full bg-slate-900 rounded-lg p-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Waves size={20} className="text-cyan-400" />
          <h3 className="text-lg font-semibold text-white">7-Day Marine Forecast</h3>
        </div>
        <select
          value={region.name}
          onChange={(e) => {
            const r = OCEAN_REGIONS?.find(r => r.name === e.target.value);
            if (r) setRegion(r);
          }}
          className="bg-slate-800 text-white px-3 py-1.5 rounded border border-slate-700 text-sm focus:outline-none focus:border-cyan-500"
        >
          {OCEAN_REGIONS?.map(r => (
            <option key={r.name} value={r.name}>{r.name}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button
            onClick={() => fetchForecast(region.lat, region.lon)}
            className="px-3 py-1 bg-red-700 hover:bg-red-600 text-white text-xs rounded flex items-center gap-1"
          >
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="text-cyan-400 animate-pulse">Loading marine forecast...</div>
        </div>
      ) : forecast.length === 0 ? (
        <div className="text-center py-8 text-slate-500">No forecast data available</div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {(Array.isArray(forecast) ? forecast : []).map((day: any, idx: number) => (
            <div
              key={idx}
              style={{ flex: '1 1 120px', minWidth: '120px' }}
              className="bg-slate-800 rounded-lg p-3 border border-slate-700 hover:border-cyan-600 transition-colors"
            >
              <div className="text-xs font-medium text-cyan-400 mb-2 uppercase tracking-wide">
                {typeof day.date === 'string' ? day.date : `Day ${idx + 1}`}
              </div>
              
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Activity size={12} /> Wave
                  </span>
                  <span className={`font-semibold ${getWaveHeight(day.wave_height_ft || 0)}`}>
                    {typeof day.wave_height_ft === 'number' ? `${day.wave_height_ft.toFixed(1)} ft` : '--'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Compass size={12} /> Swell
                  </span>
                  <span className="text-white font-medium">
                    {typeof day.swell_direction_deg === 'number' 
                      ? `${Math.round(day.swell_direction_deg)}°` 
                      : '--'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1">
                    {getWindIcon(day.wind_speed_mph || 0)} Wind
                  </span>
                  <span className="text-white font-medium">
                    {typeof day.wind_speed_mph === 'number' 
                      ? `${Math.round(day.wind_speed_mph)} mph` 
                      : '--'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Eye size={12} /> Vis
                  </span>
                  <span className="text-white font-medium">
                    {typeof day.visibility_mi === 'number' 
                      ? `${day.visibility_mi.toFixed(1)} mi` 
                      : '--'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-700">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Thermometer size={12} /> Temp
                  </span>
                  <span className="text-cyan-300 font-semibold">
                    {typeof day.temp_f === 'number' 
                      ? `${Math.round(day.temp_f)}°F` 
                      : '--'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && forecast.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-700 flex items-center justify-between text-xs text-slate-500">
          <span>Region: {region.name} ({region.lat.toFixed(1)}°, {region.lon.toFixed(1)}°)</span>
          <span>{forecast.length} days forecast</span>
        </div>
      )}
    </div>
  );
};
export default OceanicintelligenceLayoutBottomE_03;