import React, { useCallback, useEffect, useRef, useState } from 'react';



const WeatherLayoutFourthSectionH_04:  React.FC = () => {
  const [hours, setHours] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locationNote, setLocationNote] = useState<string>('Detecting your location...');
  const stripRef = React.useRef<HTMLDivElement | null>(null);

  const fetchHourly = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    let settled = false;
    const guard = setTimeout(() => {
      if (!settled) {
        settled = true;
        setLoading(false);
        setError('Hourly telemetry timed out after 10 seconds.');
      }
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/hourly?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`Upstream returned ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      setHours(items.slice(0, 48));
      if (items.length === 0) setError('No hourly forecast returned for this location.');
    } catch (e: any) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      setError(e?.message || 'Hourly forecast service unavailable.');
      setHours([]);
    } finally {
      if (!settled) { settled = true; clearTimeout(guard); }
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      setLocationNote('Geolocation unsupported — enter your city in the search bar above.');
      setLoading(false);
      setError('Location required to load the 48-hour outlook.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        setLocationNote(`${lat.toFixed(2)}°, ${lon.toFixed(2)}°`);
      },
      () => {
        setLocationNote('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
        setError('Location required to load the 48-hour outlook.');
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  React.useEffect(() => {
    if (coords) fetchHourly(coords.lat, coords.lon);
  }, [coords, fetchHourly]);

  const iconFor = (description: string): React.ReactNode => {
    const d = String(description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('storm') || d.includes('lightning')) return <CloudLightning size={22} className="text-amber-300" />;
    if (d.includes('snow') || d.includes('sleet') || d.includes('blizzard')) return <CloudSnow size={22} className="text-sky-200" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-sky-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-slate-300" />;
    if (d.includes('partly') || d.includes('few clouds') || d.includes('broken')) return <CloudSun size={22} className="text-amber-200" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloud size={22} className="text-slate-300" />;
    if (d.includes('clear') || d.includes('sun')) return <Sun size={22} className="text-amber-300" />;
    return <Cloud size={22} className="text-slate-300" />;
  };

  const compass = (deg: number): string => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(((Number(deg) || 0) % 360) / 22.5) % 16];
  };

  const scrollStrip = (dir: number) => {
    if (stripRef.current) stripRef.current.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };

  const num = (v: any, digits = 0): string => (typeof v === 'number' && isFinite(v) ? v.toFixed(digits) : '--');

  return (
    <section className="w-full rounded-2xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-sm shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-sky-500/15 p-2 ring-1 ring-sky-500/30">
            <Clock size={20} className="text-sky-300" />
          </div>
          <div>
            <h3 className="text-base font-semibold tracking-tight text-slate-100">48-Hour Forecast</h3>
            <p className="text-xs text-slate-400">Hour-by-hour outlook · {locationNote}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-800 px-3 py-1 text-[11px] font-medium text-slate-300 ring-1 ring-slate-700">
            {hours.length} hours loaded
          </span>
          <button
            type="button"
            onClick={() => scrollStrip(-1)}
            aria-label="Scroll earlier hours"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => scrollStrip(1)}
            aria-label="Scroll later hours"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => coords && fetchHourly(coords.lat, coords.lon)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && hours.length === 0 && (
        <div className="flex items-center gap-3 px-5 py-10 text-sm text-slate-400">
          <Loader2 size={18} className="animate-spin text-sky-400" /> Loading hourly intelligence models...
        </div>
      )}

      {!loading && hours.length === 0 && !error && (
        <div className="px-5 py-10 text-sm text-slate-400">No hourly data available for this location.</div>
      )}

      {hours.length > 0 && (
        <div
          ref={stripRef}
          className="flex gap-3 overflow-x-auto px-5 py-5"
          style={{ scrollbarWidth: 'thin' }}
        >
          {(Array.isArray(hours) ? hours : []).map((h: any, i: number) => {
            const pop = typeof h.precip_chance === 'number' ? h.precip_chance
              : typeof h.precip_chance_pct === 'number' ? h.precip_chance_pct : 0;
            const windDir = typeof h.wind_dir === 'number' ? h.wind_dir : h.wind_deg;
            return (
              <div
                key={`${h.time}-${i}`}
                className="flex min-w-[168px] shrink-0 flex-col gap-2.5 rounded-xl border border-slate-700/70 bg-gradient-to-b from-slate-800/90 to-slate-900/90 p-4 transition-colors hover:border-sky-500/60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-sky-300">{h.time}</span>
                  {i === 0 && <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">NOW</span>}
                </div>

                <div className="flex items-center gap-2">
                  {iconFor(h.description)}
                  <span className="text-3xl font-light tabular-nums text-slate-50">{num(h.temp)}°</span>
                </div>

                <p className="line-clamp-2 text-[11px] leading-snug text-slate-400">{h.description || 'Conditions updating'}</p>

                <div className="mt-1 space-y-1.5 border-t border-slate-700/60 pt-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500"><Thermometer size={12} /> Feels like</span>
                    <span className="font-medium tabular-nums text-slate-200">{num(h.feels_like)}°F</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500"><Droplets size={12} /> Precip</span>
                    <span className={`font-medium tabular-nums ${pop >= 50 ? 'text-sky-300' : 'text-slate-200'}`}>{Math.round(pop)}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500"><Wind size={12} /> Wind</span>
                    <span className="font-medium tabular-nums text-slate-200">
                      {num(h.wind_speed)} mph{typeof windDir === 'number' ? ` ${compass(windDir)}` : ''}
                    </span>
                  </div>
                </div>

                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-700/60">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
                    style={{ width: `${Math.max(2, Math.min(100, pop))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="border-t border-slate-700/60 px-5 py-3 text-[11px] text-slate-500">
        Source: OpenWeatherMap One Call 3.0 with Open-Meteo 48-hour fallback · Scroll horizontally for the full two-day outlook.
      </div>
    </section>
  );
};
export default WeatherLayoutFourthSectionH_04;