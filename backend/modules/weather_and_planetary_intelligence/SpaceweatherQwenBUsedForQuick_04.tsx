import React, { useCallback, useEffect, useState } from 'react';
const SpaceweatherQwenBUsedForQuick_04:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSpaceData = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSpaceData(data);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to fetch space weather data');
      setSpaceData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpaceData();
    const interval = setInterval(fetchSpaceData, 300000);
    return () => clearInterval(interval);
  }, [fetchSpaceData]);

  useEffect(() => {
    if (spaceData && Object.keys(spaceData).length > 0) {
      generateQuickAnalysis();
    }
  }, [spaceData]);

  const generateQuickAnalysis = async () => {
    if (!spaceData) return;
    setAiLoading(true);
    try {
      const prompt = `Analyze current space weather conditions. Kp Index: ${spaceData.kp_index ?? 'N/A'}, Solar Wind Speed: ${spaceData.solar_wind_speed ?? 'N/A'} km/s, Plasma Density: ${spaceData.solar_wind_density ?? 'N/A'} n/cc, IMF Bz: ${spaceData.imf_bz ?? 'N/A'} nT, Radio Flux: ${spaceData.radio_flux_sfu ?? 'N/A'} sfu. Provide a brief summary of geomagnetic activity level and any notable conditions.`;
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, model: 'qwen7b', system_instruction: 'You are Julian Rourke, space weather analyst. Provide concise, factual analysis.' })
      });
      if (res.ok) {
        const data = await res.json();
        setAiAnalysis(data.response || data.text || 'Analysis unavailable');
      } else {
        setAiAnalysis('Quick analysis service temporarily unavailable.');
      }
    } catch {
      setAiAnalysis('Quick analysis service temporarily unavailable.');
    } finally {
      setAiLoading(false);
    }
  };

  const getKpLevel = (kp: number): { label: string; color: string } => {
    if (kp <= 3) return { label: 'Quiet', color: '#22c55e' };
    if (kp <= 4) return { label: 'Unsettled', color: '#eab308' };
    if (kp <= 5) return { label: 'Active', color: '#f97316' };
    if (kp <= 6) return { label: 'Minor Storm', color: '#ef4444' };
    if (kp <= 7) return { label: 'Moderate Storm', color: '#dc2626' };
    if (kp <= 8) return { label: 'Strong Storm', color: '#991b1b' };
    return { label: 'Severe Storm', color: '#7f1d1d' };
  };

  const getSolarWindStatus = (speed: number | null): { label: string; color: string } => {
    if (speed === null || speed === undefined) return { label: 'Sensor Offline', color: '#6b7280' };
    if (speed < 300) return { label: 'Slow Wind', color: '#22c55e' };
    if (speed < 500) return { label: 'Normal', color: '#3b82f6' };
    if (speed < 700) return { label: 'High Speed Stream', color: '#f97316' };
    return { label: 'Extreme Stream', color: '#ef4444' };
  };

  const getBzStatus = (bz: number | null): { label: string; color: string } => {
    if (bz === null || bz === undefined) return { label: 'No Data', color: '#6b7280' };
    if (bz < -10) return { label: 'Strong Southward', color: '#ef4444' };
    if (bz < -5) return { label: 'Southward', color: '#f97316' };
    if (bz < 0) return { label: 'Slightly South', color: '#eab308' };
    return { label: 'Northward', color: '#22c55e' };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-slate-400 text-sm animate-pulse">Loading space weather telemetry...</div>
      </div>
    );
  }

  const kpIndex = typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : null;
  const solarWindSpeed = typeof spaceData?.solar_wind_speed === 'number' ? spaceData.solar_wind_speed : null;
  const plasmaDensity = typeof spaceData?.solar_wind_density === 'number' ? spaceData.solar_wind_density : null;
  const imfBz = typeof spaceData?.imf_bz === 'number' ? spaceData.imf_bz : null;
  const radioFlux = typeof spaceData?.radio_flux_sfu === 'number' ? spaceData.radio_flux_sfu : null;
  const auroraLat = typeof spaceData?.aurora_oval_lat === 'number' ? spaceData.aurora_oval_lat : null;
  const flares = spaceData?.solar_flares_24h || {};
  const cmeCount = typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : null;

  const kpLevel = kpIndex !== null ? getKpLevel(kpIndex) : { label: 'Unknown', color: '#6b7280' };
  const windStatus = getSolarWindStatus(solarWindSpeed);
  const bzStatus = getBzStatus(imfBz);

  return (
    <div className="w-full space-y-4">
      {error && (
        <div className="bg-red-900/30 border border-red-700 rounded-lg p-3 text-red-300 text-xs flex items-center gap-2">
          <span>⚠</span>
          <span>{error}</span>
          <button onClick={fetchSpaceData} className="ml-auto px-2 py-1 bg-red-800 rounded text-red-200 hover:bg-red-700 text-xs">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Kp Index</div>
          <div className="text-2xl font-bold" style={{ color: kpIndex !== null ? kpLevel.color : '#6b7280' }}>
            {kpIndex !== null ? kpIndex.toFixed(1) : '--'}
          </div>
          <div className="text-[10px] mt-1" style={{ color: kpIndex !== null ? kpLevel.color : '#6b7280' }}>
            {kpIndex !== null ? kpLevel.label : 'Awaiting Telemetry'}
          </div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Solar Wind</div>
          <div className="text-2xl font-bold text-blue-400">
            {solarWindSpeed !== null ? Math.round(solarWindSpeed) : '--'}
          </div>
          <div className="text-[10px] text-slate-400">km/s</div>
          <div className="text-[10px] mt-1" style={{ color: windStatus.color }}>{windStatus.label}</div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Plasma Density</div>
          <div className="text-2xl font-bold text-cyan-400">
            {plasmaDensity !== null ? plasmaDensity.toFixed(1) : '--'}
          </div>
          <div className="text-[10px] text-slate-400">n/cc</div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">IMF Bz</div>
          <div className="text-2xl font-bold" style={{ color: imfBz !== null ? bzStatus.color : '#6b7280' }}>
            {imfBz !== null ? imfBz.toFixed(1) : '--'}
          </div>
          <div className="text-[10px] text-slate-400">nT</div>
          <div className="text-[10px] mt-1" style={{ color: imfBz !== null ? bzStatus.color : '#6b7280' }}>
            {imfBz !== null ? bzStatus.label : 'No Data'}
          </div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Radio Flux</div>
          <div className="text-2xl font-bold text-amber-400">
            {radioFlux !== null ? Math.round(radioFlux) : '--'}
          </div>
          <div className="text-[10px] text-slate-400">sfu (F10.7)</div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Aurora Oval</div>
          <div className="text-2xl font-bold text-purple-400">
            {auroraLat !== null ? `${auroraLat.toFixed(1)}°` : '--'}
          </div>
          <div className="text-[10px] text-slate-400">Southernmost lat</div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">CMEs (7d)</div>
          <div className="text-2xl font-bold text-orange-400">
            {cmeCount !== null ? cmeCount : '--'}
          </div>
          <div className="text-[10px] text-slate-400">detected events</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
          <div className="text-xs uppercase tracking-wider text-slate-500 mb-2">Solar Flares (24h)</div>
          <div className="flex gap-4">
            <div className="text-center">
              <div className="text-xl font-bold text-red-400">{typeof flares.X === 'number' ? flares.X : 0}</div>
              <div className="text-[10px] text-slate-500">X-Class</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-orange-400">{typeof flares.M === 'number' ? flares.M : 0}</div>
              <div className="text-[10px] text-slate-500">M-Class</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-yellow-400">{typeof flares.C === 'number' ? flares.C : 0}</div>
              <div className="text-[10px] text-slate-500">C-Class</div>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
          <div className="text-xs uppercase tracking-wider text-slate-500 mb-2">Geomagnetic Status</div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400">Activity Level</span>
              <span className="text-xs font-medium px-2 py-0.5 rounded" style={{ backgroundColor: kpLevel.color + '30', color: kpLevel.color }}>
                {kpIndex !== null ? kpLevel.label : 'Unknown'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400">Bz Coupling</span>
              <span className="text-xs font-medium" style={{ color: bzStatus.color }}>
                {imfBz !== null ? bzStatus.label : 'No Data'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-400">Wind Regime</span>
              <span className="text-xs font-medium" style={{ color: windStatus.color }}>
                {windStatus.label}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
          <div className="text-xs uppercase tracking-wider text-slate-500 mb-2">Data Timestamp</div>
          <div className="text-sm text-slate-300">
            {spaceData?.timestamp ? new Date(spaceData.timestamp).toLocaleString() : 'No timestamp available'}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">NOAA SWPC Live Feed</div>
          <button
            onClick={fetchSpaceData}
            className="mt-3 w-full px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded text-xs text-slate-300 transition-colors"
          >
            Refresh Telemetry
          </button>
        </div>
      </div>

      <div className="bg-slate-800/40 rounded-lg border border-slate-700 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 bg-slate-800/60 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-300">AI Quick Analysis</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-900/50 text-indigo-300 border border-indigo-700/50">Qwen 7B</span>
          </div>
          <button
            onClick={generateQuickAnalysis}
            disabled={aiLoading}
            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:text-slate-500 rounded text-xs text-white transition-colors"
          >
            {aiLoading ? 'Analyzing...' : 'Run Quick Analysis'}
          </button>
        </div>
        <div className="p-4 min-h-[80px]">
          {aiLoading ? (
            <div className="flex items-center gap-2 text-slate-400 text-sm">
              <span className="animate-spin inline-block w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full"></span>
              Qwen 7B generating quick summary...
            </div>
          ) : aiAnalysis ? (
            <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{aiAnalysis}</div>
          ) : (
            <div className="text-sm text-slate-500 italic">Click "Run Quick Analysis" for a Qwen 7B-powered summary of current conditions.</div>
          )}
        </div>
      </div>

      {kpIndex !== null && (
        <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700">
          <div className="text-xs uppercase tracking-wider text-slate-500 mb-3">Kp Index Scale</div>
          <div className="flex gap-1 h-6 rounded overflow-hidden">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
              let color = '#22c55e';
              if (k >= 5) color = '#ef4444';
              else if (k >= 4) color = '#eab308';
              const isActive = kpIndex >= k && kpIndex < k + 1;
              return (
                <div
                  key={k}
                  className="flex-1 flex items-center justify-center text-[10px] font-medium relative"
                  style={{ backgroundColor: isActive ? color : color + '30', color: isActive ? '#fff' : color }}
                >
                  {k}
                </div>
              );
            })}
          </div>
          <div className="flex justify-between mt-1 text-[10px] text-slate-500">
            <span>Quiet</span>
            <span>Active</span>
            <span>Storm</span>
          </div>
        </div>
      )}
    </div>
  );
};
export default SpaceweatherQwenBUsedForQuick_04;