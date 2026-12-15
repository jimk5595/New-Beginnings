import React, { useCallback, useEffect, useState } from 'react';



const OceanicIntelligenceLayoutTopOcea_01:  React.FC = () => {
  const REGIONS = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 },
    { name: 'Southern Ocean', lat: -55.0, lon: 140.0 },
    { name: 'Mediterranean', lat: 36.0, lon: 18.0 }
  ];

  const [regionIdx, setRegionIdx] = useState<number>(0);
  const [oceanData, setOceanData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const region = REGIONS[regionIdx];

  const fetchOcean = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(
        `/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);
      if (!res.ok) {
        setError(`Live marine telemetry temporarily unavailable (HTTP ${res.status}).`);
        setOceanData(null);
      } else {
        const data = await res.json();
        if (data && typeof data === 'object' && Object.keys(data).length > 0) {
          setOceanData(data);
          setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
        } else {
          setError('Marine feed returned an empty payload — no active buoy coverage for this basin.');
          setOceanData(null);
        }
      }
    } catch (e: any) {
      clearTimeout(timeoutId);
      setError(e?.name === 'AbortError' ? 'Marine telemetry timed out after 10s.' : 'Network error reaching marine intelligence service.');
      setOceanData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOcean(region.lat, region.lon);
    const interval = setInterval(() => fetchOcean(REGIONS[regionIdx].lat, REGIONS[regionIdx].lon), 300000);
    return () => clearInterval(interval);
  }, [regionIdx, refreshTick, fetchOcean]);

  const num = (v: any): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
  const fmt = (v: any, digits: number = 1, suffix: string = ''): string => {
    const n = num(v);
    return n === null ? '--' : `${n.toFixed(digits)}${suffix}`;
  };

  const compassLabel = (deg: any): string => {
    if (n === null) return '--';
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(((n % 360) + 360) % 360 / 22.5) % 16];
  };

  const mToFt = (m: any): number | null => { const n = num(m); return n === null ? null : n * 3.28084; };
  const msToKt = (ms: any): number | null => { const n = num(ms); return n === null ? null : n * 1.94384; };

  const sstF = num(oceanData?.sea_surface_temp_f) ?? (() => {
    const c = num(oceanData?.sea_surface_temp);
    return c === null ? null : c * 9 / 5 + 32;
  })();

  const waveFt = num(oceanData?.wave_height_ft) ?? mToFt(oceanData?.wave_height);
  const swellFt = num(oceanData?.swell_height_ft) ?? mToFt(oceanData?.swell_height);
  const currentKt = num(oceanData?.current_speed_kt) ?? msToKt(oceanData?.current_speed);
  const currentDir = num(oceanData?.current_direction);
  const swellDir = num(oceanData?.swell_direction);
  const swellLabel = oceanData?.swell_direction_label || compassLabel(swellDir);
  const wavePeriod = num(oceanData?.wave_period);

  const seaState = (ft: number | null): { label: string; color: string } => {
    if (ft === null) return { label: 'Awaiting telemetry', color: '#64748b' };
    if (ft < 1) return { label: 'Calm / Glassy', color: '#22d3ee' };
    if (ft < 3) return { label: 'Slight', color: '#38bdf8' };
    if (ft < 6) return { label: 'Moderate', color: '#facc15' };
    if (ft < 10) return { label: 'Rough', color: '#fb923c' };
    if (ft < 16) return { label: 'Very Rough', color: '#f87171' };
    return { label: 'High / Dangerous', color: '#ef4444' };
  };
  const state = seaState(waveFt);

  const dailyForecast: any[] = Array.isArray(oceanData?.daily_forecast) ? oceanData.daily_forecast : [];
  const tides: any[] = Array.isArray(oceanData?.tides) ? oceanData.tides : (Array.isArray(oceanData?.tide_prediction) ? oceanData.tide_prediction : []);
  const vectors: any[] = Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : [];

  const MetricTile: React.FC<{ label: string; value: string; sub: string; accent: string; icon: React.ReactNode }> = ({ label, value, sub, accent, icon }) => (
    <div className="flex-1 min-w-[150px] rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 backdrop-blur">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">{label}</span>
        <span style={{ color: accent }}>{icon}</span>
      </div>
      <div className="text-2xl font-bold text-white tabular-nums leading-none">{value}</div>
      <div className="mt-2 text-xs text-slate-400 leading-snug">{sub}</div>
    </div>
  );

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-800/40 bg-gradient-to-r from-slate-900 via-cyan-950/40 to-slate-900 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300"><Waves size={22} /></div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Ocean Conditions Dashboard</h2>
            <p className="text-xs text-slate-400">
              {region.name} · {Math.abs(region.lat).toFixed(1)}°{region.lat >= 0 ? 'N' : 'S'}, {Math.abs(region.lon).toFixed(1)}°{region.lon >= 0 ? 'E' : 'W'}
              {lastUpdated ? ` · Updated ${lastUpdated}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={regionIdx}
            onChange={(e) => { setRegionIdx(Number(e.target.value)); setExpandedDay(null); }}
            className="bg-slate-800 border border-slate-600 text-slate-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500"
          >
            {REGIONS.map((r, i) => (<option key={r.name} value={i}>{r.name}</option>))}
          </select>
          <button
            onClick={() => setRefreshTick(t => t + 1)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-700/50 bg-amber-950/30 px-4 py-3">
          <div className="flex items-center gap-2 text-amber-300 text-sm"><AlertTriangle size={16} /> {error}</div>
          <button onClick={() => setRefreshTick(t => t + 1)} className="text-xs px-3 py-1.5 rounded-md bg-amber-600/80 hover:bg-amber-500 text-white font-medium">Retry</button>
        </div>
      )}

      {loading && !oceanData && (
        <div className="flex items-center justify-center gap-3 h-40 rounded-xl border border-slate-700/60 bg-slate-900/60 text-slate-400">
          <Loader2 size={20} className="animate-spin text-cyan-400" /> Acquiring live marine telemetry…
        </div>
      )}

      {!loading && !oceanData && !error && (
        <div className="flex items-center justify-center h-40 rounded-xl border border-slate-700/60 bg-slate-900/60 text-slate-500 text-sm">
          No marine observations available for this basin.
        </div>
      )}

      {oceanData && (
        <>
          <div className="flex flex-wrap gap-3">
            <MetricTile
              label="Sea Surface Temp"
              value={sstF === null ? '--' : `${sstF.toFixed(1)}°F`}
              sub={sstF === null ? 'Sensor offline' : `${((sstF - 32) * 5 / 9).toFixed(1)}°C · thermal surface layer`}
              accent="#38bdf8"
              icon={<Thermometer size={16} />}
            />
            <MetricTile
              label="Wave Height"
              value={waveFt === null ? '--' : `${waveFt.toFixed(1)} ft`}
              sub={<span style={{ color: state.color }}>{state.label}</span> as any}
              accent="#22d3ee"
              icon={<Waves size={16} />}
            />
            <MetricTile
              label="Wave Period"
              value={fmt(wavePeriod, 1, ' s')}
              sub={wavePeriod === null ? 'Sensor offline' : wavePeriod >= 12 ? 'Long-period groundswell' : wavePeriod >= 8 ? 'Mixed swell energy' : 'Short-period wind sea'}
              accent="#a78bfa"
              icon={<Timer size={16} />}
            />
            <MetricTile
              label="Swell"
              value={swellFt === null ? '--' : `${swellFt.toFixed(1)} ft`}
              sub={`From ${swellLabel}${swellDir !== null ? ` (${Math.round(swellDir)}°)` : ''}`}
              accent="#facc15"
              icon={<ArrowUpRight size={16} />}
            />
            <MetricTile
              label="Surface Current"
              value={currentKt === null ? '--' : `${currentKt.toFixed(2)} kt`}
              sub={`Setting ${compassLabel(currentDir)}${currentDir !== null ? ` @ ${Math.round(currentDir)}°` : ''}`}
              accent="#34d399"
              icon={<Navigation2 size={16} style={{ transform: `rotate(${currentDir ?? 0}deg)` }} />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-xl border border-slate-700/60 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2"><Activity size={15} className="text-cyan-400" /> Basin Current Vectors</h3>
                <span className="text-[10px] uppercase tracking-wider text-slate-500">{vectors.length} sample points</span>
              </div>
              {vectors.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">Current vector telemetry unavailable for this basin.</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {vectors.map((v: any, i: number) => {
                    const kt = num(v.speed_kt) ?? msToKt(v.speed);
                    const dir = num(v.direction_deg);
                    return (
                      <div key={i} className="flex items-center gap-2 rounded-lg border border-slate-700/50 bg-slate-800/60 px-3 py-2">
                        <Navigation2 size={16} className="text-emerald-400 shrink-0" style={{ transform: `rotate(${dir ?? 0}deg)` }} />
                        <div className="leading-tight">
                          <div className="text-xs text-slate-200 tabular-nums">{kt === null ? '--' : kt.toFixed(2)} kt · {compassLabel(dir)}</div>
                          <div className="text-[10px] text-slate-500 tabular-nums">{fmt(v.lat, 0)}°, {fmt(v.lon, 0)}°</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {typeof oceanData?.persona_analysis === 'string' && oceanData.persona_analysis.length > 0 && (
                <div className="mt-4 rounded-lg border border-cyan-900/50 bg-cyan-950/20 p-3">
                  <div className="text-[10px] uppercase tracking-widest text-cyan-400 font-semibold mb-1.5 flex items-center gap-1.5"><Anchor size={12} /> Marin Kai — Marine Briefing</div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">{oceanData.persona_analysis}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3"><Droplets size={15} className="text-blue-400" /> Tide Prediction · 7 Days</h3>
              {tides.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">No tide station harmonics available for this open-ocean point. Select a coastal basin for tidal extremes.</div>
              ) : (
                <div className="flex flex-col gap-2 max-h-[280px] overflow-y-auto pr-1">
                  {tides.slice(0, 7).map((t: any, i: number) => {
                    const events: any[] = Array.isArray(t.events) ? t.events : (Array.isArray(t.extremes) ? t.extremes : []);
                    return (
                      <div key={i} className="rounded-lg border border-slate-700/50 bg-slate-800/50 px-3 py-2">
                        <div className="text-xs font-semibold text-slate-200 mb-1">{t.date || t.day || `Day ${i + 1}`}</div>
                        {events.length === 0 ? (
                          <div className="text-[11px] text-slate-500">High {t.high_time || '--'} · Low {t.low_time || '--'}</div>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            {events.map((ev: any, j: number) => {
                              const isHigh = String(ev.type || ev.state || '').toLowerCase().includes('high');
                              return (
                                <div key={j} className="flex items-center justify-between text-[11px]">
                                  <span className={isHigh ? 'text-cyan-300' : 'text-slate-400'}>{isHigh ? '▲ High' : '▼ Low'}</span>
                                  <span className="text-slate-300 tabular-nums">{ev.time || '--'} · {fmt(ev.height_ft ?? ev.height, 1, ' ft')}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3"><CalendarDays size={15} className="text-cyan-400" /> 7-Day Marine Forecast</h3>
            {dailyForecast.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">Extended marine forecast telemetry unavailable.</div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {dailyForecast.slice(0, 7).map((d: any, i: number) => {
                  const wh = num(d.wave_height_ft) ?? mToFt(d.wave_height);
                  const ws = num(d.wind_speed_mph);
                  const vis = num(d.visibility_mi);
                  const tf = num(d.temp_f);
                  const open = expandedDay === i;
                  return (
                    <button
                      key={i}
                      onClick={() => setExpandedDay(open ? null : i)}
                      style={{ flex: '1 1 120px', minWidth: '120px' }}
                      className={`text-left rounded-lg border p-3 transition-colors ${open ? 'border-cyan-500 bg-cyan-950/40' : 'border-slate-700/50 bg-slate-800/50 hover:border-cyan-700'}`}
                    >
                      <div className="text-[11px] font-semibold text-slate-200 truncate">{d.date || d.day || `Day ${i + 1}`}</div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-cyan-300">
                        <Waves size={13} />
                        <span className="text-base font-bold tabular-nums">{wh === null ? '--' : wh.toFixed(1)}</span>
                        <span className="text-[10px] text-slate-500">ft</span>
                      </div>
                      <div className="mt-1 text-[10px] text-slate-400 tabular-nums">Period {fmt(d.wave_period_s ?? d.wave_period, 1, 's')}</div>
                      <div className="text-[10px] text-slate-400 tabular-nums">Wind {ws === null ? '--' : Math.round(ws)} mph</div>
                      {open && (
                        <div className="mt-2 pt-2 border-t border-slate-700/60 space-y-0.5">
                          <div className="text-[10px] text-slate-300">Swell from {compassLabel(d.swell_direction_deg ?? d.swell_direction)}</div>
                          <div className="text-[10px] text-slate-300 tabular-nums">Visibility {vis === null ? '--' : vis.toFixed(1)} mi</div>
                          <div className="text-[10px] text-slate-300 tabular-nums">Water {tf === null ? '--' : tf.toFixed(1)}°F</div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
export default OceanicIntelligenceLayoutTopOcea_01;