import React, { useCallback, useEffect, useState } from 'react';



const OceanicIntelligenceLayoutBottomE_03:  React.FC = () => {
  const [forecast, setForecast] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [region, setRegion] = useState<{ name: string; lat: number; lon: number }>({ name: 'North Atlantic', lat: 40.0, lon: -40.0 });
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const REGIONS = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 }
  ];

  const compassLabel = (deg: number): string => {
    if (typeof deg !== 'number' || isNaN(deg)) return 'N/A';
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(((deg % 360) / 22.5)) % 16];
  };

  const num = (v: any, digits: number = 1): string => (typeof v === 'number' && !isNaN(v) ? v.toFixed(digits) : '--');

  const fetchForecast = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setError('Marine forecast telemetry timed out — retry below.');
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      clearTimeout(timeoutId);
      if (!res.ok) {
        setError(`Live marine data temporarily unavailable (HTTP ${res.status}).`);
        setForecast([]);
        setLoading(false);
        return;
      }
      const data = await res.json();
      const days = Array.isArray(data?.daily_forecast) ? data.daily_forecast : [];
      setForecast(days.slice(0, 7));
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      if (days.length === 0) setError('No active marine forecast returned for this region.');
    } catch (e: any) {
      clearTimeout(timeoutId);
      setError('Marine forecast service unreachable — check connection and retry.');
      setForecast([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchForecast(region.lat, region.lon);
    const interval = setInterval(() => fetchForecast(region.lat, region.lon), 300000);
    return () => clearInterval(interval);
  }, [region, fetchForecast]);

  const waveColor = (ft: number): string => {
    if (typeof ft !== 'number') return '#64748b';
    if (ft >= 12) return '#ef4444';
    if (ft >= 8) return '#f97316';
    if (ft >= 4) return '#eab308';
    return '#22d3ee';
  };

  return (
    <div className="w-full rounded-xl border border-slate-700/60 bg-slate-900/70 p-4" style={{ overflow: 'visible' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <Waves size={20} className="text-cyan-400" />
          <h3 className="text-lg font-semibold text-slate-100 tracking-wide">7-Day Marine Forecast</h3>
          {lastUpdated && !loading && (
            <span className="text-xs text-slate-500 ml-2">Updated {lastUpdated}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={region.name}
            onChange={(e) => {
              const r = REGIONS.find((x) => x.name === e.target.value);
              if (r) { setRegion(r); setExpandedIdx(null); }
            }}
            className="bg-slate-800 text-slate-200 text-sm rounded-md border border-slate-600 px-2 py-1.5 focus:outline-none focus:border-cyan-500"
          >
            {REGIONS.map((r) => (
              <option key={r.name} value={r.name}>{r.name}</option>
            ))}
          </select>
          <button
            onClick={() => fetchForecast(region.lat, region.lon)}
            className="flex items-center gap-1.5 bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-300 text-sm px-3 py-1.5 rounded-md border border-cyan-600/40 transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {loading && forecast.length === 0 && (
        <div className="flex items-center gap-3 py-8 justify-center text-slate-400">
          <Loader2 size={20} className="animate-spin text-cyan-400" />
          <span className="text-sm">Acquiring extended marine forecast telemetry for {region.name}...</span>
        </div>
      )}

      {!loading && error && (
        <div className="flex items-center justify-between gap-3 bg-amber-900/20 border border-amber-700/40 rounded-lg px-4 py-3 mb-3">
          <div className="flex items-center gap-2 text-amber-300 text-sm">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
          <button
            onClick={() => fetchForecast(region.lat, region.lon)}
            className="text-xs bg-amber-600/30 hover:bg-amber-600/50 text-amber-200 px-3 py-1 rounded border border-amber-600/50"
          >
            Retry
          </button>
        </div>
      )}

      {forecast.length > 0 && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {(Array.isArray(forecast) ? forecast : []).map((day: any, idx: number) => {
              const waveFt = typeof day.wave_height_ft === 'number' ? day.wave_height_ft : (typeof day.wave_height === 'number' ? day.wave_height * 3.28084 : NaN);
              const swellDir = typeof day.swell_direction_deg === 'number' ? day.swell_direction_deg : (typeof day.swell_direction === 'number' ? day.swell_direction : NaN);
              const windMph = typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph : NaN;
              const visMi = typeof day.visibility_mi === 'number' ? day.visibility_mi : NaN;
              const tempF = typeof day.temp_f === 'number' ? day.temp_f : NaN;
              const isOpen = expandedIdx === idx;
              return (
                <button
                  key={`${day.date ?? idx}`}
                  onClick={() => setExpandedIdx(isOpen ? null : idx)}
                  className={`text-left rounded-lg border transition-colors ${isOpen ? 'border-cyan-500 bg-slate-800' : 'border-slate-700 bg-slate-800/60 hover:border-cyan-600/60'}`}
                  style={{ flex: '1 1 120px', minWidth: '120px', padding: '0.75rem' }}
                >
                  <div className="text-xs font-semibold text-cyan-300 mb-1 truncate">{typeof day.date === 'string' ? day.date : `Day ${idx + 1}`}</div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Waves size={16} style={{ color: waveColor(waveFt) }} />
                    <span className="text-xl font-bold text-slate-100">{num(waveFt)}</span>
                    <span className="text-[10px] text-slate-400">ft waves</span>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <Navigation2 size={11} className="text-blue-400" style={{ transform: `rotate(${typeof swellDir === 'number' ? swellDir : 0}deg)` }} />
                      <span>Swell {compassLabel(swellDir)}{typeof day.wave_period_s === 'number' ? ` · ${num(day.wave_period_s, 0)}s` : ''}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Wind size={11} className="text-teal-400" />
                      <span>{num(windMph, 0)} mph</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Eye size={11} className="text-slate-400" />
                      <span>{num(visMi, 1)} mi</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Thermometer size={11} className="text-orange-400" />
                      <span>{num(tempF, 0)}°F</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {expandedIdx !== null && forecast[expandedIdx] && (
            <div className="mt-3 rounded-lg border border-cyan-700/40 bg-slate-800/80 p-4">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-semibold text-cyan-200">
                  {typeof forecast[expandedIdx].date === 'string' ? forecast[expandedIdx].date : `Day ${expandedIdx + 1}`} — Detailed Marine Briefing · {region.name}
                </h4>
                <button onClick={() => setExpandedIdx(null)} className="text-slate-400 hover:text-slate-200"><X size={16} /></button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                {`Expect seas building to ${num(typeof forecast[expandedIdx].wave_height_ft === 'number' ? forecast[expandedIdx].wave_height_ft : (typeof forecast[expandedIdx].wave_height === 'number' ? forecast[expandedIdx].wave_height * 3.28084 : NaN))} feet with a dominant swell from the ${compassLabel(typeof forecast[expandedIdx].swell_direction_deg === 'number' ? forecast[expandedIdx].swell_direction_deg : forecast[expandedIdx].swell_direction)} at ${num(forecast[expandedIdx].wave_period_s, 0)} second periods. Winds near ${num(forecast[expandedIdx].wind_speed_mph, 0)} mph, visibility around ${num(forecast[expandedIdx].visibility_mi, 1)} miles, and surface temperatures near ${num(forecast[expandedIdx].temp_f, 0)}°F.`}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3 text-center">
                {[
                  { label: 'Wave Height', val: `${num(typeof forecast[expandedIdx].wave_height_ft === 'number' ? forecast[expandedIdx].wave_height_ft : (typeof forecast[expandedIdx].wave_height === 'number' ? forecast[expandedIdx].wave_height * 3.28084 : NaN))} ft`, icon: <Waves size={14} className="text-cyan-400 mx-auto" /> },
                  { label: 'Swell', val: `${compassLabel(typeof forecast[expandedIdx].swell_direction_deg === 'number' ? forecast[expandedIdx].swell_direction_deg : forecast[expandedIdx].swell_direction)} ${num(forecast[expandedIdx].wave_period_s, 0)}s`, icon: <Navigation2 size={14} className="text-blue-400 mx-auto" /> },
                  { label: 'Wind', val: `${num(forecast[expandedIdx].wind_speed_mph, 0)} mph`, icon: <Wind size={14} className="text-teal-400 mx-auto" /> },
                  { label: 'Visibility', val: `${num(forecast[expandedIdx].visibility_mi, 1)} mi`, icon: <Eye size={14} className="text-slate-400 mx-auto" /> },
                  { label: 'Temperature', val: `${num(forecast[expandedIdx].temp_f, 0)}°F`, icon: <Thermometer size={14} className="text-orange-400 mx-auto" /> }
                ].map((m) => (
                  <div key={m.label} className="bg-slate-900/60 rounded-md py-2 px-1 border border-slate-700/50">
                    {m.icon}
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-1">{m.label}</div>
                    <div className="text-sm font-semibold text-slate-100">{m.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
export default OceanicIntelligenceLayoutBottomE_03;