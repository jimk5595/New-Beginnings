import React, { useCallback, useEffect, useRef, useState } from 'react';



const PlanetaryExplorerAndStarMapLayou_01:  React.FC = () => {
  const MODULE = 'weather_and_planetary_intelligence';
  const BASE = `/api/${MODULE}`;

  type PlanetRow = {
    name: string; ra: number; dec: number; magnitude: number; symbol: string;
    rise?: string; set?: string; visible_tonight?: boolean; best_viewing?: string;
    constellation?: string; altitude_deg?: number; azimuth_deg?: number; distance_au?: number;
  };
  type MoonInfo = {
    phase_name?: string; illumination?: number; moonrise?: string; moonset?: string;
    age_days?: number; distance_km?: number; next_full?: string; next_new?: string;
  };
  type IssPass = {
    time_str?: string; duration_s?: number; max_altitude_deg?: number;
    start_direction?: string; end_direction?: string; magnitude?: number; risetime?: number;
  };
  type SkyEvent = { title?: string; date?: string; type?: string; detail?: string; description?: string };
  type Shower = { name?: string; peak_date?: string; zhr?: number; radiant?: string; active?: boolean; velocity_kms?: number };

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locLabel, setLocLabel] = useState<string>('');
  const [locError, setLocError] = useState<string | null>(null);
  const [planets, setPlanets] = useState<PlanetRow[]>([]);
  const [moon, setMoon] = useState<MoonInfo>({});
  const [passes, setPasses] = useState<IssPass[]>([]);
  const [events, setEvents] = useState<SkyEvent[]>([]);
  const [showers, setShowers] = useState<Shower[]>([]);
  const [narrative, setNarrative] = useState<string>('');
  const [issNow, setIssNow] = useState<{ lat: number; lon: number } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [tick, setTick] = useState<number>(0);

  const issMapRef = React.useRef<any>(null);
  const issMarkerRef = React.useRef<any>(null);
  const issNodeRef = React.useRef<HTMLDivElement | null>(null);

  const num = (v: any, d = 2): string => (typeof v === 'number' && isFinite(v) ? v.toFixed(d) : '—');
  const compass = (deg: any): string => {
    if (typeof deg !== 'number' || !isFinite(deg)) return '—';
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
  };
  const dur = (s: any): string => {
    if (typeof s !== 'number' || !isFinite(s) || s <= 0) return '—';
    const m = Math.floor(s / 60); const r = Math.round(s % 60);
    return `${m}m ${r}s`;
  };
  const clockFromUnix = (u: any): string => {
    if (typeof u !== 'number' || !isFinite(u) || u <= 0) return '—';
    return new Date(u * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const fetchAll = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setTimedOut(false);
    const fails: string[] = [];
    const q = `?lat=${lat}&lon=${lon}`;
    const grab = async (path: string, label: string): Promise<any> => {
      try {
        const res = await fetch(`${BASE}${path}`);
        if (!res.ok) { fails.push(label); return null; }
        return await res.json();
      } catch { fails.push(label); return null; }
    };
    const [pRes, mRes, iRes, eRes, sRes] = await Promise.all([
      grab(`/astronomy/planets${q}`, 'planet ephemeris'),
      grab(`/astronomy/moon${q}`, 'lunar telemetry'),
      grab(`/astronomy/iss-passes${q}`, 'ISS pass predictions'),
      grab(`/astronomy/events${q}`, 'sky event calendar'),
      grab(`/astronomy/meteor-showers`, 'meteor shower catalog'),
    ]);
    setPlanets(Array.isArray(pRes?.planets) ? pRes.planets : Array.isArray(pRes) ? pRes : []);
    setMoon(mRes && typeof mRes === 'object' ? (mRes.moon ?? mRes) : {});
    setPasses(Array.isArray(iRes?.passes) ? iRes.passes : Array.isArray(iRes) ? iRes : []);
    setEvents(Array.isArray(eRes?.events) ? eRes.events : Array.isArray(eRes) ? eRes : []);
    setShowers(Array.isArray(sRes?.showers) ? sRes.showers : Array.isArray(sRes) ? sRes : []);
    const narr = pRes?.persona_analysis || mRes?.persona_analysis || eRes?.persona_analysis || '';
    setNarrative(typeof narr === 'string' ? narr.replace(/\*\*(.*?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').trim() : '');
    if (typeof pRes?.city === 'string' && pRes.city) {
      setLocLabel(pRes.state ? `${pRes.city}, ${pRes.state}` : `${pRes.city}${pRes.country ? ', ' + pRes.country : ''}`);
    }
    setErrors(fails);
    setUpdatedAt(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    setLoading(false);
  }, []);

  useEffect(() => {
    const guard = setTimeout(() => { setLoading(false); setTimedOut(true); }, 10000);
    if (!navigator.geolocation) {
      setLocError('Geolocation unsupported — search a city to compute tonight\'s sky.');
      setLoading(false); clearTimeout(guard); return () => clearTimeout(guard);
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setCoords(c);
        setLocLabel(`${c.lat.toFixed(3)}°, ${c.lon.toFixed(3)}°`);
        fetchAll(c.lat, c.lon);
        clearTimeout(guard);
      },
      () => {
        setLocError('Location access denied — enter your city above to load tonight\'s sky.');
        setLoading(false); clearTimeout(guard);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    return () => clearTimeout(guard);
  }, [fetchAll]);

  useEffect(() => {
    if (!coords) return;
    const id = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(id);
  }, [coords]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch('http://api.open-notify.org/iss-now.json');
        if (!r.ok) return;
        const j = await r.json();
        const la = parseFloat(j?.iss_position?.latitude);
        const lo = parseFloat(j?.iss_position?.longitude);
        if (alive && isFinite(la) && isFinite(lo)) setIssNow({ lat: la, lon: lo });
      } catch { /* live tracker degrades silently */ }
    })();
    return () => { alive = false; };
  }, [tick]);

  const issCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    issNodeRef.current = node;
    if (!node || issMapRef.current) return;
    const Lg = (window as any).L;
    if (!Lg) return;
    const map = Lg.map(node, { zoomControl: false, scrollWheelZoom: false, attributionControl: false }).setView([0, 0], 1);
    Lg.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 6 }).addTo(map);
    issMapRef.current = map;
    setTimeout(() => issMapRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    if (!Lg || !issMapRef.current || !issNow) return;
    if (issMarkerRef.current) issMapRef.current.removeLayer(issMarkerRef.current);
    const icon = Lg.divIcon({
      className: '',
      html: '<div style="width:14px;height:14px;border-radius:50%;background:#38bdf8;box-shadow:0 0 12px #38bdf8;border:2px solid #0f172a"></div>',
      iconSize: [14, 14],
    });
    issMarkerRef.current = Lg.marker([issNow.lat, issNow.lon], { icon, interactive: false }).addTo(issMapRef.current);
    issMapRef.current.setView([issNow.lat, issNow.lon], issMapRef.current.getZoom());
  }, [issNow]);

  const runSearch = async () => {
    const term = search.trim();
    if (!term || searching) return;
    setSearching(true);
    try {
      if (res.ok) {
        const hit = Array.isArray(j?.results) ? j.results[0] : j;
        if (isFinite(la) && isFinite(lo)) {
          setCoords({ lat: la, lon: lo });
          setLocLabel(hit?.name ? `${hit.name}${hit?.state ? ', ' + hit.state : hit?.country ? ', ' + hit.country : ''}` : `${la.toFixed(3)}°, ${lo.toFixed(3)}°`);
          setLocError(null);
          await fetchAll(la, lo);
        } else { setLocError(`No coordinates resolved for "${term}".`); }
      } else { setLocError(`Geocoding failed for "${term}".`); }
    } catch { setLocError(`Geocoding unavailable for "${term}".`); }
    finally { setSearching(false); }
  };

  const visible = planets.filter((p) => p.visible_tonight === true);
  const hidden = planets.filter((p) => p.visible_tonight !== true);
  const ordered = [...visible].sort((a, b) => (a.magnitude ?? 99) - (b.magnitude ?? 99));
  const activeShowers = showers.filter((s) => s.active === true);
  const illum = typeof moon.illumination === 'number' ? Math.max(0, Math.min(100, moon.illumination)) : null;

  const planetColor = (name: string): string => {
    const k = name.toLowerCase();
    if (k.includes('mercury')) return '#a3a3a3';
    if (k.includes('venus')) return '#fde68a';
    if (k.includes('mars')) return '#f87171';
    if (k.includes('jupiter')) return '#fbbf24';
    if (k.includes('saturn')) return '#fcd34d';
    if (k.includes('uranus')) return '#67e8f9';
    if (k.includes('neptune')) return '#60a5fa';
    return '#cbd5e1';
  };

  const badge = (txt: string, tone: 'ok' | 'warn' | 'info') => {
    return <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold tracking-wide uppercase ${map[tone]}`}>{txt}</span>;
  };

  return (
    <div className="w-full min-h-screen bg-slate-950 text-slate-200 overflow-y-auto" style={{ fontFamily: 'ui-sans-serif, system-ui' }}>
      <div className="w-full px-4 py-5 md:px-6" style={{ maxWidth: '100%' }}>

        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2">
              <span style={{ color: '#a78bfa' }}>✦</span> Tonight&apos;s Sky — Planetary Explorer &amp; Star Map
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {locLabel ? <>Observer: <span className="text-slate-200 font-medium">{locLabel}</span></> : 'Awaiting observer location'}
              {updatedAt && <> · computed {updatedAt}</>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') runSearch(); }}
              placeholder="City or observatory…"
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm w-52 focus:outline-none focus:border-violet-500 text-slate-100 placeholder-slate-500"
            />
            <button onClick={runSearch} disabled={searching}
              className="px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors">
              {searching ? 'Resolving…' : 'Set Location'}
            </button>
            <button onClick={() => coords && fetchAll(coords.lat, coords.lon)} disabled={!coords || loading}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-sm font-medium transition-colors">
              {loading ? 'Computing…' : 'Recompute'}
            </button>
          </div>
        </div>

        {locError && (
          <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            📍 {locError}
          </div>
        )}
        {timedOut && loading === false && planets.length === 0 && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-3">
            <span>Sky computation did not complete within 10 seconds.</span>
            <button onClick={() => coords && fetchAll(coords.lat, coords.lon)} className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold">Retry</button>
          </div>
        )}
        {errors.length > 0 && !loading && (
          <div className="mb-4 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs text-slate-400">
            Partial telemetry — unavailable: {errors.join(', ')}. Remaining channels rendered from live sources.
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          {[
            { label: 'Planets Visible Tonight', value: loading ? '…' : String(visible.length), sub: `${planets.length} tracked bodies`, tone: '#a78bfa' },
            { label: 'Moon Illumination', value: illum === null ? '—' : `${Math.round(illum)}%`, sub: moon.phase_name || 'phase pending', tone: '#fcd34d' },
            { label: 'ISS Passes Tonight', value: loading ? '…' : String(passes.length), sub: passes.length ? `peak alt ${num(Math.max(...passes.map((p) => p.max_altitude_deg ?? 0)), 0)}°` : 'no bright passes', tone: '#38bdf8' },
            { label: 'Active Meteor Showers', value: loading ? '…' : String(activeShowers.length), sub: activeShowers.length ? activeShowers.map((s) => s.name).filter(Boolean).slice(0, 2).join(', ') : 'none active', tone: '#34d399' },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">{c.label}</div>
              <div className="text-2xl font-bold mt-1" style={{ color: c.tone }}>{c.value}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">{c.sub}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-white text-sm">Visible Planets &amp; Best Viewing Windows</h3>
              {badge(`${ordered.length} above horizon`, ordered.length ? 'ok' : 'warn')}
            </div>
            <div className="divide-y divide-slate-800/70">
              {loading && planets.length === 0 && (
                <div className="px-4 py-6 text-sm text-slate-400 animate-pulse">Computing ephemerides for your horizon…</div>
              )}
              {!loading && ordered.length === 0 && (
                <div className="px-4 py-6 text-sm text-slate-400">
                  No planets above the horizon in tonight&apos;s window{hidden.length ? ` — ${hidden.length} bodies below horizon.` : '.'}
                </div>
              )}
              {ordered.map((p) => {
                const open = expanded === p.name;
                return (
                  <div key={p.name}>
                    <button onClick={() => setExpanded(open ? null : p.name)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-800/40 transition-colors flex items-center gap-3">
                      <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-base font-bold border"
                        style={{ borderColor: planetColor(p.name), color: planetColor(p.name), background: 'rgba(15,23,42,0.8)' }}>
                        {p.symbol || p.name.charAt(0)}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold text-slate-100 text-sm">{p.name}</span>
                        <span className="block text-[11px] text-slate-500 truncate">
                          {p.constellation ? `in ${p.constellation} · ` : ''}mag {num(p.magnitude, 1)} · alt {num(p.altitude_deg, 0)}° {compass(p.azimuth_deg)}
                        </span>
                      </span>
                      <span className="text-right shrink-0">
                        <span className="block text-[11px] text-violet-300 font-medium">{p.best_viewing || 'see details'}</span>
                        <span className="block text-[10px] text-slate-500">rise {p.rise || '—'} · set {p.set || '—'}</span>
                      </span>
                      <span className="text-slate-600 text-xs ml-1">{open ? '▾' : '▸'}</span>
                    </button>
                    {open && (
                      <div className="px-4 pb-4 pt-1 grid grid-cols-2 md:grid-cols-4 gap-2 bg-slate-950/50">
                        {[
                          ['Right Ascension', `${num(p.ra, 3)} h`],
                          ['Declination', `${num(p.dec, 2)}°`],
                          ['Altitude', `${num(p.altitude_deg, 1)}°`],
                          ['Azimuth', `${num(p.azimuth_deg, 1)}° ${compass(p.azimuth_deg)}`],
                          ['Apparent Magnitude', num(p.magnitude, 2)],
                          ['Distance', typeof p.distance_au === 'number' ? `${p.distance_au.toFixed(3)} AU` : '—'],
                          ['Rise', p.rise || '—'],
                          ['Set', p.set || '—'],
                        ].map(([k, v]) => (
                          <div key={k} className="rounded-lg bg-slate-900/70 border border-slate-800 px-2.5 py-2">
                            <div className="text-[9px] uppercase tracking-wider text-slate-500">{k}</div>
                            <div className="text-xs font-semibold text-slate-200 mt-0.5">{v}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {!loading && hidden.length > 0 && (
                <div className="px-4 py-3 text-[11px] text-slate-500">
                  Below horizon tonight: {hidden.map((p) => p.name).join(', ')}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <h3 className="font-semibold text-white text-sm mb-3 flex items-center gap-2">🌙 Lunar Conditions</h3>
              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 rounded-full border border-slate-700 overflow-hidden shrink-0" style={{ background: '#0b1120' }}>
                  <div className="absolute inset-y-0 left-0" style={{ width: `${illum ?? 0}%`, background: 'linear-gradient(90deg,#fef3c7,#fde68a)' }} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-amber-200">{moon.phase_name || 'Phase unavailable'}</div>
                  <div className="text-[11px] text-slate-400">{illum === null ? 'illumination —' : `${illum.toFixed(1)}% illuminated`}</div>
                  <div className="text-[11px] text-slate-500">{typeof moon.age_days === 'number' ? `age ${moon.age_days.toFixed(1)} d` : ''}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {[['Moonrise', moon.moonrise], ['Moonset', moon.moonset], ['Next Full', moon.next_full], ['Next New', moon.next_new]].map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-2">
                    <div className="text-[9px] uppercase tracking-wider text-slate-500">{k}</div>
                    <div className="text-xs font-semibold text-slate-200 mt-0.5">{(v as string) || '—'}</div>
                  </div>
                ))}
              </div>
              {typeof moon.distance_km === 'number' && (
                <div className="mt-2 text-[11px] text-slate-500">Distance {Math.round(moon.distance_km).toLocaleString()} km{moon.distance_km < 363300 ? ' · near perigee (supermoon geometry)' : moon.distance_km > 405500 ? ' · near apogee' : ''}</div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <h3 className="font-semibold text-white text-sm">🛰 ISS Passes Tonight</h3>
                {badge(`${passes.length} predicted`, passes.length ? 'info' : 'warn')}
              </div>
              <div className="divide-y divide-slate-800/70 max-h-64 overflow-y-auto">
                {passes.length === 0 && <div className="px-4 py-4 text-xs text-slate-400">{loading ? 'Predicting visible passes…' : 'No bright ISS passes predicted for this location tonight.'}</div>}
                {passes.map((p, i) => (
                  <div key={`${p.time_str || p.risetime || i}`} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-sky-300">{p.time_str || clockFromUnix(p.risetime)}</span>
                      <span className="text-[11px] text-slate-400">{dur(p.duration_s)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {p.start_direction || '—'} → {p.end_direction || '—'} · max alt {num(p.max_altitude_deg, 0)}°
                      {typeof p.magnitude === 'number' ? ` · mag ${p.magnitude.toFixed(1)}` : ''}
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-800 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2 flex items-center justify-between">
                  <span>Live Sub-Satellite Point</span>
                  <span className="text-sky-400">{issNow ? `${issNow.lat.toFixed(2)}°, ${issNow.lon.toFixed(2)}°` : 'acquiring…'}</span>
                </div>
                <div ref={issCallbackRef} style={{ height: '200px', width: '100%', borderRadius: '0.5rem', overflow: 'hidden', background: '#0b1120' }} />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-white text-sm">✨ Special Events — Conjunctions &amp; Oppositions</h3>
              {badge(`${events.length} logged`, events.length ? 'ok' : 'warn')}
            </div>
            <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
              {events.length === 0 && <div className="px-4 py-4 text-xs text-slate-400">{loading ? 'Loading event calendar…' : 'No conjunctions, oppositions or notable events in the current window.'}</div>}
              {events.map((e, i) => (
                <div key={`${e.title || 'evt'}-${i}`} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100">{e.title || 'Sky event'}</span>
                    {e.type ? badge(e.type, e.type.toLowerCase().includes('opposition') ? 'ok' : 'info') : null}
                  </div>
                  <div className="text-[11px] text-violet-300 mt-0.5">{e.date || ''}</div>
                  {(e.detail || e.description) && <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">{e.detail || e.description}</div>}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-white text-sm">☄ Meteor Showers</h3>
              {badge(`${activeShowers.length} active now`, activeShowers.length ? 'ok' : 'warn')}
            </div>
            <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
              {showers.length === 0 && <div className="px-4 py-4 text-xs text-slate-400">{loading ? 'Loading shower catalog…' : 'Meteor shower catalog unavailable.'}</div>}
              {[...showers].sort((a, b) => Number(b.active === true) - Number(a.active === true)).map((s, i) => (
                <div key={`${s.name || 'sh'}-${i}`} className="px-4 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                      {s.name || 'Shower'} {s.active ? badge('active', 'ok') : null}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      peak {s.peak_date || '—'}{s.radiant ? ` · radiant ${s.radiant}` : ''}{typeof s.velocity_kms === 'number' ? ` · ${s.velocity_kms.toFixed(0)} km/s` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold text-emerald-300">{typeof s.zhr === 'number' ? Math.round(s.zhr) : '—'}</div>
                    <div className="text-[9px] uppercase tracking-wider text-slate-500">ZHR</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {narrative && (
          <div className="mt-4 rounded-xl border border-violet-500/30 bg-violet-500/5 p-4">
            <div className="text-[10px] uppercase tracking-wider text-violet-300 font-semibold mb-2">Bonnie Kensington — Astronomical Briefing</div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{narrative}</p>
          </div>
        )}

        <div className="mt-4 text-[10px] text-slate-600">
          Ephemerides computed for observer horizon · ISS ground track refreshes every 5s · all times local unless marked UTC.
        </div>
      </div>
    </div>
  );
};
export default PlanetaryExplorerAndStarMapLayou_01;