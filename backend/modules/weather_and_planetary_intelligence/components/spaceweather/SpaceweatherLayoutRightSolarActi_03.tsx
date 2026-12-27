import React, { useCallback, useEffect, useState } from 'react';
import { HTMLImageElement } from 'lucide-react';



const SpaceweatherLayoutRightSolarActi_03:  React.FC = () => {
  const [solarData, setSolarData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const fetchSolarActivity = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current', { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSolarData(data);
    } catch (e: any) {
      if (e.name === 'AbortError') {
        setError('Request timed out after 10 seconds');
      } else {
        setError(e.message || 'Failed to load solar activity data');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSolarActivity();
    const interval = setInterval(fetchSolarActivity, 120000);
    return () => clearInterval(interval);
  }, [fetchSolarActivity, retryCount]);

  const handleRetry = () => {
    setRetryCount(c => c + 1);
  };

  const getFlareClassColor = (cls: string): string => {
    if (cls.startsWith('X')) return '#ef4444';
    if (cls.startsWith('M')) return '#f97316';
    if (cls.startsWith('C')) return '#eab308';
    return '#6b7280';
  };

  const getFlareClassBg = (cls: string): string => {
    if (cls.startsWith('X')) return 'rgba(239,68,68,0.15)';
    if (cls.startsWith('M')) return 'rgba(249,115,22,0.15)';
    if (cls.startsWith('C')) return 'rgba(234,179,8,0.15)';
    return 'rgba(107,114,128,0.15)';
  };

  const formatTimeAgo = (timeStr: string): string => {
    try {
      const then = new Date(timeStr).getTime();
      const now = Date.now();
      const diffMin = Math.round((now - then) / 60000);
      if (diffMin < 1) return 'Just now';
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.round(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      return `${Math.round(diffHr / 24)}d ago`;
    } catch {
      return timeStr;
    }
  };

  const flares = Array.isArray(solarData?.solar_flares_list) ? solarData.solar_flares_list : [];
  const flareCounts = solarData?.solar_flares_24h || { X: 0, M: 0, C: 0 };
  const cmeList = Array.isArray(solarData?.cme_events) ? solarData.cme_events : [];
  const sunspotNumber = typeof solarData?.sunspot_number === 'number' ? solarData.sunspot_number : null;
  const radioFlux = typeof solarData?.radio_flux_sfu === 'number' ? solarData.radio_flux_sfu : null;
  const solarImagery = solarData?.sdo_image_url || solarData?.solar_image || null;

  if (loading && !solarData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-slate-400">Acquiring solar telemetry...</span>
      </div>
    );
  }

  if (error && !solarData) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3 px-4">
        <div className="text-amber-400 text-sm font-medium">{error}</div>
        <button
          onClick={handleRetry}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs rounded-lg transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto pr-1" style={{ scrollbarWidth: 'thin' }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-amber-300 tracking-wide flex items-center gap-2">
          <span className="text-lg">☀️</span> Solar Activity
        </h3>
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
          </span>
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">Live</span>
        </div>
      </div>

      {/* 24-Hour Flare Summary Bar */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'X-Class', count: flareCounts.X ?? 0, color: '#ef4444' },
          { label: 'M-Class', count: flareCounts.M ?? 0, color: '#f97316' },
          { label: 'C-Class', count: flareCounts.C ?? 0, color: '#eab308' }
        ].map(item => (
          <div
            key={item.label}
            className="rounded-lg px-3 py-2 text-center"
            style={{ backgroundColor: item.color + '18', border: `1px solid ${item.color}30` }}
          >
            <div className="text-xl font-bold" style={{ color: item.color }}>{item.count}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{item.label}</div>
          </div>
        ))}
      </div>

      {/* Sunspot Number & Radio Flux */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Sunspot Number</div>
          <div className="text-2xl font-bold text-amber-200">
            {sunspotNumber !== null ? sunspotNumber : '--'}
          </div>
          {sunspotNumber !== null && (
            <div className="mt-1 h-1.5 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.min(100, (sunspotNumber / 250) * 100)}%`,
                  backgroundColor: sunspotNumber > 150 ? '#ef4444' : sunspotNumber > 80 ? '#f97316' : '#eab308'
                }}
              />
            </div>
          )}
        </div>
        <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Radio Flux (F10.7)</div>
          <div className="text-2xl font-bold text-cyan-300">
            {radioFlux !== null ? radioFlux.toFixed(1) : '--'}
            <span className="text-xs text-slate-500 ml-1">sfu</span>
          </div>
          {radioFlux !== null && (
            <div className="mt-1 h-1.5 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.min(100, ((radioFlux - 60) / 250) * 100)}%`,
                  backgroundColor: radioFlux > 200 ? '#22d3ee' : radioFlux > 120 ? '#38bdf8' : '#64748b'
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Solar Imagery from NASA SDO */}
      <div className="bg-slate-800/60 rounded-lg border border-slate-700/50 overflow-hidden">
        <div className="px-3 py-2 border-b border-slate-700/50 flex items-center justify-between">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">NASA SDO — Extreme Ultraviolet</span>
          {solarImagery && (
            <a
              href={solarImagery}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Full Size ↗
            </a>
          )}
        </div>
        {solarImagery ? (
          <img
            src={solarImagery}
            alt="Solar Disk - NASA SDO"
            className="w-full object-cover"
            style={{ maxHeight: '220px' }}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).parentElement!.classList.add('img-failed');
            }}
          />
        ) : (
          <div className="flex items-center justify-center py-8 text-slate-500 text-xs gap-2">
            <div className="w-4 h-4 border border-slate-600 border-t-transparent rounded-full animate-spin" />
            Awaiting solar imagery feed...
          </div>
        )}
      </div>

      {/* Solar Flare List */}
      <div className="bg-slate-800/60 rounded-lg border border-slate-700/50">
        <div className="px-3 py-2 border-b border-slate-700/50">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">
            Recent Solar Flares ({flares.length})
          </span>
        </div>
        <div className="max-h-64 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          {flares.length > 0 ? (
            flares?.map((flare: any, idx: number) => {
              const cls = typeof flare.class === 'string' ? flare.class : '?';
              const prefix = cls.charAt(0).toUpperCase();
              return (
                <div
                  key={idx}
                  className="flex items-center gap-3 px-3 py-2 border-b border-slate-700/30 last:border-b-0 hover:bg-slate-700/20 transition-colors"
                >
                  <div
                    className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center text-xs font-bold"
                    style={{
                      backgroundColor: getFlareClassBg(prefix),
                      color: getFlareClassColor(prefix),
                      border: `1px solid ${getFlareClassColor(prefix)}40`
                    }}
                  >
                    {cls}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-200 truncate">
                      {typeof flare.active_region === 'number' ? `AR ${flare.active_region}` : flare.source || 'Unspecified region'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {typeof flare.time === 'string' ? formatTimeAgo(flare.time) : 'Unknown time'}
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    {typeof flare.xray_flux === 'number' && (
                      <div className="text-[10px] text-slate-400">
                        {flare.xray_flux.toExponential(1)} W/m²
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              No significant flares detected in the monitoring window
            </div>
          )}
        </div>
      </div>

      {/* CME Detection & Arrival Prediction */}
      <div className="bg-slate-800/60 rounded-lg border border-slate-700/50">
        <div className="px-3 py-2 border-b border-slate-700/50 flex items-center justify-between">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">
            Coronal Mass Ejections ({cmeList.length})
          </span>
          {typeof solarData?.cme_count_7d === 'number' && (
            <span className="text-[10px] text-slate-500">
              7-day total: {solarData.cme_count_7d}
            </span>
          )}
        </div>
        <div className="max-h-56 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          {cmeList.length > 0 ? (
            cmeList?.map((cme: any, idx: number) => {
              const speed = typeof cme.speed_km_s === 'number' ? cme.speed_km_s : null;
              const arrivalStr = typeof cme.predicted_arrival === 'string' ? cme.predicted_arrival : null;
              const isFast = speed !== null && speed > 1000;
              const isHalo = typeof cme.is_halocme === 'boolean' ? cme.is_halocme : false;
              return (
                <div
                  key={idx}
                  className="px-3 py-2.5 border-b border-slate-700/30 last:border-b-0 hover:bg-slate-700/20 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-200 truncate">
                          {typeof cme.catalog_id === 'string' ? cme.catalog_id : `CME-${idx + 1}`}
                        </span>
                        {isHalo && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 font-semibold uppercase tracking-wider">
                            Halo
                          </span>
                        )}
                        {isFast && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 font-semibold uppercase tracking-wider">
                            Fast
                          </span>
                        )}
                      </div>
                      {typeof cme.source_location === 'string' && (
                        <div className="text-[10px] text-slate-500 mt-1">
                          Source: {cme.source_location}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-2">
                    {speed !== null && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500">Speed:</span>
                        <span
                          className="text-[10px] font-mono font-semibold"
                          style={{ color: isFast ? '#f97316' : '#94a3b8' }}
                        >
                          {speed.toFixed(0)} km/s
                        </span>
                      </div>
                    )}
                    {arrivalStr && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500">ETA:</span>
                        <span className="text-[10px] font-mono text-cyan-400">{arrivalStr}</span>
                      </div>
                    )}
                    {typeof cme.width_deg === 'number' && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500">Width:</span>
                        <span className="text-[10px] font-mono text-slate-400">{cme.width_deg}°</span>
                      </div>
                    )}
                  </div>
                  {/* Speed bar visualization */}
                  {speed !== null && (
                    <div className="mt-2 h-1 rounded-full bg-slate-700 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, (speed / 3000) * 100)}%`,
                          background: isFast
                            ? 'linear-gradient(90deg, #f97316, #ef4444)'
                            : 'linear-gradient(90deg, #38bdf8, #f97316)'
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              No CME detections in current monitoring window
            </div>
          )}
        </div>
      </div>

      {/* Latest CME Speed Highlight */}
      {typeof solarData?.cme_latest_speed === 'number' && solarData.cme_latest_speed > 0 && (
        <div className="bg-gradient-to-r from-slate-800/80 to-slate-800/40 rounded-lg p-3 border border-slate-700/50">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Latest CME Speed</div>
          <div className="flex items-end gap-2">
            <span
              className="text-3xl font-bold"
              style={{
                color: solarData.cme_latest_speed > 1500 ? '#ef4444' : solarData.cme_latest_speed > 800 ? '#f97316' : '#38bdf8'
              }}
            >
              {solarData.cme_latest_speed.toFixed(0)}
            </span>
            <span className="text-xs text-slate-500 mb-1">km/s</span>
          </div>
          <div className="mt-2 text-[10px] text-slate-400">
            {solarData.cme_latest_speed > 1500
              ? '⚠️ High-speed CME — potential geomagnetic storm impact'
              : solarData.cme_latest_speed > 800
              ? 'Moderate speed CME — monitor for Earth-directed component'
              : 'Slow CME — unlikely to produce significant geomagnetic effects'}
          </div>
        </div>
      )}

      {/* Data freshness indicator */}
      {solarData?.timestamp && (
        <div className="text-[10px] text-slate-600 text-right pt-1 pb-2">
          Last updated: {formatTimeAgo(solarData.timestamp)}
        </div>
      )}
    </div>
  );
};
export default SpaceweatherLayoutRightSolarActi_03;