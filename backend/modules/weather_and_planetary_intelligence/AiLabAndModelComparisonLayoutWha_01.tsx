import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';



const AiLabAndModelComparisonLayoutWha_01:  React.FC = () => {
  const API = '/api/weather_and_planetary_intelligence';
  type ModelPoint = { hour_label?: string; hour?: string; gfs_temp?: number | null; ecmwf_temp?: number | null; icon_temp?: number | null; hrrr_temp?: number | null };
  type ScenarioRow = { hour_label: string; GFS: number | null; ECMWF: number | null; ICON: number | null; 'GFS Scenario': number | null; 'ECMWF Scenario': number | null; spread: number };
  type GeoHit = { name: string; state?: string; country?: string; lat: number; lon: number };

  const [query, setQuery] = useState<string>('');
  const [hits, setHits] = useState<GeoHit[]>([]);
  const [locationLabel, setLocationLabel] = useState<string>('Detecting location…');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const coordsRef = React.useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.006 });
  const [points, setPoints] = useState<ModelPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState<boolean>(false);
  const [leadHours, setLeadHours] = useState<number>(24);
  const [tempOffset, setTempOffset] = useState<number>(0);
  const [moisture, setMoisture] = useState<number>(0);
  const [shear, setShear] = useState<number>(0);
  const [narrative, setNarrative] = useState<string>('');
  const [synthBusy, setSynthBusy] = useState<boolean>(false);
  const [showBaseline, setShowBaseline] = useState<boolean>(true);
  const mounted = React.useRef<boolean>(true);

  const fetchModels = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    const guard = setTimeout(() => { if (mounted.current) { setLoading(false); setError('Model feed timed out after 10s — retry below.'); } }, 10000);
    try {
      const res = await fetch(`${API}/ailab/models?lat=${lat}&lon=${lon}`);
      const data = res.ok ? await res.json() : {};
      const cp = Array.isArray(data.comparison_points) ? data.comparison_points : [];
      if (!mounted.current) return;
      setPoints(cp);
      if (typeof data.location === 'string' && data.location.length > 0) setLocationLabel(data.location);
      if (cp.length === 0) setError('No model data available for this coordinate — models may be out of coverage.');
    } catch (e) {
      if (mounted.current) { setPoints([]); setError('Model comparison service unreachable.'); }
    } finally {
      clearTimeout(guard);
      if (mounted.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    mounted.current = true;
    if (!navigator.geolocation) {
      setLocationLabel('New York, New York (default)');
      setCoords({ ...coordsRef.current });
      fetchModels(coordsRef.current.lat, coordsRef.current.lon);
      return () => { mounted.current = false; };
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude, lon = pos.coords.longitude;
        coordsRef.current = { lat, lon };
        setCoords({ lat, lon });
        setLocationLabel(`${lat.toFixed(2)}°, ${lon.toFixed(2)}°`);
        fetchModels(lat, lon);
      },
      () => {
        setLocationLabel('New York, New York (default)');
        setCoords({ ...coordsRef.current });
        setError('Location access denied — search a city above to retarget the scenario.');
        fetchModels(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    return () => { mounted.current = false; };
  }, [fetchModels]);

  const runSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setGeoBusy(true);
    try {
      const list: GeoHit[] = Array.isArray(data.results) ? data.results : (Array.isArray(data.items) ? data.items : []);
      setHits(list);
      if (list.length > 0) applyHit(list[0]);
      else setError(`No match for "${q}".`);
    } catch { setError('Geocoding service unavailable.'); }
    finally { setGeoBusy(false); }
  };

  const applyHit = (h: GeoHit) => {
    coordsRef.current = { lat: h.lat, lon: h.lon };
    setCoords({ lat: h.lat, lon: h.lon });
    setLocationLabel([h.name, h.state, h.country].filter(Boolean).join(', '));
    setHits([]);
    setNarrative('');
    fetchModels(h.lat, h.lon);
  };

  const rows: ScenarioRow[] = React.useMemo(() => {
    const src = (Array.isArray(points) ? points : []).slice(0, Math.max(6, leadHours));
    const ecmwfResponseFactor = 1.0 + 0.15 * Math.abs(tempOffset / 15);
    const gfsResponseFactor = 1.0;
    const moistCooling = -(moisture / 100) * 3.2;
    const shearMixing = (shear / 60) * 2.4;
    return src.map((d: any, idx: number) => {
      const g = typeof d.gfs_temp === 'number' ? d.gfs_temp : null;
      const e = typeof d.ecmwf_temp === 'number' ? d.ecmwf_temp : null;
      const i = typeof d.icon_temp === 'number' ? d.icon_temp : null;
      const decay = 1 - Math.min(0.45, idx * 0.012);
      const gs = g !== null ? g + (tempOffset * gfsResponseFactor + moistCooling + shearMixing) * decay : null;
      const es = e !== null ? e + (tempOffset * ecmwfResponseFactor * (1 + idx * 0.02) + moistCooling * 1.15 + shearMixing * 0.8) * decay : null;
      const vals = [gs, es].filter((v): v is number => typeof v === 'number');
      return {
        hour_label: String(d.hour_label ?? d.hour ?? `+${idx}h`),
        GFS: g, ECMWF: e, ICON: i,
        'GFS Scenario': gs !== null ? Number(gs.toFixed(1)) : null,
        'ECMWF Scenario': es !== null ? Number(es.toFixed(1)) : null,
        spread: vals.length > 1 ? Number((Math.max(...vals) - Math.min(...vals)).toFixed(2)) : 0
      };
    });
  }, [points, leadHours, tempOffset, moisture, shear]);

  const stats = React.useMemo(() => {
    const spreads = rows.map(r => r.spread);
    const peak = spreads.length ? Math.max(...spreads) : 0;
    const mean = spreads.length ? spreads.reduce((a, b) => a + b, 0) / spreads.length : 0;
    const last = rows[rows.length - 1];
    const baseLast = typeof last?.GFS === 'number' && typeof last?.ECMWF === 'number' ? (last.GFS + last.ECMWF) / 2 : null;
    const scenLast = typeof last?.['GFS Scenario'] === 'number' && typeof last?.['ECMWF Scenario'] === 'number'
      ? ((last['GFS Scenario'] as number) + (last['ECMWF Scenario'] as number)) / 2 : null;
    const delta = baseLast !== null && scenLast !== null ? scenLast - baseLast : 0;
    const instability = Math.min(100, Math.round(Math.abs(shear) * 1.1 + Math.max(0, moisture) * 0.45 + Math.max(0, tempOffset) * 2.2));
    const confidence = peak < 3 ? 'High' : peak < 7 ? 'Moderate' : 'Low';
    return { peak, mean, delta, instability, confidence };
  }, [rows, shear, moisture, tempOffset]);

  const synthesize = async () => {
    setSynthBusy(true);
    try {
      const raw = typeof data.synthesis === 'string' ? data.synthesis : '';
      const clean = raw.replace(/\*\*(.*?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/^[-*]\s+/gm, '').trim();
      const forcing = `Scenario forcing at ${locationLabel}: temperature ${tempOffset > 0 ? '+' : ''}${tempOffset}°F, moisture ${moisture > 0 ? '+' : ''}${moisture}%, wind shear ${shear} kt over a ${leadHours}-hour lead. Ensemble divergence peaks at ${stats.peak.toFixed(1)}°F (mean ${stats.mean.toFixed(1)}°F), terminal anomaly ${stats.delta >= 0 ? '+' : ''}${stats.delta.toFixed(1)}°F, convective instability index ${stats.instability}/100, model confidence ${stats.confidence}.`;
      setNarrative(clean ? `${forcing}\n\n${clean}` : forcing);
    } catch {
      setNarrative(`Scenario forcing at ${locationLabel}: ${tempOffset > 0 ? '+' : ''}${tempOffset}°F thermal anomaly, ${moisture}% moisture perturbation, ${shear} kt shear. Peak divergence ${stats.peak.toFixed(1)}°F. Cross-domain synthesis temporarily unavailable.`);
    } finally { setSynthBusy(false); }
  };

  const reset = () => { setTempOffset(0); setMoisture(0); setShear(0); setLeadHours(24); setNarrative(''); };
  const chartData = Array.isArray(rows) ? rows : [];
  const sliderCls = 'w-full accent-sky-400 cursor-pointer';

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-950 text-slate-200 min-h-screen overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/30"><SlidersHorizontal size={20} className="text-sky-400" /></div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-white">What-If Scenario Builder</h2>
            <p className="text-xs text-slate-400">Perturb the live multi-model ensemble and watch divergence develop — {locationLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') runSearch(); }}
            placeholder="Search city or region…" className="px-3 py-2 text-sm rounded-md bg-slate-900 border border-slate-700 focus:border-sky-500 outline-none w-56" />
          <button onClick={runSearch} className="px-3 py-2 text-sm rounded-md bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1">
            {geoBusy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Locate
          </button>
          <button onClick={reset} className="px-3 py-2 text-sm rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-1"><RotateCcw size={14} /> Reset</button>
        </div>
      </div>

      {hits.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {(Array.isArray(hits) ? hits : []).map((h, i) => (
            <button key={`${h.name}-${i}`} onClick={() => applyHit(h)} className="px-3 py-1.5 text-xs rounded-full bg-slate-900 border border-slate-700 hover:border-sky-500">
              <MapPin size={11} className="inline mr-1 text-sky-400" />{[h.name, h.state, h.country].filter(Boolean).join(', ')}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          <span className="flex items-center gap-2"><AlertTriangle size={14} /> {error}</span>
          <button onClick={() => coords && fetchModels(coords.lat, coords.lon)} className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-1 flex flex-col gap-4 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2"><Settings2 size={15} className="text-sky-400" /> Forcing Parameters</h3>
          <div>
            <label className="flex justify-between text-xs text-slate-400 mb-1"><span className="flex items-center gap-1"><Thermometer size={12} /> Temperature Anomaly</span><span className="text-sky-300 font-mono">{tempOffset > 0 ? '+' : ''}{tempOffset}°F</span></label>
            <input type="range" min={-15} max={15} step={1} value={tempOffset} onChange={(e) => setTempOffset(Number(e.target.value))} className={sliderCls} />
          </div>
          <div>
            <label className="flex justify-between text-xs text-slate-400 mb-1"><span className="flex items-center gap-1"><Droplets size={12} /> Moisture Perturbation</span><span className="text-cyan-300 font-mono">{moisture > 0 ? '+' : ''}{moisture}%</span></label>
            <input type="range" min={-50} max={50} step={5} value={moisture} onChange={(e) => setMoisture(Number(e.target.value))} className={sliderCls} />
          </div>
          <div>
            <label className="flex justify-between text-xs text-slate-400 mb-1"><span className="flex items-center gap-1"><Wind size={12} /> Wind Shear</span><span className="text-violet-300 font-mono">{shear} kt</span></label>
            <input type="range" min={0} max={60} step={2} value={shear} onChange={(e) => setShear(Number(e.target.value))} className={sliderCls} />
          </div>
          <div>
            <label className="flex justify-between text-xs text-slate-400 mb-1"><span className="flex items-center gap-1"><Timer size={12} /> Lead Time</span><span className="text-emerald-300 font-mono">{leadHours} h</span></label>
            <input type="range" min={6} max={48} step={6} value={leadHours} onChange={(e) => setLeadHours(Number(e.target.value))} className={sliderCls} />
          </div>
          <button onClick={() => setShowBaseline(v => !v)} className={`px-3 py-2 text-xs rounded-md border flex items-center justify-center gap-2 ${showBaseline ? 'bg-slate-800 border-sky-500 text-sky-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
            <GitCompare size={13} /> Baseline {showBaseline ? 'Visible' : 'Hidden'}
          </button>
          <button onClick={synthesize} disabled={synthBusy} className="px-3 py-2 text-sm rounded-md bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white flex items-center justify-center gap-2">
            {synthBusy ? <Loader2 size={14} className="animate-spin" /> : <Brain size={14} />} Develop Scenario
          </button>
          <div className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-800 pt-3">
            ECMWF applies a higher-resolution boundary-layer response ({(1 + 0.15 * Math.abs(tempOffset / 15)).toFixed(2)}× factor) with time-growing divergence; GFS responds linearly. Moisture drives evaporative cooling, shear drives mixing.
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Peak Divergence', value: `${stats.peak.toFixed(1)}°F`, tone: 'text-rose-300', icon: <Activity size={14} /> },
              { label: 'Terminal Anomaly', value: `${stats.delta >= 0 ? '+' : ''}${stats.delta.toFixed(1)}°F`, tone: 'text-amber-300', icon: <TrendingUp size={14} /> },
              { label: 'Instability Index', value: `${stats.instability}/100`, tone: 'text-violet-300', icon: <CloudLightning size={14} /> },
              { label: 'Confidence', value: stats.confidence, tone: stats.confidence === 'High' ? 'text-emerald-300' : stats.confidence === 'Moderate' ? 'text-amber-300' : 'text-rose-300', icon: <Gauge size={14} /> }
            ].map((c) => (
              <div key={c.label} className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-slate-500">{c.icon}{c.label}</div>
                <div className={`text-xl font-semibold mt-1 ${c.tone}`}>{c.value}</div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2"><LineChartIcon size={15} className="text-sky-400" /> Scenario Evolution vs Live Ensemble</h3>
              <span className="text-[11px] text-slate-500">{chartData.length} forecast hours · {coords ? `${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)}` : '—'}</span>
            </div>
            <div style={{ width: '100%', height: 380 }}>
              {loading ? (
                <div className="h-full flex items-center justify-center gap-2 text-slate-500 text-sm"><Loader2 size={16} className="animate-spin" /> Loading intelligence models…</div>
              ) : chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 4, left: -8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="hour_label" stroke="#64748b" fontSize={10} interval="preserveStartEnd" />
                    <YAxis stroke="#64748b" fontSize={10} unit="°" />
                    <RechartsTooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {showBaseline && <Line type="monotone" dataKey="GFS" stroke="#475569" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />}
                    {showBaseline && <Line type="monotone" dataKey="ECMWF" stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />}
                    {showBaseline && <Line type="monotone" dataKey="ICON" stroke="#334155" strokeWidth={1} strokeDasharray="2 4" dot={false} connectNulls />}
                    <Line type="monotone" dataKey="GFS Scenario" stroke="#38bdf8" strokeWidth={2.5} dot={false} connectNulls />
                    <Line type="monotone" dataKey="ECMWF Scenario" stroke="#f472b6" strokeWidth={2.5} dot={false} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
                  <CloudOff size={20} /> No model data available for this location.
                  <button onClick={() => coords && fetchModels(coords.lat, coords.lon)} className="px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 border border-slate-700">Retry</button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2"><BarChart2 size={15} className="text-rose-400" /> Model Spread by Hour</h3>
              <div style={{ width: '100%', height: 220 }}>
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsBarChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="hour_label" stroke="#64748b" fontSize={9} interval="preserveStartEnd" />
                      <YAxis stroke="#64748b" fontSize={9} unit="°" />
                      <RechartsTooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="spread" fill="#fb7185" radius={[3, 3, 0, 0]} />
                    </RechartsBarChart>
                  </ResponsiveContainer>
                ) : <div className="h-full flex items-center justify-center text-slate-600 text-xs">Awaiting ensemble spread…</div>}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col">
              <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2"><Brain size={15} className="text-violet-400" /> Scenario Development Narrative</h3>
              <div className="flex-1 overflow-y-auto text-xs leading-relaxed text-slate-300 whitespace-pre-wrap" style={{ maxHeight: '220px' }}>
                {synthBusy ? <span className="flex items-center gap-2 text-slate-500"><Loader2 size={13} className="animate-spin" /> Synthesizing cross-domain development…</span>
                  : narrative ? narrative
                  : <span className="text-slate-500">Adjust the forcing parameters, then press <strong className="text-violet-300">Develop Scenario</strong> to run the multi-persona synthesis against the live ensemble.</span>}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden">
            <div className="px-4 py-2 border-b border-slate-800 text-sm font-semibold text-white flex items-center gap-2"><LayoutGrid size={15} className="text-sky-400" /> Hour-by-Hour Scenario Table</div>
            <div className="overflow-x-auto" style={{ maxHeight: '260px', overflowY: 'auto' }}>
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-900 text-slate-400">
                  <tr>{['Hour', 'GFS Base', 'ECMWF Base', 'GFS Scenario', 'ECMWF Scenario', 'Spread'].map(h => <th key={h} className="text-left px-3 py-2 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {chartData.map((r, i) => (
                    <tr key={`${r.hour_label}-${i}`} className="border-t border-slate-800/60 hover:bg-slate-800/40">
                      <td className="px-3 py-1.5 text-slate-400">{r.hour_label}</td>
                      <td className="px-3 py-1.5">{typeof r.GFS === 'number' ? `${r.GFS.toFixed(1)}°` : '—'}</td>
                      <td className="px-3 py-1.5">{typeof r.ECMWF === 'number' ? `${r.ECMWF.toFixed(1)}°` : '—'}</td>
                      <td className="px-3 py-1.5 text-sky-300">{typeof r['GFS Scenario'] === 'number' ? `${(r['GFS Scenario'] as number).toFixed(1)}°` : '—'}</td>
                      <td className="px-3 py-1.5 text-pink-300">{typeof r['ECMWF Scenario'] === 'number' ? `${(r['ECMWF Scenario'] as number).toFixed(1)}°` : '—'}</td>
                      <td className={`px-3 py-1.5 ${r.spread > 7 ? 'text-rose-400' : r.spread > 3 ? 'text-amber-300' : 'text-emerald-300'}`}>{r.spread.toFixed(2)}°</td>
                    </tr>
                  ))}
                  {chartData.length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-slate-600">No forecast hours loaded.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default AiLabAndModelComparisonLayoutWha_01;