import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
const SeismicLayoutRightPanelLive_03:  React.FC = () => {
  const [earthquakes, setEarthquakes] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [lastUpdated, setLastUpdated] = React.useState<string>('');
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const fetchSeismicData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (res.ok) {
        const data = await res.json();
        const eqs = Array.isArray(data.earthquakes) ? data.earthquakes : [];
        setEarthquakes(eqs);
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    } catch (e) {
      console.warn('Seismic feed fetch failed', e);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSeismicData();
    const interval = setInterval(fetchSeismicData, 60000);
    return () => clearInterval(interval);
  }, [fetchSeismicData]);

  const getMagnitudeColor = (mag: number): string => {
    if (mag >= 7.0) return '#dc2626';
    if (mag >= 6.0) return '#ea580c';
    if (mag >= 5.0) return '#f59e0b';
    if (mag >= 4.0) return '#eab308';
    if (mag >= 3.0) return '#84cc16';
    return '#64748b';
  };

  const getDepthColor = (depth: number): string => {
    if (depth <= 30) return '#f97316';
    if (depth <= 100) return '#ef4444';
    return '#a855f7';
  };

  const getDepthLabel = (depth: number): string => {
    if (depth <= 30) return 'Shallow';
    if (depth <= 100) return 'Intermediate';
    return 'Deep';
  };

  const formatTime = (timeStr: string): string => {
    if (!timeStr) return '--';
    return timeStr;
  };

  const sortedQuakes = React.useMemo(() => {
    return [...earthquakes].sort((a, b) => {
      const magA = typeof a.magnitude === 'number' ? a.magnitude : 0;
      const magB = typeof b.magnitude === 'number' ? b.magnitude : 0;
      return magB - magA;
    });
  }, [earthquakes]);

  const totalEvents = earthquakes.length;
  const maxMag = sortedQuakes.length > 0 && typeof sortedQuakes[0].magnitude === 'number' ? sortedQuakes[0].magnitude : 0;
  const shallowCount = earthquakes.filter((q: any) => typeof q.depth_km === 'number' && q.depth_km <= 30).length;

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 border-l border-slate-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 border-b border-slate-700 bg-slate-800 flex-shrink-0">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
            <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="13 10V3L4 14h7v7l9-11h-7z" /></svg>
            Live Seismic Feed
          </h3>
          <span className="flex items-center gap-1 text-xs text-green-400">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            LIVE
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{totalEvents} events (M2.5+ · 7d)</span>
          <span>Max M{typeof maxMag === 'number' ? maxMag.toFixed(1) : '--'}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500 mt-0.5">
          <span>{shallowCount} shallow</span>
          <span>{lastUpdated ? `Updated ${lastUpdated}` : 'Loading...'}</span>
        </div>
      </div>

      {/* Depth Legend */}
      <div className="px-3 py-1.5 border-b border-slate-800 bg-slate-850 flex gap-3 text-xs flex-shrink-0">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: '#f97316' }} /> Shallow ≤30km</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: '#ef4444' }} /> Inter. 30–100km</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: '#a855f7' }} /> Deep &gt;100km</span>
      </div>

      {/* Scrollable Feed */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#475569 #1e293b' }}>
        {loading && (
          <div className="flex items-center justify-center py-8 text-slate-400 text-sm">
            <svg className="animate-spin w-4 h-4 mr-2 text-blue-400" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" /></svg>
            Acquiring seismic telemetry...
          </div>
        )}
        {!loading && sortedQuakes.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-slate-500 text-sm gap-2">
            <svg className="w-8 h-8 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="9 12h6m-3-3v6m-7 4h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
            No recent M2.5+ events detected
          </div>
        )}
        {!loading && (Array.isArray(sortedQuakes) ? sortedQuakes : []).map((eq: any, idx: number) => {
          const mag = typeof eq.magnitude === 'number' ? eq.magnitude : 0;
          const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
          const magColor = getMagnitudeColor(mag);
          const depthColor = getDepthColor(depth);
          const distanceMi = typeof eq.distance_mi === 'number' ? eq.distance_mi : null;
          const nearestCity = eq.nearest_city || '';

          return (
            <div
              key={`${eq.lat}-${eq.lon}-${idx}`}
              className="px-3 py-2 border-b border-slate-800 hover:bg-slate-800 transition-colors cursor-default group"
            >
              {/* Top row: magnitude badge + time */}
              <div className="flex items-start justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-white font-bold text-sm flex-shrink-0"
                    style={{ backgroundColor: magColor }}
                  >
                    M{mag.toFixed(1)}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs text-slate-300 font-medium leading-tight">
                      {eq.place || 'Unknown location'}
                    </span>
                    <span className="text-xs text-slate-500 mt-0.5">
                      {formatTime(eq.time_str)}
                    </span>
                  </div>
                </div>
                <span
                  className="text-xs px-1.5 py-0.5 rounded font-medium flex-shrink-0"
                  style={{ color: depthColor, backgroundColor: `${depthColor}18` }}
                >
                  {getDepthLabel(depth)}
                </span>
              </div>

              {/* Bottom row: depth, coordinates, distance */}
              <div className="flex items-center gap-3 text-xs text-slate-400 ml-12">
                <span className="flex items-center gap-1">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>
                  {depth.toFixed(1)} km
                </span>
                <span className="text-slate-500">
                  {typeof eq.lat === 'number' ? eq.lat.toFixed(2) : '--'}°, {typeof eq.lon === 'number' ? eq.lon.toFixed(2) : '--'}°
                </span>
                {distanceMi !== null && nearestCity && (
                  <span className="text-slate-500 truncate max-w-[120px]" title={`${distanceMi.toFixed(0)} mi from ${nearestCity}`}>
                    ~{distanceMi.toFixed(0)} mi from {nearestCity}
                  </span>
                )}
              </div>

              {/* Magnitude bar visualization */}
              <div className="ml-12 mt-1.5 h-1 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, (mag / 8) * 100)}%`,
                    backgroundColor: magColor
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer summary */}
      <div className="px-3 py-2 border-t border-slate-700 bg-slate-800 flex-shrink-0">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-xs text-slate-500">Avg Depth</div>
            <div className="text-sm font-semibold text-slate-200">
              {earthquakes.length > 0
                ? `${(earthquakes.reduce((s: number, q: any) => s + (typeof q.depth_km === 'number' ? q.depth_km : 0), 0) / earthquakes.length).toFixed(1)} km`
                : '--'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Avg Magnitude</div>
            <div className="text-sm font-semibold text-slate-200">
              {earthquakes.length > 0
                ? `M${(earthquakes.reduce((s: number, q: any) => s + (typeof q.magnitude === 'number' ? q.magnitude : 0), 0) / earthquakes.length).toFixed(1)}`
                : '--'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Strongest</div>
            <div className="text-sm font-semibold" style={{ color: getMagnitudeColor(maxMag) }}>
              {maxMag > 0 ? `M${maxMag.toFixed(1)}` : '--'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default SeismicLayoutRightPanelLive_03;