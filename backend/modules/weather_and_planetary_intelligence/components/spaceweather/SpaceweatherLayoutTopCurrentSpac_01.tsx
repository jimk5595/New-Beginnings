import React, { useCallback, useEffect, useState } from 'react';



const SpaceweatherLayoutTopCurrentSpac_01:  React.FC = () => {
  const [spaceData, setSpaceData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchSpaceWeather = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSpaceData(data);
    } catch (e: any) {
      setError(e.message || 'Failed to fetch space weather data');
      setSpaceData({});
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSpaceWeather();
    const timeout = setTimeout(() => {
      if (loading) {
        setError('Request timed out — data may be temporarily unavailable.');
        setLoading(false);
      }
    }, 10000);
    const interval = setInterval(fetchSpaceWeather, 300000);
    return () => { clearTimeout(timeout); clearInterval(interval); };
  }, [fetchSpaceWeather]);

  const getSeverityColor = (kp: number): string => {
    if (kp >= 8) return '#ef4444';
    if (kp >= 6) return '#f97316';
    if (kp >= 4) return '#eab308';
    if (kp >= 2) return '#22c55e';
    return '#3b82f6';
  };

  const getSeverityLabel = (kp: number): string => {
    if (kp >= 8) return 'Extreme Storm';
    if (kp >= 7) return 'Severe Storm';
    if (kp >= 6) return 'Moderate Storm';
    if (kp >= 4) return 'Active';
    if (kp >= 2) return 'Unsettled';
    return 'Quiet';
  };

  const getAuroraVisibility = (kp: number): number => {
    return Math.round(66.5 - (kp * 2.8));
  };

  const auroraLat = typeof spaceData?.aurora_oval_lat === 'number' ? spaceData.aurora_oval_lat : getAuroraVisibility(spaceData?.kp_index ?? 0);

  const formatBz = (val: any) => {
    if (typeof val === 'number') return `${val.toFixed(2)} nT`;
    return 'N/A';
  };

  const formatSpeed = (val: any) => {
    if (typeof val === 'number' && val > 0) return `${Math.round(val)} km/s`;
    return 'Sensor Offline';
  };

  const formatDensity = (val: any) => {
    if (typeof val === 'number' && val > 0) return `${val.toFixed(2)} p/cm³`;
    return 'N/A';
  };

  const formatFlux = (val: any) => {
    if (typeof val === 'number' && val > 0) return `${val.toFixed(1)} sfu`;
    return 'N/A';
  };

  const flareCount = (cls: string) => {
    const flares = spaceData?.solar_flares_24h;
    if (flares && typeof flares === 'object') return flares[cls] ?? 0;
    return 0;
  };

  const bzValue = spaceData?.imf_bz;
  const isSouthwardBz = typeof bzValue === 'number' && bzValue < 0;

  if (loading && !spaceData) {
    return (
      <div className="w-full p-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-slate-400 text-sm animate-pulse">Acquiring space weather telemetry...</div>
        </div>
      </div>
    );
  }

  if (error && !spaceData) {
    return (
      <div className="w-full p-6">
        <div className="bg-slate-800/50 border border-red-500/30 rounded-lg p-6 text-center">
          <p className="text-red-400 text-sm mb-3">{error}</p>
          <button onClick={fetchSpaceWeather} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-md transition-colors">Retry</button>
        </div>
      </div>
    );
  }

  const kpIndex = typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : 0;
  const solarWindSpeed = spaceData?.solar_wind_speed;
  const plasmaDensity = spaceData?.plasma_density;
  const imfBt = spaceData?.imf_bt;
  const radioFlux = spaceData?.radio_flux_sfu;
  const cmeCount = typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : 0;

  return (
    <div className="w-full p-4 md:p-6 space-y-4">
      {/* Overall Status Banner */}
      <div className="rounded-xl border border-slate-700/50 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-5 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{background: `radial-gradient(circle at 80% 50%, ${getSeverityColor(kpIndex)}, transparent 60%)`}} />
        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-3 h-3 rounded-full animate-pulse" style={{backgroundColor: getSeverityColor(kpIndex)}} />
              <h2 className="text-lg font-semibold text-white">Space Weather Status</h2>
            </div>
            <p className="text-sm text-slate-400">
              Current condition: <span className="font-medium" style={{color: getSeverityColor(kpIndex)}}>{getSeverityLabel(kpIndex)}</span>
              {spaceData?.timestamp && <span className="ml-3 text-xs text-slate-500">Updated: {spaceData.timestamp}</span>}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500 uppercase tracking-wider">Kp Index</div>
              <div className="text-3xl font-bold" style={{color: getSeverityColor(kpIndex)}}>{kpIndex.toFixed(1)}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 uppercase tracking-wider">Aurora Visible Below</div>
              <div className="text-xl font-semibold text-purple-400">{auroraLat}°N</div>
            </div>
          </div>
        </div>
      </div>

      {/* Kp Index Scale Bar */}
      <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-slate-400 uppercase tracking-wider">Planetary K-Index Scale</span>
          <span className="text-xs font-mono text-slate-500">0 – 9</span>
        </div>
        <div className="relative h-6 rounded-full overflow-hidden bg-slate-700">
          <div className="absolute inset-0 flex">
            {[0,1,2,3,4,5,6,7,8,9].map(i => {
              const colors = ['#3b82f6','#3b82f6','#22c55e','#22c55e','#eab308','#eab308','#f97316','#ef4444','#ef4444','#ef4444'];
              return <div key={i} className="flex-1 opacity-30" style={{backgroundColor: colors[i]}} />;
            })}
          </div>
          <div
            className="absolute top-0 h-full w-1 bg-white rounded-full shadow-lg transition-all duration-500"
            style={{left: `${Math.min(kpIndex / 9 * 100, 100)}%`, transform: 'translateX(-50%)'}}
          />
          <div
            className="absolute top-0 h-full transition-all duration-500 rounded-full"
            style={{width: `${Math.min(kpIndex / 9 * 100, 100)}%`, backgroundColor: getSeverityColor(kpIndex), opacity: 0.5}}
          />
        </div>
        <div className="flex justify-between mt-1 px-1">
          <span className="text-[10px] text-slate-500">Quiet</span>
          <span className="text-[10px] text-yellow-500">Active</span>
          <span className="text-[10px] text-orange-400">Storm</span>
          <span className="text-[10px] text-red-400">Extreme</span>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Solar Wind Speed */}
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Solar Wind</span>
          </div>
          <div className={`text-lg font-bold ${(typeof solarWindSpeed === 'number' && solarWindSpeed > 0) ? 'text-cyan-300' : 'text-yellow-500'}`}>
            {formatSpeed(solarWindSpeed)}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {(typeof solarWindSpeed === 'number' && solarWindSpeed > 0) ? 'Nominal range: 300–900' : 'Awaiting sensor data'}
          </div>
        </div>

        {/* Plasma Density */}
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" strokeWidth={2} /><path strokeWidth={2} d="M12 1v2m0 18v2m-9-11h2m18 0h2" /></svg>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Plasma Density</span>
          </div>
          <div className="text-lg font-bold text-blue-300">{formatDensity(plasmaDensity)}</div>
          <div className="text-[10px] text-slate-500 mt-1">Particles per cm³</div>
        </div>

        {/* IMF Bz */}
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeWidth={2} d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 4v6l4 2" /></svg>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">IMF Bz</span>
          </div>
          <div className={`text-lg font-bold ${isSouthwardBz ? 'text-red-400' : 'text-emerald-400'}`}>{formatBz(bzValue)}</div>
          <div className="text-[10px] mt-1">
            {isSouthwardBz ? <span className="text-red-400">⚠ Southward — geoeffective</span> : <span className="text-emerald-400">Northward — stable</span>}
          </div>
        </div>

        {/* IMF Total Field Bt */}
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.1-1.2 2-2.5 2S4 20.1 4 19s1.2-2 2.5-2 2.5.9 2.5 2zm12-3c0 1.1-1.2 2-2.5 2s-2.5-.9-2.5-2 1.2-2 2.5-2 2.5.9 2.5 2z" /></svg>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">IMF Bt</span>
          </div>
          <div className="text-lg font-bold text-indigo-300">{typeof imfBt === 'number' ? `${imfBt.toFixed(1)} nT` : 'N/A'}</div>
          <div className="text-[10px] text-slate-500 mt-1">Total field magnitude</div>
        </div>

        {/* Radio Flux F10.7 */}
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" strokeWidth={2} /><path strokeWidth={2} d="M12 1v2m0 18v2m-9-11h2m18 0h2m-4.2-7.8l-1.4 1.4M6.6 17.4l-1.4 1.4m0-13.6l1.4 1.4m10.8 10.8l1.4 1.4" /></svg>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Radio Flux</span>
          </div>
          <div className="text-lg font-bold text-amber-300">{formatFlux(radioFlux)}</div>
          <div className="text-[10px] text-slate-500 mt-1">10.7 cm solar flux</div>
        </div>

        {/* CME Count */}
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-4 h-4 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeWidth={2} d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9-4.03-9-9-9zm0 13a4 4 0 100-8 4 4 0 000 8z" /></svg>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">CMEs (7d)</span>
          </div>
          <div className="text-lg font-bold text-rose-300">{cmeCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">
            {typeof spaceData?.cme_latest_speed === 'number' ? `Latest: ${Math.round(spaceData.cme_latest_speed)} km/s` : 'No recent speed data'}
          </div>
        </div>
      </div>

      {/* Solar Flare Activity + Aurora Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Solar Flares 24h */}
        <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-400 uppercase tracking-wider">Solar Flares (24h)</span>
            <span className="text-[10px] text-slate-500">X-ray classification</span>
          </div>
          <div className="flex items-end gap-4">
            <div className="flex-1 text-center">
              <div className="text-2xl font-bold text-red-400">{flareCount('X')}</div>
              <div className="text-[10px] text-slate-500 mt-1 uppercase">X-Class</div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div className="h-full rounded-full bg-red-500 transition-all" style={{width: `${Math.min(flareCount('X') * 20, 100)}%`}} />
              </div>
            </div>
            <div className="flex-1 text-center">
              <div className="text-2xl font-bold text-orange-400">{flareCount('M')}</div>
              <div className="text-[10px] text-slate-500 mt-1 uppercase">M-Class</div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div className="h-full rounded-full bg-orange-500 transition-all" style={{width: `${Math.min(flareCount('M') * 10, 100)}%`}} />
              </div>
            </div>
            <div className="flex-1 text-center">
              <div className="text-2xl font-bold text-yellow-400">{flareCount('C')}</div>
              <div className="text-[10px] text-slate-500 mt-1 uppercase">C-Class</div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div className="h-full rounded-full bg-yellow-500 transition-all" style={{width: `${Math.min(flareCount('C') * 5, 100)}%`}} />
              </div>
            </div>
          </div>
        </div>

        {/* Aurora Activity */}
        <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-400 uppercase tracking-wider">Aurora Oval Visibility</span>
            <span className="text-[10px] text-slate-500">Southernmost latitude</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 flex-shrink-0">
              <svg viewBox="0 0 80 80" className="w-full h-full">
                <circle cx="40" cy="40" r="35" fill="none" stroke="#1e293b" strokeWidth="6" />
                <circle
                  cx="40" cy="40" r="35"
                  fill="none"
                  stroke={kpIndex >= 6 ? '#ef4444' : kpIndex >= 4 ? '#f97316' : '#8b5cf6'}
                  strokeWidth="6"
                  strokeDasharray={`${(kpIndex / 9) * 220} 220`}
                  strokeLinecap="round"
                  transform="rotate(-90 40 40)"
                  className="transition-all duration-700"
                />
                <text x="40" y="38" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold">{auroraLat}°</text>
                <text x="40" y="50" textAnchor="middle" fill="#94a3b8" fontSize="8">N lat</text>
              </svg>
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Visibility Level</span>
                <span className="font-medium" style={{color: kpIndex >= 6 ? '#ef4444' : kpIndex >= 4 ? '#f97316' : '#8b5cf6'}}>
                  {kpIndex >= 7 ? 'Mid-Latitude' : kpIndex >= 5 ? 'Northern States' : kpIndex >= 3 ? 'Canada/Nordics' : 'Polar Only'}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Oval Compression</span>
                <span className="text-slate-300">{kpIndex >= 5 ? 'Significant' : kpIndex >= 3 ? 'Moderate' : 'Minimal'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Best Viewing</span>
                <span className="text-slate-300">{auroraLat <= 50 ? 'Yes — visible now' : auroraLat <= 55 ? 'Marginal' : 'Too far north'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Persona Analysis Panel */}
      {spaceData?.persona_analysis && (
        <div className="rounded-xl border border-slate-700/50 bg-slate-800/30 p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2 h-2 rounded-full bg-blue-500" />
            <span className="text-xs text-slate-400 uppercase tracking-wider">Julian Rourke — Geomagnetic Analysis</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{spaceData.persona_analysis}</p>
        </div>
      )}

      {/* Data Quality Footer */}
      <div className="flex items-center justify-between text-[10px] text-slate-600 pt-2 border-t border-slate-800">
        <span>Source: NOAA SWPC · DSCOVR/L1 Satellite</span>
        <span>
          {spaceData?.data_quality === 'sensor_error' ? (
            <span className="text-yellow-500">⚠ Partial sensor error — some values may be unreliable</span>
          ) : (
            'All sensors nominal'
          )}
        </span>
      </div>
    </div>
  );
};
export default SpaceweatherLayoutTopCurrentSpac_01;