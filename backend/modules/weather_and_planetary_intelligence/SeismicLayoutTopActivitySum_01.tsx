import React, { useCallback, useEffect, useMemo, useState } from 'react';
const SeismicLayoutTopActivitySum_01:  React.FC = () => {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [quakeData, setQuakeData] = React.useState<any[]>([]);
  const [volcanoData, setVolcanoData] = React.useState<any[]>([]);
  const [lastUpdated, setLastUpdated] = React.useState<string>('');

  const fetchData = React.useCallback(async () => {
    try {
      const [seismicRes, volcanoRes] = await Promise.all([
        fetch('/api/weather_and_planetary_intelligence/seismic/feed'),
        fetch('/api/weather_and_planetary_intelligence/volcano/feed')
      ]);
      if (seismicRes.ok) {
        const sd = await seismicRes.json();
        setQuakeData(Array.isArray(sd?.earthquakes) ? sd.earthquakes : []);
      }
      if (volcanoRes.ok) {
        const vd = await volcanoRes.json();
        setVolcanoData(Array.isArray(sd?.volcanoes) ? vd.volcanoes : Array.isArray(vd?.volcanoes) ? vd.volcanoes : []);
      }
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Failed to load seismic data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 300000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const nowMs = Date.now();
  const oneDayAgoMs = nowMs - 86400000;

  const recentQuakes = React.useMemo(() => {
    return quakeData.filter((q: any) => {
      if (!q.time_str && !q.timestamp) return false;
      const t = q.timestamp_ms || q.time_ms || 0;
      return t >= oneDayAgoMs;
    });
  }, [quakeData, oneDayAgoMs]);

  const magRanges = React.useMemo(() => {
    const ranges = [
      { label: 'M 2.5–3.9', min: 2.5, max: 3.9, color: '#22c55e', count: 0 },
      { label: 'M 4.0–4.9', min: 4.0, max: 4.9, color: '#eab308', count: 0 },
      { label: 'M 5.0–5.9', min: 5.0, max: 5.9, color: '#f97316', count: 0 },
      { label: 'M 6.0+', min: 6.0, max: 10, color: '#ef4444', count: 0 }
    ];
    recentQuakes.forEach((q: any) => {
      const m = typeof q.magnitude === 'number' ? q.magnitude : 0;
      for (const r of ranges) {
        if (m >= r.min && m <= r.max) { r.count++; break; }
      }
    });
    return ranges;
  }, [recentQuakes]);

  const totalRecent = recentQuakes.length;

  const activeVolcanoes = React.useMemo(() => {
    const levels: Record<string, number> = { Warning: 0, Watch: 0, Advisory: 0, Normal: 0 };
    volcanoData.forEach((v: any) => {
      const lvl = typeof v.alert_level === 'string' ? v.alert_level.charAt(0).toUpperCase() + v.alert_level.slice(1).toLowerCase() : 'Normal';
      if (levels[lvl] !== undefined) levels[lvl]++;
    });
    return levels;
  }, [volcanoData]);

  const activeVolcanoCount = activeVolcanoes.Warning + activeVolcanoes.Watch + activeVolcanoes.Advisory;

  const mostSignificant = React.useMemo(() => {
    if (recentQuakes.length === 0) return null;
    let best = recentQuakes[0];
    let bestScore = 0;
    recentQuakes.forEach((q: any) => {
      const m = typeof q.magnitude === 'number' ? q.magnitude : 0;
      const depth = typeof q.depth_km === 'number' ? q.depth_km : 0;
      const score = m * 10 + Math.max(0, 30 - depth / 10);
      if (score > bestScore) { bestScore = score; best = q; }
    });
    return best;
  }, [recentQuakes]);

  const maxCount = Math.max(...magRanges.map(r => r.count), 1);

  if (loading) {
    return (
      <div className="w-full p-4 rounded-xl bg-slate-900/80 border border-slate-700/50">
        <div className="flex items-center gap-3 mb-4">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12h4l3-9 4 18 3-9h4" /></svg>
          <span className="text-slate-300 text-sm font-semibold tracking-wide uppercase">Seismic Activity Summary</span>
        </div>
        <div className="animate-pulse space-y-3">
          <div className="h-6 bg-slate-700/50 rounded w-3/4"></div>
          <div className="h-20 bg-slate-700/30 rounded"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full p-4 rounded-xl bg-slate-900/80 border border-red-800/50">
        <div className="flex items-center justify-between">
          <span className="text-red-400 text-sm">{error}</span>
          <button onClick={() => { setLoading(true); fetchData(); }} className="px-3 py-1 text-xs rounded bg-red-900/40 text-red-300 hover:bg-red-900/60 border border-red-700/50">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-4 rounded-xl bg-slate-900/80 border border-slate-700/50 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12h4l3-9 4 18 3-9h4" /></svg>
          <span className="text-slate-200 text-sm font-bold tracking-wide uppercase">Activity Summary — Last 24 Hours</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500">Updated {lastUpdated}</span>
          <button onClick={() => { setLoading(true); fetchData(); }} className="p-1 rounded hover:bg-slate-700/50 text-slate-400 hover:text-slate-200 transition-colors" title="Refresh">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2v6h-6" /><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M3 22v-6h6" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /></svg>
          </button>
        </div>
      </div>

      {/* Earthquake Magnitude Distribution */}
      <div className="grid grid-cols-4 gap-2">
        {magRanges.map((range) => (
          <div key={range.label} className="relative rounded-lg bg-slate-800/60 border border-slate-700/40 p-3 flex flex-col items-center overflow-hidden">
            <div className="absolute bottom-0 left-0 right-0 transition-all duration-700 rounded-b-lg" style={{ height: `${(range.count / maxCount) * 100}%`, backgroundColor: range.color, opacity: 0.15 }}></div>
            <span className="text-lg font-bold relative z-10" style={{ color: range.count > 0 ? range.color : '#475569' }}>{range.count}</span>
            <span className="text-[10px] text-slate-400 font-medium relative z-10 mt-1">{range.label}</span>
          </div>
        ))}
      </div>

      {/* Total + Active Volcanoes Row */}
      <div className="flex gap-3">
        {/* Quake Total */}
        <div className="flex-1 rounded-lg bg-slate-800/50 border border-slate-700/30 p-3">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Earthquakes (24h)</div>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-bold text-orange-400">{totalRecent}</span>
            <span className="text-xs text-slate-500 mb-1">M2.5+ events</span>
          </div>
        </div>

        {/* Active Volcanoes */}
        <div className="flex-1 rounded-lg bg-slate-800/50 border border-slate-700/30 p-3">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Active Volcanoes</div>
          <div className="flex items-end gap-2 mb-2">
            <span className="text-2xl font-bold text-red-400">{activeVolcanoCount}</span>
            <span className="text-xs text-slate-500 mb-1">above Normal</span>
          </div>
          <div className="flex gap-1 flex-wrap">
            {activeVolcanoes.Warning > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-900/40 text-red-300 border border-red-700/40">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>Warning: {activeVolcanoes.Warning}
              </span>
            )}
            {activeVolcanoes.Watch > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-orange-900/40 text-orange-300 border border-orange-700/40">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>Watch: {activeVolcanoes.Watch}
              </span>
            )}
            {activeVolcanoes.Advisory > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-yellow-900/40 text-yellow-300 border border-yellow-700/40">
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-500"></span>Advisory: {activeVolcanoes.Advisory}
              </span>
            )}
            {activeVolcanoCount === 0 && (
              <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>All volcanoes at Normal
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Most Significant Event */}
      {mostSignificant && (
        <div className="rounded-lg border border-orange-700/40 bg-gradient-to-r from-orange-950/30 to-slate-800/40 p-3">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-orange-900/50 border border-orange-600/40 flex items-center justify-center">
              <span className="text-orange-300 font-bold text-sm">M{typeof mostSignificant.magnitude === 'number' ? mostSignificant.magnitude.toFixed(1) : '?'}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[10px] text-orange-400 uppercase tracking-wider font-semibold mb-0.5">Most Significant — 24h</div>
              <div className="text-sm text-slate-200 font-medium truncate">{typeof mostSignificant.place === 'string' ? mostSignificant.place : 'Unknown location'}</div>
              <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
                <span>Depth: {typeof mostSignificant.depth_km === 'number' ? mostSignificant.depth_km.toFixed(1) : '?'} km</span>
                <span>{typeof mostSignificant.time_str === 'string' ? mostSignificant.time_str : ''}</span>
              </div>
            </div>
            <div className="flex-shrink-0 flex flex-col items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-orange-500 animate-pulse"></div>
              <span className="text-[9px] text-orange-400">DETECTED</span>
            </div>
          </div>
        </div>
      )}

      {!mostSignificant && totalRecent === 0 && (
        <div className="rounded-lg bg-slate-800/40 border border-slate-700/30 p-3 text-center">
          <span className="text-xs text-slate-500">No M2.5+ earthquakes detected in the last 24 hours globally.</span>
        </div>
      )}
    </div>
  );
};
export default SeismicLayoutTopActivitySum_01;