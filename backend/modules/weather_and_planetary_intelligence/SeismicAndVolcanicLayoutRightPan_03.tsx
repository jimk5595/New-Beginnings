import React, { useCallback, useEffect, useState } from 'react';



const SeismicAndVolcanicLayoutRightPan_03:  React.FC = () => {
  const [quakes, setQuakes] = useState<any[]>([]);
  const [count, setCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [minMag, setMinMag] = useState<number>(2.5);

  const MAJOR_CITIES: { name: string; lat: number; lon: number }[] = [
    { name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
    { name: 'Los Angeles', lat: 34.0522, lon: -118.2437 },
    { name: 'San Francisco', lat: 37.7749, lon: -122.4194 },
    { name: 'Mexico City', lat: 19.4326, lon: -99.1332 },
    { name: 'Santiago', lat: -33.4489, lon: -70.6693 },
    { name: 'Lima', lat: -12.0464, lon: -77.0428 },
    { name: 'Jakarta', lat: -6.2088, lon: 106.8456 },
    { name: 'Manila', lat: 14.5995, lon: 120.9842 },
    { name: 'Istanbul', lat: 41.0082, lon: 28.9784 },
    { name: 'Kathmandu', lat: 27.7172, lon: 85.324 },
    { name: 'Wellington', lat: -41.2865, lon: 174.7762 },
    { name: 'Anchorage', lat: 61.2181, lon: -149.9003 },
    { name: 'Tehran', lat: 35.6892, lon: 51.389 },
    { name: 'Rome', lat: 41.9028, lon: 12.4964 },
    { name: 'Port-au-Prince', lat: 18.5944, lon: -72.3074 },
    { name: 'Reykjavik', lat: 64.1466, lon: -21.9426 },
    { name: 'Taipei', lat: 25.033, lon: 121.5654 },
    { name: 'Christchurch', lat: -43.5321, lon: 172.6362 },
    { name: 'Seattle', lat: 47.6062, lon: -122.3321 },
    { name: 'Quito', lat: -0.1807, lon: -78.4678 }
  ];

  const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const nearestCities = (lat: number, lon: number) => {
    if (typeof lat !== 'number' || typeof lon !== 'number') return [];
    return MAJOR_CITIES.map((c) => ({
      name: c.name,
      km: haversineKm(lat, lon, c.lat, c.lon)
    }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 3);
  };

  const magColor = (m: number): string => {
    if (typeof m !== 'number') return '#64748b';
    if (m >= 7) return '#dc2626';
    if (m >= 6) return '#ef4444';
    if (m >= 5) return '#f97316';
    if (m >= 4) return '#f59e0b';
    return '#22d3ee';
  };

  const depthTier = (d: number): { label: string; color: string } => {
    if (typeof d !== 'number') return { label: 'Unknown depth', color: '#64748b' };
    if (d <= 30) return { label: 'Shallow (0–30 km)', color: '#f97316' };
    if (d <= 100) return { label: 'Intermediate (30–100 km)', color: '#ef4444' };
    return { label: 'Deep (>100 km)', color: '#a855f7' };
  };

  const fetchFeed = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (!res.ok) {
        setError('Live seismic feed temporarily unavailable from USGS.');
        setLoading(false);
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data?.earthquakes) ? data.earthquakes : [];
      setQuakes(list);
      setCount(typeof data?.count === 'number' ? data.count : list.length);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setError(null);
    } catch (e: any) {
      setError('Connection to seismic telemetry lost. Retrying automatically.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetchFeed();
    const guard = setTimeout(() => {
      if (alive) {
        setLoading(false);
        setError((prev) => prev ?? 'Seismic feed timed out after 10 seconds.');
      }
    }, 10000);
    const poll = setInterval(fetchFeed, 60000);
    return () => {
      alive = false;
      clearTimeout(guard);
      clearInterval(poll);
    };
  }, [fetchFeed]);

  const visible = (Array.isArray(quakes) ? quakes : [])
    .filter((q) => typeof q?.magnitude === 'number' && q.magnitude >= minMag)
    .slice(0, 60);

  const strongest = visible.reduce((mx: number, q: any) => (typeof q.magnitude === 'number' && q.magnitude > mx ? q.magnitude : mx), 0);
  const shallowCount = visible.filter((q) => typeof q.depth_km === 'number' && q.depth_km <= 30).length;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900/70 backdrop-blur">
      <div className="flex items-center justify-between border-b border-slate-700/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          <h3 className="text-sm font-semibold tracking-wide text-slate-100">LIVE SEISMIC FEED</h3>
        </div>
        <button
          onClick={() => { setLoading(true); fetchFeed(); }}
          className="rounded-md border border-slate-600 px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-500 hover:text-cyan-300"
        >
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 border-b border-slate-700/60 px-4 py-3">
        <div className="rounded-lg bg-slate-800/60 px-2 py-2 text-center">
          <div className="text-lg font-bold text-cyan-300">{count}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Events (7-Day)</div>
        </div>
        <div className="rounded-lg bg-slate-800/60 px-2 py-2 text-center">
          <div className="text-lg font-bold" style={{ color: magColor(strongest) }}>
            {strongest > 0 ? strongest.toFixed(1) : '—'}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Peak Mag</div>
        </div>
        <div className="rounded-lg bg-slate-800/60 px-2 py-2 text-center">
          <div className="text-lg font-bold text-orange-400">{shallowCount}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Shallow</div>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-700/60 px-4 py-2">
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Min Magnitude</span>
        {[2.5, 4, 5, 6].map((m) => (
          <button
            key={m}
            onClick={() => setMinMag(m)}
            className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
              minMag === m ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/50' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            M{m.toFixed(1)}+
          </button>
        ))}
      </div>

      {error && (
        <div className="mx-4 mt-3 rounded-md border border-amber-600/40 bg-amber-900/20 px-3 py-2 text-[11px] text-amber-300">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 py-3" style={{ minHeight: 0 }}>
        {loading && visible.length === 0 && (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-800/50" />
            ))}
          </div>
        )}

        {!loading && visible.length === 0 && !error && (
          <div className="py-10 text-center text-xs text-slate-500">
            No events at or above M{minMag.toFixed(1)} in the current window.
          </div>
        )}

        <div className="space-y-2">
          {visible.map((q: any, idx: number) => {
            const tier = depthTier(q.depth_km);
            const cities = nearestCities(q.lat, q.lon);
            const open = expandedIdx === idx;
            return (
              <div
                key={`${q.place}-${q.time_str}-${idx}`}
                className="overflow-hidden rounded-lg border border-slate-700/50 bg-slate-800/40 transition-colors hover:border-slate-500"
              >
                <button
                  onClick={() => setExpandedIdx(open ? null : idx)}
                  className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
                >
                  <div
                    className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-sm font-bold text-slate-950"
                    style={{ backgroundColor: magColor(q.magnitude) }}
                  >
                    {typeof q.magnitude === 'number' ? q.magnitude.toFixed(1) : '—'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-slate-100">
                      {q.place || 'Unnamed region'}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                      <span>{q.time_str || 'Time unavailable'}</span>
                      <span style={{ color: tier.color }}>
                        {typeof q.depth_km === 'number' ? `${q.depth_km.toFixed(1)} km` : 'Depth n/a'}
                      </span>
                      {cities.length > 0 && (
                        <span className="text-slate-500">
                          {cities[0].km < 1 ? '<1' : Math.round(cities[0].km)} km from {cities[0].name}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`mt-1 text-slate-500 transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
                </button>

                {open && (
                  <div className="border-t border-slate-700/50 bg-slate-900/50 px-3 py-3">
                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div>
                        <div className="text-slate-500">Coordinates</div>
                        <div className="text-slate-200">
                          {typeof q.lat === 'number' ? q.lat.toFixed(3) : '—'},{' '}
                          {typeof q.lon === 'number' ? q.lon.toFixed(3) : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Depth Class</div>
                        <div style={{ color: tier.color }}>{tier.label}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Magnitude Type</div>
                        <div className="text-slate-200">{q.magnitude_type || 'unspecified'}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Reported (UTC)</div>
                        <div className="text-slate-200">{q.time_str || '—'}</div>
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
                        Distance From Major Cities
                      </div>
                      <div className="space-y-1">
                        {(Array.isArray(cities) ? cities : []).map((c) => (
                          <div key={c.name} className="flex items-center gap-2">
                            <span className="w-28 shrink-0 truncate text-[11px] text-slate-300">{c.name}</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700/60">
                              <div
                                className="h-full rounded-full bg-cyan-500/70"
                                style={{ width: `${Math.max(3, 100 - Math.min(100, (c.km / 3000) * 100))}%` }}
                              />
                            </div>
                            <span className="w-20 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
                              {Math.round(c.km).toLocaleString()} km
                            </span>
                          </div>
                        ))}
                        {cities.length === 0 && (
                          <div className="text-[11px] text-slate-500">Coordinate data unavailable for distance calculation.</div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-700/60 px-4 py-2 text-[10px] text-slate-500">
        <span>Source: USGS M2.5+ · 7-Day Feed</span>
        <span>{lastUpdated ? `Updated ${lastUpdated}` : 'Awaiting telemetry'}</span>
      </div>
    </div>
  );
};
export default SeismicAndVolcanicLayoutRightPan_03;