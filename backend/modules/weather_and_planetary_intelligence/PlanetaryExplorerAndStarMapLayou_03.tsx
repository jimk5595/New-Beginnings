import React, { useCallback, useEffect, useMemo, useState } from 'react';



const PlanetaryExplorerAndStarMapLayou_03:  React.FC = () => {
  const [planets, setPlanets] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const fetchPlanets = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const guard = setTimeout(() => {
      setLoading(false);
      setError('Planet ephemeris request timed out. Retry to re-acquire.');
    }, 10000);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/planets');
      if (!res.ok) throw new Error(`Ephemeris service returned ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data?.planets) ? data.planets : (Array.isArray(data) ? data : []);
      setPlanets(list);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      if (list.length === 0) setError('No planetary ephemeris returned by the observatory feed.');
    } catch (e: any) {
      setError(e?.message || 'Unable to reach planetary ephemeris service.');
      setPlanets([]);
    } finally {
      clearTimeout(guard);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlanets();
    const id = setInterval(fetchPlanets, 300000);
    return () => clearInterval(id);
  }, [fetchPlanets]);

  const num = (v: any, digits: number, suffix: string = ''): string =>
    typeof v === 'number' && isFinite(v) ? `${v.toFixed(digits)}${suffix}` : '—';

  const degToCompass = (deg: any): string => {
    if (typeof deg !== 'number' || !isFinite(deg)) return '—';
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(((deg % 360) / 22.5)) % 16];
  };

  const planetColor = (name: string): string => {
    const key = (name || '').toLowerCase();
    const palette: Record<string, string> = {
      mercury: '#a8a29e', venus: '#fbbf24', mars: '#ef4444', jupiter: '#f59e0b',
      saturn: '#eab308', uranus: '#22d3ee', neptune: '#3b82f6', pluto: '#94a3b8',
      moon: '#e2e8f0', sun: '#fb923c'
    };
    return palette[key] || '#8b5cf6';
  };

  const visibilityBadge = (p: any) => {
    const mag = typeof p.magnitude === 'number' ? p.magnitude : null;
    const above = p.above_horizon === true || (typeof p.altitude === 'number' && p.altitude > 0);
    if (above) return { label: 'Above Horizon', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' };
    if (mag !== null && mag < 6) return { label: 'Naked Eye Window', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/40' };
    return { label: 'Below Horizon', cls: 'bg-slate-700/40 text-slate-400 border-slate-600/50' };
  };

  const sorted = React.useMemo(() => {
    const arr = Array.isArray(planets) ? [...planets] : [];
    return arr.sort((a, b) => {
      const da = typeof a.distance_au === 'number' ? a.distance_au : 999;
      const db = typeof b.distance_au === 'number' ? b.distance_au : 999;
      return da - db;
    });
  }, [planets]);

  const activePlanet = sorted.find(p => p.name === selected) || null;

  return (
    <div className="w-full flex flex-col gap-3 rounded-xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-sm p-4">
      <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-700/60 pb-3">
        <div className="flex items-center gap-2">
          <Globe2 size={18} className="text-violet-400" />
          <h3 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">Planet Positions</h3>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
            {sorted.length} Bodies
          </span>
        </div>
        <div className="flex items-center gap-2">
          {lastUpdated && <span className="text-[10px] text-slate-500">Updated {lastUpdated}</span>}
          <button
            onClick={fetchPlanets}
            className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/60 text-slate-300 transition-colors"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {loading && planets.length === 0 && (
        <div className="flex items-center justify-center gap-2 py-10 text-slate-400 text-xs">
          <Loader2 size={16} className="animate-spin text-violet-400" /> Computing ephemerides…
        </div>
      )}

      {!loading && error && (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-medium">
            <AlertTriangle size={14} /> {error}
          </div>
          <button onClick={fetchPlanets} className="text-[11px] px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40">
            Retry
          </button>
        </div>
      )}

      {!loading && sorted.length > 0 && (
        <div className="flex flex-col gap-2 max-h-[420px] overflow-y-auto pr-1">
          {sorted.map((p: any, i: number) => {
            const badge = visibilityBadge(p);
            const isOpen = selected === p.name;
            const color = planetColor(p.name);
            return (
              <div key={`${p.name}-${i}`} className="rounded-lg border border-slate-700/50 bg-slate-800/40 overflow-hidden">
                <button
                  onClick={() => setSelected(isOpen ? null : p.name)}
                  className="w-full flex items-center gap-3 p-2.5 text-left hover:bg-slate-700/30 transition-colors"
                >
                  <span className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-bold"
                    style={{ backgroundColor: `${color}22`, border: `1.5px solid ${color}`, color }}>
                    {p.symbol || (p.name || '?').charAt(0)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">{p.name}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded border ${badge.cls}`}>{badge.label}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {num(p.distance_au, 3, ' AU')} · {num(p.distance_km ? p.distance_km / 1e6 : null, 1, 'M km')} · mag {num(p.magnitude, 1)}
                    </div>
                  </div>
                  <div className="hidden sm:flex flex-col items-end text-[10px] text-slate-400 shrink-0">
                    <span>RA {num(p.ra, 2, '°')}</span>
                    <span>Dec {num(p.dec, 2, '°')}</span>
                  </div>
                  <ChevronDown size={14} className={`text-slate-500 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                  <div className="border-t border-slate-700/50 bg-slate-900/60 p-3 grid grid-cols-2 md:grid-cols-4 gap-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center gap-1"><ArrowUp size={10} /> Rise</span>
                      <span className="text-xs text-emerald-300 font-medium">{p.rise_time || p.rise || 'Circumpolar'}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center gap-1"><ArrowDown size={10} /> Set</span>
                      <span className="text-xs text-orange-300 font-medium">{p.set_time || p.set || 'Below horizon'}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center gap-1"><Eye size={10} /> Next Visible</span>
                      <span className="text-xs text-sky-300 font-medium">{p.next_visible || p.visible_window || 'After sunset'}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center gap-1"><Navigation2 size={10} /> Direction</span>
                      <span className="text-xs text-violet-300 font-medium">
                        {p.azimuth_label || degToCompass(p.azimuth)} {typeof p.altitude === 'number' ? `· ${p.altitude.toFixed(1)}° alt` : ''}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500">Distance from Earth</span>
                      <span className="text-xs text-slate-200">{num(p.distance_au, 4, ' AU')}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500">Light Travel Time</span>
                      <span className="text-xs text-slate-200">
                        {typeof p.distance_au === 'number' ? `${(p.distance_au * 8.317).toFixed(1)} min` : '—'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500">Constellation</span>
                      <span className="text-xs text-slate-200">{p.constellation || '—'}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[9px] uppercase tracking-wider text-slate-500">Apparent Magnitude</span>
                      <span className="text-xs text-slate-200">{num(p.magnitude, 2)}</span>
                    </div>
                    {p.phase && (
                      <div className="col-span-2 md:col-span-4 text-[10px] text-slate-400 border-t border-slate-700/40 pt-2">
                        Illumination: {typeof p.phase === 'number' ? `${(p.phase * 100).toFixed(0)}%` : p.phase}
                        {p.angular_diameter ? ` · Angular size ${num(p.angular_diameter, 1, '″')}` : ''}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activePlanet && (
        <div className="text-[10px] text-slate-500 border-t border-slate-700/50 pt-2">
          Ephemeris for <span className="text-slate-300">{activePlanet.name}</span> computed geocentrically for the current epoch. Positions refresh every 5 minutes.
        </div>
      )}
    </div>
  );
};
export default PlanetaryExplorerAndStarMapLayou_03;