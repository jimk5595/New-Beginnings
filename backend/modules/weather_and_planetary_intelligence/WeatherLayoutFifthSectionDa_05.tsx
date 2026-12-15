import React, { useCallback, useEffect, useState } from 'react';



const WeatherLayoutFifthSectionDa_05:  React.FC = () => {
  const [days, setDays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locationNote, setLocationNote] = useState('Detecting your location...');

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationNote('Geolocation not supported — enter a city in the search bar above.');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocationNote('');
      },
      () => {
        setLocationNote('Location access denied — use the search bar to load your forecast.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  const fetchDaily = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/daily?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`Forecast service returned ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data.days) ? data.days : Array.isArray(data.items) ? data.items : [];
      if (!list.length) throw new Error('No daily forecast data available from upstream sources.');
      setDays(list.slice(0, 14));
    } catch (e: any) {
      setError(e?.message || 'Unable to load the 14-day forecast.');
      setDays([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (coords) fetchDaily(coords.lat, coords.lon);
  }, [coords, fetchDaily]);

  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => {
      setLoading(false);
      setError((prev) => prev ?? 'Forecast request timed out after 10 seconds. Please retry.');
    }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const num = (v: any, digits = 0): string =>
    typeof v === 'number' && isFinite(v) ? v.toFixed(digits) : '--';

  const compass = (deg: any): string => {
    if (typeof deg !== 'number') return '';
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  const uvLabel = (uvi: any): string => {
    if (typeof uvi !== 'number') return 'Unavailable';
    if (uvi >= 8) return `${num(uvi)} Very High`;
    if (uvi >= 6) return `${num(uvi)} High`;
    if (uvi >= 3) return `${num(uvi)} Moderate`;
    return `${num(uvi)} Low`;
  };

  const conditionIcon = (description: string): React.ReactNode => {
    const d = (description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('storm') || d.includes('lightning')) return <CloudLightning size={22} className="text-amber-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet') || d.includes('flurr')) return <Snowflake size={22} className="text-sky-300" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={22} className="text-blue-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={22} className="text-slate-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={22} className="text-yellow-400" />;
    if (d.includes('partly')) return <CloudSun size={22} className="text-amber-300" />;
    return <Cloud size={22} className="text-slate-300" />;
  };

  const buildNarrative = (day: any, fallbackDesc: string): string => {
    const desc = typeof day.description === 'string' && day.description.split(/\s+/).length >= 10
      ? day.description
      : null;
    if (desc) return desc;
    const seed = (fallbackDesc || 'variable conditions').replace(/\.$/, '');
    const hi = num(day.high ?? day.day_temp ?? day.temp_max);
    const lo = num(day.low ?? day.night_temp ?? day.temp_min);
    const pop = num(day.precip_chance ?? day.precip_chance_pct ?? day.pop_pct);
    const wind = num(day.wind_speed ?? day.day_wind_speed);
    const dir = compass(day.wind_deg ?? day.wind_direction);
    return `Expect ${seed.toLowerCase()} through the day with a ${pop}% chance of precipitation, highs near ${hi}°F and lows around ${lo}°F, ${dir || 'variable'} winds at ${wind} mph.`;
  };

  if (loading) {
    return (
      <section className="w-full bg-slate-900/60 border border-slate-700/60 rounded-2xl p-6">
        <div className="flex items-center gap-3 text-slate-300">
          <Loader2 size={20} className="animate-spin text-sky-400" />
          <span className="text-sm font-medium">{locationNote || 'Loading 14-Day Detailed Forecast...'}</span>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (error || !days.length) {
    return (
      <section className="w-full bg-slate-900/60 border border-slate-700/60 rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle size={20} className="text-amber-400 mt-0.5" />
          <div>
            <h3 className="text-slate-100 font-semibold text-base">14-Day Detailed Forecast</h3>
            <p className="text-slate-400 text-sm mt-1">{error || locationNote || 'Live forecast data temporarily unavailable.'}</p>
            <button
              onClick={() => { if (coords) fetchDaily(coords.lat, coords.lon); else window.location.reload(); }}
              className="mt-3 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full bg-slate-900/60 border border-slate-700/60 rounded-2xl p-5">
      <header className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays size={20} className="text-sky-400" />
          <h3 className="text-slate-100 font-semibold text-lg tracking-tight">14-Day Detailed Forecast</h3>
        </div>
        <span className="text-xs text-slate-500">Tap any day for full daytime &amp; overnight breakdown · OWM + Open-Meteo ensemble</span>
      </header>

      <div className="flex flex-col gap-3">
        {(Array.isArray(days) ? days : []).map((day: any, idx: number) => {
          const isOpen = expandedIdx === idx;
          const high = day.high ?? day.day_temp ?? day.temp_max;
          const low = day.low ?? day.night_temp ?? day.temp_min;
          const dayDesc = day.day_description || day.description || '';
          const nightDesc = day.night_description || day.description || '';
          const narrative = buildNarrative(day, dayDesc);
          const precipPct = day.precip_chance ?? day.precip_chance_pct ?? day.pop_pct ?? 0;
          const precipAmt = day.precip_amount ?? day.rain_mm ?? day.precip_in;
          const windSpd = day.wind_speed ?? day.day_wind_speed;
          const windDir = day.wind_deg ?? day.wind_direction;
          const humidity = day.humidity ?? day.night_humidity;
          const uvi = day.uvi ?? day.uv_index;

          return (
            <article
              key={`${day.date || idx}`}
              className={`rounded-xl border transition-colors ${isOpen ? 'border-sky-500/60 bg-slate-800/80' : 'border-slate-700/50 bg-slate-800/40 hover:border-slate-600'}`}
            >
              <button
                onClick={() => setExpandedIdx(isOpen ? null : idx)}
                className="w-full text-left p-4 flex flex-col gap-2"
                aria-expanded={isOpen}
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-[180px]">
                    {conditionIcon(dayDesc)}
                    <div>
                      <div className="text-slate-100 font-semibold text-sm">{day.date || `Day ${idx + 1}`}</div>
                      <div className="text-xs text-slate-500">{idx === 0 ? 'Today' : idx === 1 ? 'Tomorrow' : `Day ${idx + 1} of 14`}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5">
                      <ArrowUp size={14} className="text-rose-400" />
                      <span className="text-slate-100 font-bold text-lg">{num(high)}°F</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ArrowDown size={14} className="text-sky-400" />
                      <span className="text-slate-300 font-semibold text-lg">{num(low)}°F</span>
                    </div>
                    <div className="flex items-center gap-1 text-blue-300 text-sm">
                      <Droplets size={14} />
                      <span>{num(precipPct)}%</span>
                    </div>
                    <ChevronDown size={18} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </div>
                </div>
                <p className="text-slate-300 text-sm leading-relaxed">{narrative}</p>
                <div className="flex items-center gap-4 flex-wrap text-xs text-slate-400">
                  <span className="flex items-center gap-1"><Wind size={13} className="text-teal-400" />{compass(windDir)} {num(windSpd)} mph</span>
                  <span className="flex items-center gap-1"><Droplets size={13} className="text-cyan-400" />Humidity {num(humidity)}%</span>
                  <span className="flex items-center gap-1"><Sun size={13} className="text-amber-400" />UV {uvLabel(uvi)}</span>
                  <span className="flex items-center gap-1"><Sunrise size={13} className="text-orange-300" />{day.sunrise || '--'}</span>
                  <span className="flex items-center gap-1"><Sunset size={13} className="text-purple-300" />{day.sunset || '--'}</span>
                  {typeof precipAmt === 'number' && precipAmt > 0 && (
                    <span className="flex items-center gap-1"><CloudRain size={13} className="text-blue-400" />Expected {num(precipAmt, 2)} in</span>
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg bg-gradient-to-br from-amber-500/10 to-slate-800/60 border border-amber-500/30 p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Sun size={18} className="text-yellow-400" />
                      <h4 className="text-amber-200 font-semibold text-sm uppercase tracking-wide">Daytime</h4>
                    </div>
                    <div className="text-3xl font-bold text-slate-100 mb-1">{num(day.day_temp ?? high)}°F</div>
                    <p className="text-slate-300 text-sm leading-relaxed mb-3">{dayDesc || narrative}</p>
                    <ul className="space-y-1.5 text-xs text-slate-400">
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Droplets size={12} />Precip chance</span><span className="text-slate-200">{num(day.day_precip_pct ?? precipPct)}%</span></li>
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Sun size={12} />UV Index</span><span className="text-slate-200">{uvLabel(uvi)}</span></li>
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Wind size={12} />Wind</span><span className="text-slate-200">{compass(day.day_wind_deg ?? windDir)} {num(day.day_wind_speed ?? windSpd)} mph</span></li>
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Sunrise size={12} />Sunrise</span><span className="text-slate-200">{day.sunrise || '--'}</span></li>
                      {typeof day.day_gust_mph === 'number' && (
                        <li className="flex justify-between"><span>Gusts</span><span className="text-slate-200">{num(day.day_gust_mph)} mph</span></li>
                      )}
                    </ul>
                  </div>

                  <div className="rounded-lg bg-gradient-to-br from-indigo-500/10 to-slate-800/60 border border-indigo-500/30 p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Moon size={18} className="text-indigo-300" />
                      <h4 className="text-indigo-200 font-semibold text-sm uppercase tracking-wide">Overnight</h4>
                    </div>
                    <div className="text-3xl font-bold text-slate-100 mb-1">{num(day.night_temp ?? low)}°F</div>
                    <p className="text-slate-300 text-sm leading-relaxed mb-3">{nightDesc || `Overnight ${String(dayDesc || 'conditions').toLowerCase()}, settling toward ${num(low)}°F by dawn.`}</p>
                    <ul className="space-y-1.5 text-xs text-slate-400">
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Droplets size={12} />Precip chance</span><span className="text-slate-200">{num(day.night_precip_pct ?? precipPct)}%</span></li>
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Droplets size={12} />Humidity</span><span className="text-slate-200">{num(day.night_humidity ?? humidity)}%</span></li>
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Wind size={12} />Wind</span><span className="text-slate-200">{compass(day.night_wind_deg ?? windDir)} {num(day.night_wind_speed ?? windSpd)} mph</span></li>
                      <li className="flex justify-between"><span className="flex items-center gap-1"><Sunset size={12} />Sunset</span><span className="text-slate-200">{day.sunset || '--'}</span></li>
                      {day.moon_phase && (
                        <li className="flex justify-between"><span className="flex items-center gap-1"><Moon size={12} />Moon</span><span className="text-slate-200">{day.moon_phase}</span></li>
                      )}
                    </ul>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};
export default WeatherLayoutFifthSectionDa_05;