import React, { useCallback, useEffect, useState } from 'react';



const WeatherLayoutSecondSectionT_02:  React.FC = () => {
  const [coords, setCoords] = React.useState<{ lat: number; lon: number } | null>(null);
  const [current, setCurrent] = React.useState<any>(null);
  const [hourly, setHourly] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [locationDenied, setLocationDenied] = React.useState<boolean>(false);
  const [query, setQuery] = React.useState<string>('');
  const [searching, setSearching] = React.useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = React.useState<string>('');
  const [compassAngle, setCompassAngle] = React.useState<number>(0);

  const API_BASE = '/api/weather_and_planetary_intelligence';

  const fetchDetails = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const [curRes, hrRes] = await Promise.all([
        fetch(`${API_BASE}/weather/current?lat=${lat}&lon=${lon}`),
        fetch(`${API_BASE}/weather/hourly?lat=${lat}&lon=${lon}`)
      ]);
      if (!curRes.ok) throw new Error(`Current conditions unavailable (${curRes.status})`);
      const curJson = await curRes.json();
      setCurrent(curJson);
      if (hrRes.ok) {
        const hrJson = await hrRes.json();
        const items = hrJson?.items ?? hrJson?.hourly ?? [];
        setHourly(Array.isArray(items) ? items : []);
      } else {
        setHourly([]);
      }
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (e: any) {
      setError(e?.message || 'Live data temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled && loading) {
        setLoading(false);
        setError('Data request timed out. Retry to reload live conditions.');
      }
    }, 10000);
    if (!navigator.geolocation) {
      setLocationDenied(true);
      setLoading(false);
      setError('Geolocation not supported — enter your city above.');
      return () => clearTimeout(timer);
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        fetchDetails(lat, lon);
      },
      () => {
        if (cancelled) return;
        setLocationDenied(true);
        setLoading(false);
        setError('📍 Location access denied — use the search bar to enter your city.');
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    return () => { cancelled = true; clearTimeout(timer); };
  }, [fetchDetails]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/weather/geocode?q=${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error('City lookup failed.');
      const json = await res.json();
      const hit = Array.isArray(json?.results) ? json.results[0] : json;
      if (hit && typeof hit.lat === 'number' && typeof hit.lon === 'number') {
        setCoords({ lat: hit.lat, lon: hit.lon });
        setLocationDenied(false);
        await fetchDetails(hit.lat, hit.lon);
      } else {
        setError('No matching city found. Try a different name.');
      }
    } catch (err: any) {
      setError(err?.message || 'City lookup failed.');
    } finally {
      setSearching(false);
    }
  };

  const num = (v: any): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
  const fmt = (v: any, digits = 0, suffix = ''): string => {
    const n = num(v);
    return n === null ? '--' : `${n.toFixed(digits)}${suffix}`;
  };

  const compassLabel = (deg: number | null): string => {
    if (deg === null) return '--';
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(((deg % 360) / 22.5)) % 16];
  };

  const windSpeed = num(current?.wind_speed_mph ?? current?.wind_speed);
  const windGust = num(current?.wind_gust_mph ?? current?.wind_gust);
  const windDeg = num(current?.wind_deg ?? current?.wind_dir);
  const humidity = num(current?.humidity);
  const dewPoint = num(current?.dew_point_f ?? current?.dew_point);
  const pressureRaw = num(current?.pressure_inhg ?? current?.pressure);
  const pressureInHg = pressureRaw !== null && pressureRaw > 200 ? pressureRaw * 0.02953 : pressureRaw;
  const pressureTrend: string = String(current?.pressure_trend ?? '').toLowerCase();
  const uvi = num(current?.uvi ?? current?.uv_index);
  const visibilityRaw = num(current?.visibility_mi ?? current?.visibility);
  const visibilityMi = visibilityRaw !== null && visibilityRaw > 100 ? visibilityRaw / 1609.34 : visibilityRaw;
  const aqi = num(current?.aqi ?? current?.air_quality_index);
  const pollenTree = num(current?.pollen_tree);
  const pollenGrass = num(current?.pollen_grass);
  const pollenRagweed = num(current?.pollen_ragweed);
  const firstHour = hourly.length > 0 ? hourly[0] : null;
  const precipChance = num(firstHour?.precip_chance ?? firstHour?.precip_chance_pct ?? current?.precip_chance);
  const precipAmount = num(current?.precip_today ?? current?.precip_amount_in ?? firstHour?.precip_amount);

  React.useEffect(() => {
    if (windDeg === null) return;
    let raf = 0;
    const start = performance.now();
    const from = compassAngle;
    const to = windDeg;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 700);
      const eased = 1 - Math.pow(1 - p, 3);
      setCompassAngle(from + (to - from) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [windDeg]);

  const uvRisk = (v: number | null) => {
    if (v === null) return { label: 'Awaiting telemetry', color: '#64748b', pct: 0 };
    if (v >= 11) return { label: 'Extreme — avoid sun', color: '#a855f7', pct: 100 };
    if (v >= 8) return { label: 'Very High — protect skin', color: '#ef4444', pct: 82 };
    if (v >= 6) return { label: 'High — SPF 30+', color: '#f97316', pct: 64 };
    if (v >= 3) return { label: 'Moderate — shade at noon', color: '#eab308', pct: 42 };
    return { label: 'Low — safe outdoors', color: '#22c55e', pct: 18 };
  };

  const aqiInfo = (v: number | null) => {
    if (v === null) return { label: 'Awaiting telemetry', rec: 'Air quality sensor offline.', color: '#64748b', pct: 0 };
    if (v <= 50) return { label: 'Good', rec: 'Ideal for outdoor activity and open windows.', color: '#22c55e', pct: (v / 300) * 100 };
    if (v <= 100) return { label: 'Moderate', rec: 'Unusually sensitive people should limit exertion.', color: '#eab308', pct: (v / 300) * 100 };
    if (v <= 150) return { label: 'Unhealthy (Sensitive)', rec: 'Asthma and heart conditions: reduce prolonged exertion.', color: '#f97316', pct: (v / 300) * 100 };
    if (v <= 200) return { label: 'Unhealthy', rec: 'Everyone should limit outdoor exertion; mask advised.', color: '#ef4444', pct: (v / 300) * 100 };
    if (v <= 300) return { label: 'Very Unhealthy', rec: 'Avoid outdoor activity. Keep windows closed.', color: '#a855f7', pct: (v / 300) * 100 };
    return { label: 'Hazardous', rec: 'Stay indoors with filtered air. Health emergency.', color: '#7f1d1d', pct: 100 };
  };

  const pollenLevel = (v: number | null) => {
    if (v === null) return { label: 'No data', color: '#64748b', pct: 0 };
    if (v >= 9.7) return { label: 'Very High', color: '#ef4444', pct: 100 };
    if (v >= 7.3) return { label: 'High', color: '#f97316', pct: 78 };
    if (v >= 4.9) return { label: 'Moderate', color: '#eab308', pct: 55 };
    if (v >= 2.5) return { label: 'Low-Moderate', color: '#84cc16', pct: 34 };
    if (v > 0) return { label: 'Low', color: '#22c55e', pct: 16 };
    return { label: 'None', color: '#22c55e', pct: 4 };
  };

  const allergyRisk = (() => {
    const vals = [pollenTree, pollenGrass, pollenRagweed].filter((v): v is number => v !== null);
    if (vals.length === 0) return { label: 'Awaiting pollen telemetry', color: '#64748b' };
    const peak = Math.max(...vals);
    const lvl = pollenLevel(peak);
    return { label: `Allergy risk: ${lvl.label}`, color: lvl.color };
  })();

  const uv = uvRisk(uvi);
  const air = aqiInfo(aqi);
  const trendUp = pressureTrend.includes('ris') || pressureTrend.includes('up');
  const trendDown = pressureTrend.includes('fall') || pressureTrend.includes('down');
  const trendLabel = trendUp ? 'Rising' : trendDown ? 'Falling' : pressureTrend ? 'Steady' : 'Awaiting telemetry';
  const trendColor = trendUp ? '#22c55e' : trendDown ? '#f97316' : '#94a3b8';

  const cardBase = 'rounded-2xl border border-slate-700/60 bg-slate-900/70 backdrop-blur p-4 flex flex-col gap-3 shadow-lg shadow-black/20 transition-colors hover:border-sky-500/50';
  const headRow = 'flex items-center justify-between gap-2';
  const titleCls = 'text-[11px] font-semibold uppercase tracking-widest text-slate-400';
  const bigVal = 'text-3xl font-bold text-white leading-none tabular-nums';
  const subVal = 'text-xs text-slate-400 leading-snug';

  const Icon = ({ path, size = 16, color = '#38bdf8' }: { path: string; size?: number; color?: string }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );

  const P = {
    wind: 'M9.6 4.6A2 2 0 1 1 11 8H2m10.6 11.4A2 2 0 1 0 14 16H2m15.7-8.3A2.5 2.5 0 1 1 19.5 12H2',
    drop: 'M12 2.7l5.3 5.3a7.5 7.5 0 1 1-10.6 0z',
    gauge: 'M12 14l4-4M3.3 17a9 9 0 1 1 17.4 0',
    sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7l1.4-1.4M4.9 19.1l1.4-1.4m0-12.8L4.9 4.9m14.2 14.2l-1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    lungs: 'M12 3v9m0 0c0 4-2 8-5 8s-3-3-3-6 2-6 4-7m4 5c0 4 2 8 5 8s3-3 3-6-2-6-4-7',
    flower: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8l3 3m0-14l-3 3M8 16l-3 3',
    rain: 'M4 14a5 5 0 0 1 1-9.9A6 6 0 0 1 17 5a4.5 4.5 0 0 1 1 8.9M8 19l-1 3m5-3l-1 3m5-3l-1 3',
    refresh: 'M21 12a9 9 0 1 1-3-6.7M21 3v6h-6',
    pin: 'M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    arrowUp: 'M12 19V5m0 0l-6 6m6-6l6 6',
    arrowDown: 'M12 5v14m0 0l6-6m-6 6l-6-6',
    minus: 'M5 12h14'
  };

  const PollenBar = ({ label, value }: { label: string; value: number | null }) => {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">{label}</span>
          <span style={{ color: lvl.color }} className="font-semibold">
            {value === null ? '--' : `${value.toFixed(1)} · ${lvl.label}`}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${lvl.pct}%`, backgroundColor: lvl.color }} />
        </div>
      </div>
    );
  };

  return (
    <section className="w-full px-4 py-4 md:px-6" style={{ overflow: 'visible' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Icon path={P.gauge} size={18} />
          <h2 className="text-base font-semibold text-white tracking-tight">Today&apos;s Details</h2>
          {current?.city && (
            <span className="flex items-center gap-1 text-xs text-slate-400 ml-2">
              <Icon path={P.pin} size={12} color="#64748b" />
              {current.state ? `${current.city}, ${current.state}` : `${current.city}${current.country ? ', ' + current.country : ''}`}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && <span className="text-[11px] text-slate-500">Updated {lastUpdated}</span>}
          <button
            type="button"
            onClick={() => coords && fetchDetails(coords.lat, coords.lon)}
            disabled={!coords || loading}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500 hover:text-white disabled:opacity-40 transition-colors"
          >
            <Icon path={P.refresh} size={13} color="#94a3b8" />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {(locationDenied || error) && (
        <div className="mb-4 rounded-xl border border-amber-600/40 bg-amber-950/30 p-3 flex flex-wrap items-center gap-3">
          <span className="text-xs text-amber-300 flex-1 min-w-[220px]">{error || 'Enter your city to load live conditions.'}</span>
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="City, State or ZIP"
              aria-label="Search city"
              className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-500 w-48"
            />
            <button type="submit" disabled={searching} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50">
              {searching ? 'Finding…' : 'Go'}
            </button>
          </form>
        </div>
      )}

      {loading && !current && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className={cardBase}>
              <div className="h-3 w-24 rounded bg-slate-800 animate-pulse" />
              <div className="h-8 w-20 rounded bg-slate-800 animate-pulse" />
              <div className="h-2 w-full rounded bg-slate-800 animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {!loading && !current && !error && (
        <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-6 text-sm text-slate-400">
          Awaiting location — enable location access or search a city to load today&apos;s detail grid.
        </div>
      )}

      {current && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1 — WIND */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Wind</span>
              <Icon path={P.wind} />
            </div>
            <div className="flex items-center gap-4">
              <div className="relative shrink-0" style={{ width: 74, height: 74 }}>
                <svg width={74} height={74} viewBox="0 0 74 74">
                  <circle cx={37} cy={37} r={33} fill="#0f172a" stroke="#334155" strokeWidth={1.5} />
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                    <line key={a} x1={37} y1={7} x2={37} y2={12} stroke="#475569" strokeWidth={1.5} transform={`rotate(${a} 37 37)`} />
                  ))}
                  <text x={37} y={17} textAnchor="middle" fontSize={8} fill="#64748b">N</text>
                  <text x={37} y={64} textAnchor="middle" fontSize={8} fill="#64748b">S</text>
                  <text x={63} y={40} textAnchor="middle" fontSize={8} fill="#64748b">E</text>
                  <text x={11} y={40} textAnchor="middle" fontSize={8} fill="#64748b">W</text>
                  <g transform={`rotate(${compassAngle} 37 37)`}>
                    <polygon points="37,13 42,40 37,35 32,40" fill="#38bdf8" />
                    <polygon points="37,61 32,38 37,42 42,38" fill="#475569" />
                  </g>
                  <circle cx={37} cy={37} r={3} fill="#e2e8f0" />
                </svg>
              </div>
              <div className="flex flex-col gap-1">
                <div className={bigVal}>{fmt(windSpeed, 0)}<span className="text-sm font-medium text-slate-400 ml-1">mph</span></div>
                <div className={subVal}>Gusts <span className="text-orange-300 font-semibold">{fmt(windGust, 0, ' mph')}</span></div>
                <div className={subVal}>From <span className="text-sky-300 font-semibold">{compassLabel(windDeg)}</span> {windDeg !== null ? `${Math.round(windDeg)}°` : ''}</div>
              </div>
            </div>
          </div>

          {/* 2 — HUMIDITY */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Humidity</span>
              <Icon path={P.drop} color="#22d3ee" />
            </div>
            <div className={bigVal}>{fmt(humidity, 0)}<span className="text-sm font-medium text-slate-400 ml-1">%</span></div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-700" style={{ width: `${humidity === null ? 0 : Math.max(0, Math.min(100, humidity))}%` }} />
            </div>
            <div className={subVal}>Dew point <span className="text-cyan-300 font-semibold">{fmt(dewPoint, 0, '°F')}</span></div>
            <div className={subVal}>
              {humidity === null ? 'Awaiting telemetry' : humidity >= 80 ? 'Muggy — moisture saturated air' : humidity >= 60 ? 'Comfortably humid' : humidity >= 30 ? 'Comfortable moisture level' : 'Dry air — hydrate and moisturize'}
            </div>
          </div>

          {/* 3 — PRESSURE */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Pressure</span>
              <Icon path={P.gauge} color="#a78bfa" />
            </div>
            <div className="flex items-end gap-2">
              <div className={bigVal}>{fmt(pressureInHg, 2)}</div>
              <span className="text-sm font-medium text-slate-400 mb-0.5">inHg</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center justify-center rounded-full" style={{ width: 26, height: 26, backgroundColor: `${trendColor}22`, border: `1px solid ${trendColor}66` }}>
                <Icon path={trendUp ? P.arrowUp : trendDown ? P.arrowDown : P.minus} size={14} color={trendColor} />
              </span>
              <span className="text-sm font-semibold" style={{ color: trendColor }}>{trendLabel}</span>
            </div>
            <div className={subVal}>
              {trendUp ? 'Improving — high pressure building in' : trendDown ? 'Deteriorating — low pressure approaching' : pressureTrend ? 'Stable column, no rapid change' : 'Barometric trend unavailable'}
            </div>
          </div>

          {/* 4 — UV INDEX */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>UV Index</span>
              <Icon path={P.sun} color="#fbbf24" />
            </div>
            <div className={bigVal}>{fmt(uvi, 1)}</div>
            <div className="h-2 w-full rounded-full overflow-hidden" style={{ background: 'linear-gradient(90deg,#22c55e,#eab308,#f97316,#ef4444,#a855f7)' }}>
              <div className="h-full bg-slate-900/80 ml-auto transition-all duration-700" style={{ width: `${100 - uv.pct}%` }} />
            </div>
            <div className="text-sm font-semibold" style={{ color: uv.color }}>{uv.label}</div>
            <div className={subVal}>{uvi === null ? 'UV sensor offline' : uvi >= 6 ? 'Burn time under 25 min without protection' : 'Reapply sunscreen every 2 hours outdoors'}</div>
          </div>

          {/* 5 — VISIBILITY */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Visibility</span>
              <Icon path={P.eye} color="#60a5fa" />
            </div>
            <div className={bigVal}>{fmt(visibilityMi, 1)}<span className="text-sm font-medium text-slate-400 ml-1">mi</span></div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-300 transition-all duration-700" style={{ width: `${visibilityMi === null ? 0 : Math.max(4, Math.min(100, (visibilityMi / 10) * 100))}%` }} />
            </div>
            <div className={subVal}>
              {visibilityMi === null ? 'Awaiting telemetry' : visibilityMi >= 9 ? 'Perfectly clear — unobstructed horizon' : visibilityMi >= 5 ? 'Good — light haze at distance' : visibilityMi >= 2 ? 'Reduced — fog or precipitation' : 'Poor — dense fog, drive with caution'}
            </div>
          </div>

          {/* 6 — AIR QUALITY */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Air Quality</span>
              <Icon path={P.lungs} color="#34d399" />
            </div>
            <div className="flex items-baseline gap-2">
              <div className={bigVal}>{fmt(aqi, 0)}</div>
              <span className="text-sm font-semibold" style={{ color: air.color }}>{air.label}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(3, air.pct)}%`, backgroundColor: air.color }} />
            </div>
            <div className={subVal}>{air.rec}</div>
          </div>

          {/* 7 — POLLEN */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Pollen</span>
              <Icon path={P.flower} color="#f472b6" />
            </div>
            <div className="text-sm font-semibold" style={{ color: allergyRisk.color }}>{allergyRisk.label}</div>
            <div className="flex flex-col gap-2">
              <PollenBar label="Tree" value={pollenTree} />
              <PollenBar label="Grass" value={pollenGrass} />
              <PollenBar label="Ragweed" value={pollenRagweed} />
            </div>
          </div>

          {/* 8 — PRECIPITATION */}
          <div className={cardBase}>
            <div className={headRow}>
              <span className={titleCls}>Precipitation</span>
              <Icon path={P.rain} color="#38bdf8" />
            </div>
            <div className={bigVal}>{fmt(precipChance, 0)}<span className="text-sm font-medium text-slate-400 ml-1">% chance</span></div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-sky-600 to-cyan-300 transition-all duration-700" style={{ width: `${precipChance === null ? 0 : Math.max(2, Math.min(100, precipChance))}%` }} />
            </div>
            <div className={subVal}>Expected <span className="text-sky-300 font-semibold">{fmt(precipAmount, 2, ' in')}</span> today</div>
            <div className={subVal}>
              {precipChance === null ? 'Awaiting telemetry' : precipChance >= 70 ? 'Carry rain gear — showers likely' : precipChance >= 40 ? 'Isolated showers possible' : precipChance >= 15 ? 'Slight chance, mostly dry' : 'Dry conditions expected'}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
export default WeatherLayoutSecondSectionT_02;