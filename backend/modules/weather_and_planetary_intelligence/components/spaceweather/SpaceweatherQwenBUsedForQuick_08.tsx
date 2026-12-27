import React, { useCallback, useEffect, useRef, useState } from 'react';



const SpaceweatherQwenBUsedForQuick_08:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const markerLayerRef = useRef<any>(null);

  const fetchSpaceWeather = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current', { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        setSpaceData(data);
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      } else {
        setError(`Service returned ${res.status}`);
      }
    } catch (e: any) {
      if (e.name === 'AbortError') setError('Request timed out after 10 seconds');
      else setError(e.message || 'Failed to fetch space weather data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpaceWeather();
    const interval = setInterval(fetchSpaceWeather, 300000);
    return () => clearInterval(interval);
  }, [fetchSpaceWeather]);

  const generateAIAnalysis = async () => {
    setAiLoading(true);
    try {
      if (res.ok) {
        setAiAnalysis(data.analysis || 'Analysis unavailable');
      } else {
        setAiAnalysis('Analysis service temporarily unavailable');
      }
    } catch {
      setAiAnalysis('Connection error — unable to reach analysis service');
    } finally {
      setAiLoading(false);
    }
  };

  const getKpLevel = (kp: number): { label: string; color: string } => {
    if (typeof kp !== 'number' || kp === 0) return { label: 'Unknown', color: '#64748b' };
    if (kp >= 8) return { label: 'Severe Storm', color: '#ef4444' };
    if (kp >= 7) return { label: 'Strong Storm', color: '#f97316' };
    if (kp >= 6) return { label: 'Moderate Storm', color: '#eab308' };
    if (kp >= 5) return { label: 'Active', color: '#22c55e' };
    if (kp >= 4) return { label: 'Unsettled', color: '#3b82f6' };
    return { label: 'Quiet', color: '#6366f1' };
  };

  const getBzStatus = (bz: number): { label: string; color: string } => {
    if (typeof bz !== 'number') return { label: 'Unknown', color: '#64748b' };
    if (bz < -10) return { label: 'Strong Southward', color: '#ef4444' };
    if (bz < -5) return { label: 'Southward', color: '#f97316' };
    if (bz < 0) return { label: 'Slightly South', color: '#eab308' };
    return { label: 'Northward', color: '#22c55e' };
  };

  const renderSensorValue = (value: any, unit: string, decimals: number = 1) => {
    if (value === null || value === undefined) return <span className="text-slate-500 text-sm">Awaiting telemetry</span>;
    if (typeof value === 'number') return <span>{value.toFixed(decimals)}{unit}</span>;
    return <span className="text-slate-500 text-sm">{String(value)}</span>;
  };

  const auroraOvalLat = typeof spaceData?.aurora_oval_lat === 'number' ? spaceData.aurora_oval_lat : null;
  const kpIndex = typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : null;
  const solarWindSpeed = typeof spaceData?.solar_wind_speed === 'number' ? spaceData.solar_wind_speed : null;
  const plasmaDensity = typeof spaceData?.plasma_density === 'number' ? spaceData.plasma_density : null;
  const imfBz = typeof spaceData?.imf_bz === 'number' ? spaceData.imf_bz : null;
  const radioFlux = typeof spaceData?.radio_flux_sfu === 'number' ? spaceData.radio_flux_sfu : null;
  const flares = spaceData?.solar_flares_24h || { X: 0, M: 0, C: 0 };
  const cmeCount = typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : 0;

  const kpLevel = getKpLevel(kpIndex ?? 0);
  const bzStatus = getBzStatus(imfBz ?? 0);

  return (
    <div className="flex flex-col w-full min-h-screen bg-slate-950 text-white" style={{ overflowY: 'auto' }}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <svg className="w-5 h-5 text-yellow-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 4.22l1.42-1.42"/></svg>
            Space Weather Intelligence
          </h2>
          <p className="text-xs text-slate-400 mt-1">Real-time geomagnetic, solar wind, and ionospheric monitoring</p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && <span className="text-xs text-slate-500">Updated: {lastUpdated}</span>}
          <button onClick={fetchSpaceWeather} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs font-medium transition-colors">
            Refresh
          </button>
        </div>
      </div>

      {/* Loading / Error States */}
      {loading && !spaceData && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center">
            <div className="animate-spin w-8 h-8 border-2 border-yellow-400 border-t-transparent rounded-full mx-auto mb-3"></div>
            <p className="text-slate-400 text-sm">Acquiring space weather telemetry...</p>
          </div>
        </div>
      )}
      {error && !spaceData && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-md">
            <p className="text-red-400 text-sm mb-3">{error}</p>
            <button onClick={fetchSpaceWeather} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm font-medium">Retry</button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {spaceData && (
        <div className="p-4 space-y-4">
          {/* Geomagnetic Activity Summary */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">Geomagnetic Conditions</h3>
              <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: kpLevel.color + '22', color: kpLevel.color, border: `1px solid ${kpLevel.color}44` }}>
                Kp {kpIndex !== null ? kpIndex.toFixed(1) : '--'} · {kpLevel.label}
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {/* Kp Index */}
              <div className="bg-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Planetary K-Index</p>
                <p className="text-2xl font-bold" style={{ color: kpLevel.color }}>{kpIndex !== null ? kpIndex.toFixed(1) : '--'}</p>
                <p className="text-[10px] text-slate-400 mt-1">{kpLevel.label}</p>
              </div>
              {/* Solar Wind Speed */}
              <div className="bg-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Solar Wind Speed</p>
                <p className="text-2xl font-bold text-cyan-400">{solarWindSpeed !== null ? solarWindSpeed.toFixed(0) : '--'}</p>
                <p className="text-[10px] text-slate-400 mt-1">km/s</p>
              </div>
              {/* Plasma Density */}
              <div className="bg-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Plasma Density</p>
                <p className="text-2xl font-bold text-green-400">{plasmaDensity !== null ? plasmaDensity.toFixed(1) : '--'}</p>
                <p className="text-[10px] text-slate-400 mt-1">n/cc</p>
              </div>
              {/* IMF Bz */}
              <div className="bg-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">IMF Bz</p>
                <p className="text-2xl font-bold" style={{ color: bzStatus.color }}>{imfBz !== null ? imfBz.toFixed(1) : '--'}</p>
                <p className="text-[10px] text-slate-400 mt-1">nT · {bzStatus.label}</p>
              </div>
              {/* Radio Flux */}
              <div className="bg-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Radio Flux F10.7</p>
                <p className="text-2xl font-bold text-orange-400">{radioFlux !== null ? radioFlux.toFixed(0) : '--'}</p>
                <p className="text-[10px] text-slate-400 mt-1">sfu</p>
              </div>
              {/* Aurora Oval */}
              <div className="bg-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Aurora Boundary</p>
                <p className="text-2xl font-bold text-purple-400">{auroraOvalLat !== null ? `${auroraOvalLat.toFixed(1)}°` : '--'}</p>
                <p className="text-[10px] text-slate-400 mt-1">Southernmost lat</p>
              </div>
            </div>
          </div>

          {/* Solar Activity Panel */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Solar Flares */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Solar Flares (24h)</h3>
              <div className="flex items-center gap-4">
                <div className="flex-1 text-center">
                  <div className="w-12 h-12 rounded-full bg-red-500/20 border-2 border-red-500 flex items-center justify-center mx-auto mb-1">
                    <span className="text-lg font-bold text-red-400">{flares.X || 0}</span>
                  </div>
                  <p className="text-[10px] text-slate-400">X-Class</p>
                </div>
                <div className="flex-1 text-center">
                  <div className="w-12 h-12 rounded-full bg-orange-500/20 border-2 border-orange-500 flex items-center justify-center mx-auto mb-1">
                    <span className="text-lg font-bold text-orange-400">{flares.M || 0}</span>
                  </div>
                  <p className="text-[10px] text-slate-400">M-Class</p>
                </div>
                <div className="flex-1 text-center">
                  <div className="w-12 h-12 rounded-full bg-yellow-500/20 border-2 border-yellow-500 flex items-center justify-center mx-auto mb-1">
                    <span className="text-lg font-bold text-yellow-400">{flares.C || 0}</span>
                  </div>
                  <p className="text-[10px] text-slate-400">C-Class</p>
                </div>
              </div>
              {(flares.X > 0 || flares.M > 0) && (
                <div className="mt-3 px-2 py-1 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-300">
                  ⚠️ Elevated flare activity — R-scale events possible
                </div>
              )}
            </div>

            {/* CME Activity */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Coronal Mass Ejections (7d)</h3>
              <div className="text-center">
                <p className="text-4xl font-bold text-blue-400">{cmeCount}</p>
                <p className="text-xs text-slate-400 mt-1">Detected Events</p>
                {typeof spaceData?.cme_latest_speed === 'number' && (
                  <p className="text-xs text-slate-300 mt-2">Latest speed: {spaceData.cme_latest_speed.toFixed(0)} km/s</p>
                )}
              </div>
              {cmeCount > 0 && (
                <div className="mt-3 px-2 py-1 bg-blue-500/10 border border-blue-500/30 rounded text-xs text-blue-300">
                  🌊 CME activity may cause geomagnetic disturbance
                </div>
              )}
            </div>

            {/* Earth Impact Assessment */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Earth Impact Assessment</h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">HF Radio</span>
                  <span className={`text-xs font-medium ${(kpIndex ?? 0) >= 5 ? 'text-red-400' : (kpIndex ?? 0) >= 4 ? 'text-yellow-400' : 'text-green-400'}`}>
                    {(kpIndex ?? 0) >= 5 ? 'Degraded' : (kpIndex ?? 0) >= 4 ? 'Fair' : 'Normal'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">GPS Accuracy</span>
                  <span className={`text-xs font-medium ${(kpIndex ?? 0) >= 6 ? 'text-red-400' : (kpIndex ?? 0) >= 4 ? 'text-yellow-400' : 'text-green-400'}`}>
                    {(kpIndex ?? 0) >= 6 ? 'Degraded' : (kpIndex ?? 0) >= 4 ? 'Minor' : 'Normal'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Power Grid Risk</span>
                  <span className={`text-xs font-medium ${(imfBz ?? 0) < -10 ? 'text-red-400' : (imfBz ?? 0) < -5 ? 'text-yellow-400' : 'text-green-400'}`}>
                    {(imfBz ?? 0) < -10 ? 'High' : (imfBz ?? 0) < -5 ? 'Moderate' : 'Low'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Satellite Drag</span>
                  <span className={`text-xs font-medium ${(solarWindSpeed ?? 0) > 600 ? 'text-red-400' : (solarWindSpeed ?? 0) > 450 ? 'text-yellow-400' : 'text-green-400'}`}>
                    {(solarWindSpeed ?? 0) > 600 ? 'Elevated' : (solarWindSpeed ?? 0) > 450 ? 'Nominal' : 'Normal'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Aurora Visibility</span>
                  <span className="text-xs font-medium text-purple-400">
                    {auroraOvalLat !== null ? `Below ${auroraOvalLat.toFixed(0)}°N` : 'Unknown'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Aurora Oval Map */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide mb-3">Global Auroral Visibility</h3>
            <div ref={mapRef} style={{ height: '400px', width: '100%', maxHeight: '70vh' }} className="rounded-lg overflow-hidden bg-slate-800">
              {!mapRef.current && <div className="flex items-center justify-center h-full text-slate-500 text-sm">Initializing aurora map...</div>}
            </div>
            {auroraOvalLat !== null && (
              <div className="mt-2 flex items-center gap-4 text-xs text-slate-400">
                <span>Aurora oval boundary: {auroraOvalLat.toFixed(1)}°N magnetic latitude</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: auroraOvalLat < 55 ? '#ef4444' : auroraOvalLat < 60 ? '#f97316' : '#8b5cf6' }}></span> Visibility zone</span>
              </div>
            )}
          </div>

          {/* AI Analysis Panel */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">AI Space Weather Analysis</h3>
              <button
                onClick={generateAIAnalysis}
                disabled={aiLoading}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded text-xs font-medium transition-colors flex items-center gap-1"
              >
                {aiLoading ? (
                  <>
                    <div className="animate-spin w-3 h-3 border border-white border-t-transparent rounded-full"></div>
                    Analyzing...
                  </>
                ) : (
                  <>
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                    Generate Analysis (Qwen 14B)
                  </>
                )}
              </button>
            </div>
            {aiAnalysis ? (
              <div className="bg-slate-800 rounded-lg p-4 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">
                {aiAnalysis}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">Click "Generate Analysis" for AI-powered multi-source space weather synthesis using Qwen 14B complex pattern analysis.</p>
            )}
          </div>

          {/* Data Source Attribution */}
          <div className="text-[10px] text-slate-600 text-center pb-4">
            Data sources: NOAA SWPC · NASA DONKI · Open-Meteo · Live telemetry refreshed every 5 minutes
          </div>
        </div>
      )}
    </div>
  );
};
export default SpaceweatherQwenBUsedForQuick_08;