import React, { useCallback, useEffect, useState } from 'react';
const WeatherLayoutSecondSectionT_02:  React.FC = () => {
  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);

  const fetchData = React.useCallback(async (lat: number, lon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${lat}&lon=${lon}`);
      if (res.ok) setData(await res.json());
    } catch {}
    finally { setLoading(false); }
  }, []);

  React.useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => { fetchData(pos.coords.latitude, pos.coords.longitude); },
      () => { fetchData(40.7128, -74.006); },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchData]);

  if (loading) return <div className="w-full py-8 text-center text-slate-400">Loading conditions…</div>;

  const windDeg = typeof data?.wind_deg === 'number' ? data.wind_deg : 0;
  const uvVal = typeof data?.uvi === 'number' ? data.uvi : 0;
  const uvLabel = uvVal >= 11 ? 'Extreme' : uvVal >= 8 ? 'Very High' : uvVal >= 6 ? 'High' : uvVal >= 3 ? 'Moderate' : 'Low';
  const uvColor = uvVal >= 11 ? '#7c3aed' : uvVal >= 8 ? '#ef4444' : uvVal >= 6 ? '#f97316' : uvVal >= 3 ? '#eab308' : '#22c55e';
  const aqiVal = typeof data?.aqi === 'number' ? data.aqi : 0;
  const aqiLabel = aqiVal <= 50 ? 'Good' : aqiVal <= 100 ? 'Moderate' : aqiVal <= 150 ? 'Unhealthy (SG)' : aqiVal <= 200 ? 'Unhealthy' : aqiVal <= 300 ? 'Very Unhealthy' : 'Hazardous';
  const aqiColor = aqiVal <= 50 ? '#22c55e' : aqiVal <= 100 ? '#eab308' : aqiVal <= 150 ? '#f97316' : aqiVal <= 200 ? '#ef4444' : aqiVal <= 300 ? '#a855f7' : '#7c3aed';
  const aqiAdvice = aqiVal <= 50 ? 'Air quality is satisfactory for everyone.' : aqiVal <= 100 ? 'Unusually sensitive people should consider limiting prolonged exertion.' : aqiVal <= 150 ? 'Sensitive groups may experience health effects.' : 'Everyone may experience health effects.';
  const pressureTrend = data?.pressure_trend || 'steady';
  const trendArrow = pressureTrend === 'rising' ? '↑' : pressureTrend === 'falling' ? '↓' : '→';
  const trendColor = pressureTrend === 'rising' ? '#22c55e' : pressureTrend === 'falling' ? '#ef4444' : '#94a3b8';
  const pollenTree = data?.pollen_tree ?? 0;
  const pollenGrass = data?.pollen_grass ?? 0;
  const pollenRagweed = data?.pollen_ragweed ?? 0;
  const totalPollen = pollenTree + pollenGrass + pollenRagweed;
  const allergyRisk = totalPollen > 15 ? 'High' : totalPollen > 5 ? 'Moderate' : 'Low';
  const allergyColor = totalPollen > 15 ? '#ef4444' : totalPollen > 5 ? '#eab308' : '#22c55e';
  const precipChance = typeof data?.precip_chance === 'number' ? Math.round(data.precip_chance) : 0;
  const precipAmount = typeof data?.precip_amount === 'number' ? data.precip_amount.toFixed(2) : '0.00';

  const compassDir = (deg: number) => {
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  const cardClass = "bg-slate-800/60 border border-slate-700/50 rounded-xl p-4 flex flex-col gap-2";

  return (
    <div className="w-full px-4 py-6">
      <h2 className="text-lg font-semibold text-white mb-4">Today's Details</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">

        {/* Card 1: Wind */}
        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Wind</span>
            <svg width="48" height="48" viewBox="0 0 48 48" className="opacity-80">
              <circle cx="24" cy="24" r="22" fill="none" stroke="#334155" strokeWidth="2" />
              <g transform={`rotate(${windDeg}, 24, 24)`} style={{transition:'transform 0.6s ease'}}>
                <polygon points="24,4 20,18 24,14 28,18" fill="#3b82f6" />
                <polygon points="24,44 20,30 24,34 28,30" fill="#64748b" />
              </g>
              <text x="24" y="8" textAnchor="middle" fill="#94a3b8" fontSize="6">N</text>
              <text x="42" y="26" textAnchor="middle" fill="#94a3b8" fontSize="6">E</text>
              <text x="24" y="44" textAnchor="middle" fill="#94a3b8" fontSize="6">S</text>
              <text x="6" y="26" textAnchor="middle" fill="#94a3b8" fontSize="6">W</text>
            </svg>
          </div>
          <div className="text-2xl font-bold text-white">{typeof data?.wind_speed_mph === 'number' ? Math.round(data.wind_speed_mph) : '--'}<span className="text-sm font-normal text-slate-400 ml-1">mph</span></div>
          <div className="text-xs text-slate-300">{compassDir(windDeg)} · {Math.round(windDeg)}°</div>
          {typeof data?.wind_gust_mph === 'number' && data.wind_gust_mph > 0 && (
            <div className="text-xs text-blue-400">Gusts: {Math.round(data.wind_gust_mph)} mph</div>
          )}
        </div>

        {/* Card 2: Humidity & Dew Point */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Humidity</span>
          <div className="text-2xl font-bold text-white">{typeof data?.humidity === 'number' ? data.humidity : '--'}<span className="text-sm font-normal text-slate-400">%</span></div>
          <div className="w-full bg-slate-700 rounded-full h-2 mt-1">
            <div className="h-2 rounded-full transition-all duration-500" style={{width:`${typeof data?.humidity === 'number' ? data.humidity : 0}%`, background:'linear-gradient(90deg,#3b82f6,#06b6d4)'}} />
          </div>
          <div className="text-xs text-slate-300 mt-1">Dew Point: {typeof data?.dew_point === 'number' ? Math.round(data.dew_point) : '--'}°F</div>
        </div>

        {/* Card 3: Pressure */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Pressure</span>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-bold text-white">{typeof data?.pressure === 'number' ? data.pressure.toFixed(2) : '--'}</span>
            <span className="text-sm text-slate-400 mb-0.5">inHg</span>
          </div>
          <div className="flex items-center gap-1 text-xs" style={{color: trendColor}}>
            <span className="text-base font-bold">{trendArrow}</span>
            <span className="capitalize">{pressureTrend}</span>
          </div>
        </div>

        {/* Card 4: UV Index */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">UV Index</span>
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12">
              <svg viewBox="0 0 36 36" className="w-12 h-12 -rotate-90">
                <path d="M18 2.5a15.5 15.5 0 1 1 0 31a15.5 15.5 0 1 1 0-31" fill="none" stroke="#334155" strokeWidth="3" />
                <path d="M18 2.5a15.5 15.5 0 1 1 0 31a15.5 15.5 0 1 1 0-31" fill="none" stroke={uvColor} strokeWidth="3" strokeDasharray={`${Math.min(uvVal / 11 * 97.4, 97.4)} 97.4`} strokeLinecap="round" />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white">{uvVal}</span>
            </div>
            <div>
              <div className="text-sm font-semibold" style={{color: uvColor}}>{uvLabel}</div>
              <div className="text-xs text-slate-400">Exposure risk</div>
            </div>
          </div>
        </div>

        {/* Card 5: Visibility */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Visibility</span>
          <div className="text-2xl font-bold text-white">{typeof data?.visibility === 'number' ? data.visibility : '--'}<span className="text-sm font-normal text-slate-400 ml-1">mi</span></div>
          <div className="text-xs text-slate-400">{typeof data?.visibility === 'number' ? (data.visibility >= 10 ? 'Perfectly clear' : data.visibility >= 5 ? 'Good visibility' : data.visibility >= 1 ? 'Reduced visibility' : 'Very poor') : ''}</div>
        </div>

        {/* Card 6: Air Quality */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Air Quality</span>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold" style={{color: aqiColor}}>{aqiVal}</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{backgroundColor: aqiColor + '22', color: aqiColor}}>{aqiLabel}</span>
          </div>
          <div className="text-xs text-slate-400 leading-relaxed">{aqiAdvice}</div>
        </div>

        {/* Card 7: Pollen */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Pollen</span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{backgroundColor: allergyColor + '22', color: allergyColor}}>{allergyRisk} Allergy Risk</span>
          </div>
          <div className="space-y-1.5 mt-1">
            {[{label:'Tree', val:pollenTree, color:'#22c55e'},{label:'Grass', val:pollenGrass, color:'#eab308'},{label:'Ragweed', val:pollenRagweed, color:'#f97316'}].map(p => (
              <div key={p.label} className="flex items-center gap-2">
                <span className="text-xs text-slate-400 w-14">{p.label}</span>
                <div className="flex-1 bg-slate-700 rounded-full h-1.5">
                  <div className="h-1.5 rounded-full" style={{width:`${Math.min(p.val / 20 * 100, 100)}%`, backgroundColor: p.color}} />
                </div>
                <span className="text-xs text-slate-300 w-6 text-right">{typeof p.val === 'number' ? p.val : '--'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Card 8: Precipitation */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Precipitation</span>
          <div className="text-2xl font-bold text-white">{precipChance}<span className="text-sm font-normal text-slate-400">%</span></div>
          <div className="text-xs text-slate-300">Expected: {precipAmount} in</div>
          <div className="w-full bg-slate-700 rounded-full h-2 mt-1">
            <div className="h-2 rounded-full transition-all duration-500" style={{width:`${precipChance}%`, background:'linear-gradient(90deg,#3b82f6,#6366f1)'}} />
          </div>
        </div>

      </div>
    </div>
  );
};
export default WeatherLayoutSecondSectionT_02;