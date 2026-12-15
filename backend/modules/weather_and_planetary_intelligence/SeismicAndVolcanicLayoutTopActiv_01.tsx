import React, { useCallback, useEffect, useState } from 'react';



const SeismicAndVolcanicLayoutTopActiv_01:  React.FC = () => {
  const [seismicData, setSeismicData] = useState<any>(null);
  const [volcanoData, setVolcanoData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [expandedMag, setExpandedMag] = useState<string | null>(null);

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, vRes] = await Promise.all([
        fetch('/api/weather_and_planetary_intelligence/seismic/feed'),
        fetch('/api/weather_and_planetary_intelligence/volcano/feed')
      ]);
      const sJson = sRes.ok ? await sRes.json() : {};
      const vJson = vRes.ok ? await vRes.json() : {};
      setSeismicData(sJson);
      setVolcanoData(vJson);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      if (!sRes.ok && !vRes.ok) setError('Live seismic and volcanic telemetry temporarily unavailable.');
    } catch (e: any) {
      setSeismicData({});
      setVolcanoData({});
      setError('Network error — live feeds unreachable. Retry below.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 300000);
    const timeout = setTimeout(() => {
      setLoading(prev => {
        if (prev) setError('Data acquisition timed out after 10 seconds.');
        return false;
      });
    }, 10000);
    return () => { clearInterval(interval); clearTimeout(timeout); };
  }, [fetchData]);

  const quakes: any[] = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
  const nowMs = Date.now();
  const dayAgoMs = nowMs - 86400000;

  const recentQuakes = quakes.filter((q: any) => {
    if (!q) return false;
    const t = typeof q.time_ms === 'number' ? q.time_ms
      : typeof q.time === 'number' ? q.time
      : typeof q.time_str === 'string' ? Date.parse(q.time_str.replace(' UTC', 'Z')) : NaN;
    if (isNaN(t)) return true;
    return t >= dayAgoMs;
  });

  const magBuckets = [
    { key: 'micro', label: 'M2.5–3.9', min: 2.5, max: 4.0, color: '#f59e0b', desc: 'Minor — widely felt near epicenter, rarely damaging.' },
    { key: 'light', label: 'M4.0–4.9', min: 4.0, max: 5.0, color: '#f97316', desc: 'Light — noticeable shaking of indoor objects, minor local damage possible.' },
    { key: 'moderate', label: 'M5.0–5.9', min: 5.0, max: 6.0, color: '#ef4444', desc: 'Moderate — can cause damage to poorly constructed buildings.' },
    { key: 'strong', label: 'M6.0–6.9', min: 6.0, max: 7.0, color: '#dc2626', desc: 'Strong — destructive in populated areas up to ~100 km from epicenter.' },
    { key: 'major', label: 'M7.0+', min: 7.0, max: 99, color: '#a855f7', desc: 'Major — serious damage over large regions, potential tsunami generation.' }
  ].map(b => ({
    ...b,
    count: recentQuakes.filter((q: any) => {
      const m = typeof q.magnitude === 'number' ? q.magnitude : parseFloat(q.magnitude);
      return !isNaN(m) && m >= b.min && m < b.max;
    }).length
  }));

  const totalRecent = typeof seismicData?.count_24h === 'number' ? seismicData.count_24h : recentQuakes.length;
  const weekTotal = typeof seismicData?.count === 'number' ? seismicData.count : quakes.length;

  const significant = recentQuakes.reduce((best: any, q: any) => {
    const bm = best ? (typeof best.magnitude === 'number' ? best.magnitude : parseFloat(best.magnitude)) : -Infinity;
    return !isNaN(m) && m > bm ? q : best;
  }, null);

  const volcanoes: any[] = Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [];
  const alertLevels = [
    { key: 'warning', label: 'Warning', color: '#ef4444', desc: 'Hazardous eruption underway or imminent.' },
    { key: 'watch', label: 'Watch', color: '#f97316', desc: 'Heightened unrest with increased likelihood of eruption.' },
    { key: 'advisory', label: 'Advisory', color: '#eab308', desc: 'Elevated unrest above known background activity.' },
    { key: 'normal', label: 'Normal', color: '#22c55e', desc: 'Typical background, non-eruptive state.' }
  ].map(a => ({
    ...a,
    count: volcanoes.filter((v: any) => String(v?.alert_level ?? 'normal').toLowerCase() === a.key).length
  }));

  const activeVolcanoes = volcanoes.filter((v: any) => {
    const lvl = String(v?.alert_level ?? 'normal').toLowerCase();
    return lvl === 'warning' || lvl === 'watch' || lvl === 'advisory';
  });
  const volcanoCount = typeof volcanoData?.active_count === 'number' ? volcanoData.active_count : activeVolcanoes.length;
  const topVolcano = activeVolcanoes.slice().sort((a: any, b: any) => {
    const rank: Record<string, number> = { warning: 3, watch: 2, advisory: 1 };
    return (rank[String(b?.alert_level).toLowerCase()] ?? 0) - (rank[String(a?.alert_level).toLowerCase()] ?? 0);
  })[0];

  const sigMag = significant ? (typeof significant.magnitude === 'number' ? significant.magnitude : parseFloat(significant.magnitude)) : null;
  const sigColor = sigMag === null ? '#64748b' : sigMag >= 7 ? '#a855f7' : sigMag >= 6 ? '#dc2626' : sigMag >= 5 ? '#ef4444' : sigMag >= 4 ? '#f97316' : '#f59e0b';

  return (
    <div className="w-full rounded-xl border border-slate-700/60 bg-slate-900/70 p-5" style={{ width: '100%' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Activity size={20} className="text-orange-400" />
          <h2 className="text-lg font-semibold text-slate-100 tracking-wide">Activity Summary — Last 24 Hours</h2>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && !loading && (
            <span className="text-xs text-slate-500">Updated {lastUpdated}</span>
          )}
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-xs text-slate-300 transition-colors"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-amber-600/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
          <AlertTriangle size={14} />
          <span>{error}</span>
        </div>
      )}

      {loading && !seismicData ? (
        <div className="flex items-center gap-3 py-8 justify-center text-slate-400 text-sm">
          <Loader2 size={18} className="animate-spin" />
          Acquiring live USGS &amp; volcano telemetry...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-1 rounded-lg border border-slate-700/50 bg-slate-800/40 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-slate-300 text-sm font-medium">
                <Gauge size={16} className="text-orange-400" />
                Earthquakes (24h)
              </div>
              <span className="text-2xl font-bold text-slate-100">{totalRecent}</span>
            </div>
            <div className="space-y-1.5">
              {(Array.isArray(magBuckets) ? magBuckets : []).map(b => (
                <button
                  key={b.key}
                  onClick={() => setExpandedMag(expandedMag === b.key ? null : b.key)}
                  className="w-full text-left rounded-md px-2 py-1.5 hover:bg-slate-700/40 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: b.color }} />
                      {b.label}
                    </span>
                    <span className="font-semibold text-slate-200">{b.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded bg-slate-700/60 overflow-hidden">
                    <div
                      className="h-full rounded transition-all duration-500"
                      style={{ width: `${totalRecent > 0 ? Math.max(2, (b.count / totalRecent) * 100) : 0}%`, backgroundColor: b.color }}
                    />
                  </div>
                  {expandedMag === b.key && (
                    <p className="mt-1.5 text-[11px] leading-snug text-slate-400">{b.desc} {b.count} event{b.count === 1 ? '' : 's'} in this range over the past 24 hours.</p>
                  )}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-slate-500">7-Day Total (M2.5+): <span className="text-slate-300 font-medium">{weekTotal}</span> · Source: USGS</p>
          </div>

          <div className="lg:col-span-1 rounded-lg border border-slate-700/50 bg-slate-800/40 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-slate-300 text-sm font-medium">
                <Mountain size={16} className="text-red-400" />
                Active Volcanoes
              </div>
              <span className="text-2xl font-bold text-slate-100">{volcanoCount}</span>
            </div>
            <div className="space-y-1.5">
              {(Array.isArray(alertLevels) ? alertLevels : []).map(a => (
                <div key={a.key} className="flex items-center justify-between rounded-md px-2 py-1.5 bg-slate-900/40" title={a.desc}>
                  <span className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: a.color }} />
                    {a.label}
                  </span>
                  <span className="text-xs font-semibold" style={{ color: a.count > 0 && a.key !== 'normal' ? a.color : '#cbd5e1' }}>{a.count}</span>
                </div>
              ))}
            </div>
            {topVolcano ? (
              <div className="mt-3 rounded-md border border-red-800/40 bg-red-950/20 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wider text-red-400 font-semibold">Highest Alert</p>
                <p className="text-sm text-slate-200 font-medium truncate">{String(topVolcano.name ?? topVolcano.volcano_name ?? 'Unnamed volcano')}</p>
                <p className="text-[11px] text-slate-400 capitalize">{String(topVolcano.alert_level ?? '').toLowerCase()} · {String(topVolcano.region ?? topVolcano.country ?? 'Region unavailable')}</p>
              </div>
            ) : (
              <p className="mt-3 text-[11px] text-slate-500">No elevated volcano alerts reported by monitoring agencies.</p>
            )}
          </div>

          <div className="lg:col-span-1 rounded-lg border p-4" style={{ borderColor: sigColor + '66', backgroundColor: sigColor + '14' }}>
            <div className="flex items-center gap-2 mb-3 text-slate-300 text-sm font-medium">
              <Zap size={16} style={{ color: sigColor }} />
              Most Significant Event (24h)
            </div>
            {significant ? (
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold" style={{ color: sigColor }}>
                    M{typeof sigMag === 'number' && !isNaN(sigMag) ? sigMag.toFixed(1) : '—'}
                  </span>
                  <span className="text-xs uppercase tracking-wider text-slate-400">magnitude</span>
                </div>
                <p className="mt-2 text-sm text-slate-200 leading-snug">{String(significant.place ?? 'Location resolving...')}</p>
                <div className="mt-3 space-y-1 text-[11px] text-slate-400">
                  <p className="flex items-center gap-1.5">
                    <Clock size={12} />
                    {String(significant.time_str ?? 'Time unavailable')}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <ArrowDown size={12} />
                    Depth: {typeof significant.depth_km === 'number' ? significant.depth_km.toFixed(1) : '—'} km
                    {typeof significant.depth_km === 'number' && (
                      <span className="ml-1 text-slate-500">
                        ({significant.depth_km <= 30 ? 'shallow' : significant.depth_km <= 100 ? 'intermediate' : 'deep'})
                      </span>
                    )}
                  </p>
                  {typeof significant.lat === 'number' && typeof significant.lon === 'number' && (
                    <p className="flex items-center gap-1.5">
                      <MapPin size={12} />
                      {significant.lat.toFixed(2)}°, {significant.lon.toFixed(2)}°
                    </p>
                  )}
                </div>
                {typeof sigMag === 'number' && sigMag >= 6.5 && (
                  <div className="mt-3 flex items-center gap-1.5 rounded-md bg-red-950/40 border border-red-700/40 px-2 py-1.5 text-[11px] text-red-300">
                    <AlertTriangle size={12} />
                    Strong event — review tsunami advisories for coastal zones.
                  </div>
                )}
              </div>
            ) : (
              <div className="py-6 text-center">
                <CheckCircle2 size={22} className="mx-auto text-emerald-500 mb-2" />
                <p className="text-sm text-slate-300">No significant events detected</p>
                <p className="text-[11px] text-slate-500 mt-1">USGS feed confirms quiet conditions in the last 24 hours.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicAndVolcanicLayoutTopActiv_01;