import React, { useCallback, useEffect, useState } from 'react';
const SpaceweatherQwenIsNeverAChat_01:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const fetchSpaceWeather = React.useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSpaceData(data);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (e: any) {
      setError(e.message || 'Failed to fetch space weather data');
      setSpaceData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpaceWeather();
    const interval = setInterval(fetchSpaceWeather, 300000);
    return () => clearInterval(interval);
  }, [fetchSpaceWeather]);

  const triggerAIAnalysis = async () => {
    setAiLoading(true);
    setAiAnalysis(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/ai-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: spaceData })
      });
      if (res.ok) {
        const data = await res.json();
        setAiAnalysis(data.analysis || data.text || 'No analysis returned');
      } else {
        setAiAnalysis('AI analysis unavailable — service temporarily offline.');
      }
    } catch {
      setAiAnalysis('AI analysis unavailable — network error.');
    } finally {
      setAiLoading(false);
    }
  };

  const kpIndex = typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : null;
  const solarWindSpeed = typeof spaceData?.solar_wind_speed === 'number' ? spaceData.solar_wind_speed : null;
  const plasmaDensity = typeof spaceData?.plasma_density === 'number' ? spaceData.plasma_density : null;
  const bzGsm = typeof spaceData?.bz_gsm === 'number' ? spaceData.bz_gsm : null;
  const radioFlux = typeof spaceData?.radio_flux_sfu === 'number' ? spaceData.radio_flux_sfu : null;
  const auroraOvalLat = typeof spaceData?.aurora_oval_lat === 'number' ? spaceData.aurora_oval_lat : null;
  const flares = spaceData?.solar_flares_24h || { X: 0, M: 0, C: 0 };
  const cmeCount = typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : null;

  const getKpLevel = (kp: number | null): { label: string; color: string; bg: string } => {
    if (kp === null) return { label: 'Sensor Offline', color: '#6b7280', bg: '#374151' };
    if (kp >= 8) return { label: 'Severe Storm', color: '#ef4444', bg: '#450a0a' };
    if (kp >= 7) return { label: 'Moderate Storm', color: '#f97316', bg: '#431407' };
    if (kp >= 5) return { label: 'Active Storm', color: '#eab308', bg: '#422006' };
    if (kp >= 4) return { label: 'Unsettled', color: '#84cc16', bg: '#1a2e05' };
    return { label: 'Quiet', color: '#22c55e', bg: '#052e16' };
  };

  const getBzStatus = (bz: number | null): { label: string; color: string } => {
    if (bz === null) return { label: 'N/A', color: '#6b7280' };
    if (bz < -10) return { label: 'Strong Southward', color: '#ef4444' };
    if (bz < -5) return { label: 'Southward', color: '#f97316' };
    if (bz < 0) return { label: 'Slightly South', color: '#eab308' };
    return { label: 'Northward', color: '#22c55e' };
  };

  const kpStatus = getKpLevel(kpIndex);
  const bzStatus = getBzStatus(bzGsm);

  const TelemetryTile: React.FC<{ icon: React.ReactNode; label: string; value: string; sublabel?: string; accentColor?: string }> = ({ icon, label, value, sublabel, accentColor = '#3b82f6' }) => (
    <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-slate-400 text-xs uppercase tracking-wider">
        <span style={{ color: accentColor }}>{icon}</span>
        {label}
      </div>
      <div className="text-2xl font-bold" style={{ color: accentColor }}>{value}</div>
      {sublabel && <div className="text-xs text-slate-500">{sublabel}</div>}
    </div>
  );

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-3"></div>
          <p className="text-slate-400 text-sm">Acquiring space weather telemetry...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-slate-950 text-white overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <span className="text-purple-400">☀️</span> Space Weather Intelligence
            </h1>
            <p className="text-slate-400 text-sm mt-1">Real-time NOAA SWPC solar wind, geomagnetic & flare data</p>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && <span className="text-xs text-slate-500">Updated: {lastUpdated}</span>}
            <button
              onClick={fetchSpaceWeather}
              className="px-3 py-1.5 bg-slate-800 border border-slate-600 rounded-lg text-xs text-slate-300 hover:bg-slate-700 transition-colors"
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-900/30 border border-red-700/50 rounded-lg text-red-300 text-sm">
            ⚠️ {error} — displaying last known state
          </div>
        )}

        {/* Geomagnetic Status Banner */}
        <div
          className="rounded-xl p-4 mb-6 border flex items-center justify-between"
          style={{ backgroundColor: kpStatus.bg, borderColor: kpStatus.color + '40' }}
        >
          <div className="flex items-center gap-4">
            <div className="text-4xl font-black" style={{ color: kpStatus.color }}>
              Kp {kpIndex !== null ? kpIndex.toFixed(1) : '--'}
            </div>
            <div>
              <div className="text-lg font-semibold" style={{ color: kpStatus.color }}>{kpStatus.label}</div>
              <div className="text-xs text-slate-400">Planetary K-Index (3-hour average)</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm text-slate-300">Aurora Visible Below</div>
            <div className="text-xl font-bold text-purple-300">
              {auroraOvalLat !== null ? `${auroraOvalLat.toFixed(1)}°N` : '--'}
            </div>
          </div>
        </div>

        {/* Primary Telemetry Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <TelemetryTile
            icon={<span>🌬️</span>}
            label="Solar Wind"
            value={solarWindSpeed !== null ? `${Math.round(solarWindSpeed)} km/s` : 'Sensor Offline'}
            sublabel={solarWindSpeed !== null ? (solarWindSpeed > 600 ? 'High-speed stream' : solarWindSpeed > 400 ? 'Normal flow' : 'Slow wind') : 'Awaiting telemetry'}
            accentColor={solarWindSpeed !== null && solarWindSpeed > 500 ? '#f97316' : '#3b82f6'}
          />
          <TelemetryTile
            icon={<span>⚛️</span>}
            label="Plasma Density"
            value={plasmaDensity !== null ? `${plasmaDensity.toFixed(1)} p/cm³` : 'Sensor Offline'}
            sublabel={plasmaDensity !== null ? (plasmaDensity > 10 ? 'Elevated' : 'Nominal') : ''}
            accentColor="#06b6d4"
          />
          <TelemetryTile
            icon={<span>🧲</span>}
            label="IMF Bz (GSM)"
            value={bzGsm !== null ? `${bzGsm.toFixed(1)} nT` : 'Sensor Offline'}
            sublabel={bzStatus.label}
            accentColor={bzStatus.color}
          />
          <TelemetryTile
            icon={<span>📡</span>}
            label="Radio Flux F10.7"
            value={radioFlux !== null ? `${Math.round(radioFlux)} sfu` : 'Sensor Offline'}
            sublabel={radioFlux !== null ? (radioFlux > 150 ? 'High solar activity' : 'Low-Moderate') : ''}
            accentColor="#eab308"
          />
          <TelemetryTile
            icon={<span>💥</span>}
            label="X-Flares (24h)"
            value={`${flares.X ?? 0}`}
            sublabel={`M-class: ${flares.M ?? 0} | C-class: ${flares.C ?? 0}`}
            accentColor={flares.X > 0 ? '#ef4444' : '#22c55e'}
          />
          <TelemetryTile
            icon={<span>🌀</span>}
            label="CMEs (7-day)"
            value={cmeCount !== null ? `${cmeCount}` : 'N/A'}
            sublabel={typeof spaceData?.cme_latest_speed === 'number' ? `Latest: ${Math.round(spaceData.cme_latest_speed)} km/s` : ''}
            accentColor={cmeCount !== null && cmeCount > 3 ? '#f97316' : '#8b5cf6'}
          />
        </div>

        {/* Solar Flare Breakdown Bar */}
        <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 mb-6">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Solar Flare Activity (Past 24 Hours)</h3>
          <div className="flex items-end gap-4 h-24">
            {[
              { cls: 'X', count: flares.X ?? 0, color: '#ef4444', maxH: 96 },
              { cls: 'M', count: flares.M ?? 0, color: '#f97316', maxH: 72 },
              { cls: 'C', count: flares.C ?? 0, color: '#eab308', maxH: 48 },
            ].map(({ cls, count, color, maxH }) => {
              const barHeight = Math.max(4, Math.min(maxH, count * 16 + 8));
              return (
                <div key={cls} className="flex flex-col items-center gap-1 flex-1">
                  <span className="text-xs font-mono" style={{ color }}>{count}</span>
                  <div
                    className="w-full rounded-t-md transition-all duration-500"
                    style={{ height: `${barHeight}px`, backgroundColor: color, opacity: count > 0 ? 0.9 : 0.3 }}
                  ></div>
                  <span className="text-xs text-slate-500">{cls}-class</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Aurora Oval Visualization */}
        <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 mb-6">
          <h3 className="text-sm font-semibold text-slate-300 mb-3">Auroral Visibility Boundary</h3>
          <div className="relative h-48 bg-slate-900 rounded-lg overflow-hidden border border-slate-700/30">
            {/* Latitude bands */}
            {[
              { lat: 90, label: '90°N Pole' },
              { lat: 75, label: '75°N' },
              { lat: 60, label: '60°N' },
              { lat: 45, label: '45°N' },
              { lat: 30, label: '30°N' },
            ].map(({ lat, label }) => {
              const y = ((90 - lat) / 90) * 100;
              return (
                <div key={lat} className="absolute w-full flex items-center" style={{ top: `${y}%` }}>
                  <div className="w-full border-t border-slate-700/30"></div>
                  <span className="absolute left-2 text-[10px] text-slate-600">{label}</span>
                </div>
              );
            })}
            {/* Aurora oval line */}
            {auroraOvalLat !== null && (
              <div
                className="absolute w-full flex items-center"
                style={{ top: `${((90 - auroraOvalLat) / 90) * 100}%` }}
              >
                <div
                  className="w-full h-1 rounded-full"
                  style={{
                    background: auroraOvalLat < 55
                      ? 'linear-gradient(90deg, #ef4444, #f97316, #ef4444)'
                      : auroraOvalLat < 60
                        ? 'linear-gradient(90deg, #f97316, #eab308, #f97316)'
                        : 'linear-gradient(90deg, #8b5cf6, #a78bfa, #8b5cf6)',
                    boxShadow: `0 0 12px ${auroraOvalLat < 55 ? '#ef444480' : auroraOvalLat < 60 ? '#f9731680' : '#8b5cf680'}`,
                  }}
                ></div>
                <span className="absolute right-2 text-[10px] font-bold" style={{
                  color: auroraOvalLat < 55 ? '#ef4444' : auroraOvalLat < 60 ? '#f97316' : '#8b5cf6'
                }}>
                  {auroraOvalLat.toFixed(1)}°N
                </span>
              </div>
            )}
            {/* Shaded aurora zone */}
            {auroraOvalLat !== null && (
              <div
                className="absolute w-full"
                style={{
                  top: '0%',
                  height: `${((90 - auroraOvalLat) / 90) * 100}%`,
                  background: auroraOvalLat < 55
                    ? 'radial-gradient(ellipse at center, rgba(139,92,246,0.15), transparent)'
                    : 'radial-gradient(ellipse at center, rgba(139,92,246,0.08), transparent)',
                }}
              ></div>
            )}
            {!auroraOvalLat && auroraOvalLat !== 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-xs">
                Aurora oval computation pending
              </div>
            )}
          </div>
        </div>

        {/* AI Analysis Section */}
        <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-300">AI-Powered Space Weather Synthesis</h3>
            <button
              onClick={triggerAIAnalysis}
              disabled={aiLoading}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              {aiLoading ? (
                <>
                  <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full inline-block"></span>
                  Analyzing...
                </>
              ) : (
                <>🤖 Generate AI Analysis</>
              )}
            </button>
          </div>
          {aiAnalysis && (
            <div className="mt-3 p-4 bg-slate-900/60 rounded-lg border border-purple-800/30 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
              {aiAnalysis}
            </div>
          )}
          {!aiAnalysis && !aiLoading && (
            <p className="text-xs text-slate-500 mt-2">Click the button above to generate an AI synthesis of current space weather conditions using Qwen intelligence.</p>
          )}
        </div>

        {/* Data Source Attribution */}
        <div className="text-center text-xs text-slate-600 pb-4">
          Data: NOAA Space Weather Prediction Center · Open-Meteo · NASA DONKI CME Catalog
        </div>
      </div>
    </div>
  );
};
export default SpaceweatherQwenIsNeverAChat_01;