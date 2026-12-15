import React, { useCallback, useEffect, useRef, useState } from 'react';



const SeismicAndVolcanicLayoutBottomVo_04:  React.FC = () => {
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'elevated'>('elevated');
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const fetchVolcanoes = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const timeout = setTimeout(() => {
      setLoading(false);
      setError('Volcano telemetry timed out — USGS feed unreachable.');
    }, 10000);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/volcano/feed');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data?.volcanoes) ? data.volcanoes : (Array.isArray(data) ? data : []);
      setVolcanoes(list);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Volcano feed unavailable.');
      setVolcanoes([]);
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVolcanoes();
    const iv = setInterval(fetchVolcanoes, 300000);
    return () => clearInterval(iv);
  }, [fetchVolcanoes]);

  const alertRank = (lvl: string): number => {
    const l = String(lvl || '').toLowerCase();
    if (l === 'warning') return 4;
    if (l === 'watch') return 3;
    if (l === 'advisory') return 2;
    return 1;
  };

  const alertStyle = (lvl: string): { bg: string; border: string; text: string; label: string } => {
    if (l === 'warning') return { bg: 'bg-red-500/15', border: 'border-red-500/50', text: 'text-red-400', label: 'WARNING' };
    if (l === 'watch') return { bg: 'bg-orange-500/15', border: 'border-orange-500/50', text: 'text-orange-400', label: 'WATCH' };
    if (l === 'advisory') return { bg: 'bg-yellow-500/15', border: 'border-yellow-500/50', text: 'text-yellow-400', label: 'ADVISORY' };
    return { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', label: 'NORMAL' };
  };

  const aviationStyle = (code: string): { color: string; label: string } => {
    const c = String(code || '').toUpperCase();
    if (c === 'RED') return { color: '#ef4444', label: 'RED — Eruption imminent/underway, significant ash' };
    if (c === 'ORANGE') return { color: '#f97316', label: 'ORANGE — Elevated unrest, minor ash possible' };
    if (c === 'YELLOW') return { color: '#eab308', label: 'YELLOW — Elevated above background' };
    if (c === 'GREEN') return { color: '#22c55e', label: 'GREEN — Normal, non-eruptive state' };
    return { color: '#64748b', label: 'UNASSIGNED — No aviation code reported' };
  };

  const rows = (Array.isArray(volcanoes) ? volcanoes : [])
    .map((v: any, i: number) => ({
      id: String(v?.id ?? v?.vnum ?? v?.name ?? i),
      name: String(v?.name ?? v?.volcano_name ?? 'Unnamed Volcano'),
      region: String(v?.region ?? v?.subregion ?? v?.country ?? 'Region unreported'),
      lat: typeof v?.lat === 'number' ? v.lat : (typeof v?.latitude === 'number' ? v.latitude : null),
      lon: typeof v?.lon === 'number' ? v.lon : (typeof v?.longitude === 'number' ? v.longitude : null),
      elevation_m: typeof v?.elevation_m === 'number' ? v.elevation_m : (typeof v?.elevation === 'number' ? v.elevation : null),
      alert_level: String(v?.alert_level ?? 'normal').toLowerCase(),
      aviation_code: String(v?.aviation_code ?? v?.color_code ?? '').toUpperCase(),
      last_eruption: String(v?.last_eruption ?? v?.last_eruption_time ?? ''),
      activity: String(v?.activity_description ?? v?.current_activity ?? v?.description ?? ''),
      ash_cloud: v?.ash_cloud ?? null,
      updated: String(v?.updated ?? v?.update_time ?? ''),
      url: String(v?.url ?? '')
    }))
    .sort((a, b) => alertRank(b.alert_level) - alertRank(a.alert_level));

  const elevatedCount = rows.filter(r => r.alert_level !== 'normal' && r.alert_level !== 'background').length;
  const warningCount = rows.filter(r => r.alert_level === 'warning').length;
  const watchCount = rows.filter(r => r.alert_level === 'watch').length;
  const advisoryCount = rows.filter(r => r.alert_level === 'advisory').length;
  const visible = filter === 'elevated'
    ? rows.filter(r => r.alert_level !== 'normal' && r.alert_level !== 'background')
    : rows;

  const mapNodeRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<any>(null);
  const markerLayerRef = React.useRef<any>(null);
  const coordsRef = React.useRef<{ lat: number; lon: number }>({ lat: 20, lon: 0 });

  const mapCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    mapNodeRef.current = node;
    const Lg = (window as any).L;
    if (!Lg) return;
    const { lat, lon } = coordsRef.current;
    const map = Lg.map(node, { zoomControl: false, scrollWheelZoom: false, attributionControl: false }).setView([lat, lon], 2);
    Lg.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 8, minZoom: 1 }).addTo(map);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    markerLayerRef.current = Lg.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    if (!Lg || !mapRef.current || !markerLayerRef.current) return;
    markerLayerRef.current.clearLayers();
    const plotted = rows.filter(r => typeof r.lat === 'number' && typeof r.lon === 'number' && r.alert_level !== 'normal' && r.alert_level !== 'background');
    plotted.forEach(r => {
      const st = alertStyle(r.alert_level);
      const hex = st.label === 'WARNING' ? '#ef4444' : st.label === 'WATCH' ? '#f97316' : '#eab308';
      Lg.circleMarker([r.lat, r.lon], { radius: 7, color: hex, weight: 2, fillColor: hex, fillOpacity: 0.45 })
        .bindPopup(`<strong>${r.name}</strong><br/>${st.label} · Aviation ${r.aviation_code || 'N/A'}<br/>${r.region}`)
        .addTo(markerLayerRef.current);
    });
    if (plotted.length > 0) {
      const bounds = Lg.latLngBounds(plotted.map(r => [r.lat, r.lon]));
      mapRef.current.fitBounds(bounds.pad(0.4), { animate: false });
    }
    setTimeout(() => mapRef.current?.invalidateSize(), 120);
  }, [volcanoes, filter]);

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-950 text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-orange-500/10 border border-orange-500/30">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z" /></svg>
          </div>
          <div>
            <h3 className="text-base font-semibold tracking-tight text-slate-100">Volcanic Status Monitor</h3>
            <p className="text-xs text-slate-500">USGS Volcano Hazards Program · Alert levels &amp; aviation color codes</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500">{lastUpdated ? `Updated ${lastUpdated}` : 'Awaiting sync'}</span>
          <button onClick={fetchVolcanoes} className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors">Refresh</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3">
          <div className="text-[10px] uppercase tracking-wider text-red-400/80">Warning</div>
          <div className="text-2xl font-bold text-red-400">{warningCount}</div>
        </div>
        <div className="rounded-lg border border-orange-500/30 bg-orange-500/5 p-3">
          <div className="text-[10px] uppercase tracking-wider text-orange-400/80">Watch</div>
          <div className="text-2xl font-bold text-orange-400">{watchCount}</div>
        </div>
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-3">
          <div className="text-[10px] uppercase tracking-wider text-yellow-400/80">Advisory</div>
          <div className="text-2xl font-bold text-yellow-400">{advisoryCount}</div>
        </div>
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Tracked Total</div>
          <div className="text-2xl font-bold text-slate-200">{rows.length}</div>
        </div>
      </div>

      <div className="relative rounded-lg overflow-hidden border border-slate-800">
        <div ref={mapCallbackRef} style={{ height: '320px', width: '100%', maxHeight: '70vh', background: '#0f172a' }} />
        <div className="absolute bottom-2 left-2 z-[1000] pointer-events-none rounded-md bg-slate-900/90 border border-slate-700 px-2.5 py-2 text-[10px] leading-relaxed">
          <div className="font-semibold text-slate-300 mb-1">Alert Legend</div>
          <div className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#ef4444' }} /><span className="text-slate-400">Warning — eruption underway</span></div>
          <div className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#f97316' }} /><span className="text-slate-400">Watch — heightened unrest</span></div>
          <div className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#eab308' }} /><span className="text-slate-400">Advisory — elevated background</span></div>
        </div>
        {elevatedCount === 0 && !loading && (
          <div className="absolute top-2 right-2 z-[1000] rounded-md bg-emerald-500/10 border border-emerald-500/40 px-2.5 py-1 text-[11px] text-emerald-400">All monitored volcanoes at normal background</div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button onClick={() => setFilter('elevated')} className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${filter === 'elevated' ? 'bg-orange-500/15 border-orange-500/50 text-orange-300' : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'}`}>Elevated Only ({elevatedCount})</button>
        <button onClick={() => setFilter('all')} className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${filter === 'all' ? 'bg-slate-700 border-slate-600 text-slate-100' : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'}`}>All Volcanoes ({rows.length})</button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 p-4 text-sm text-slate-400">
          <span className="inline-block w-3 h-3 rounded-full border-2 border-orange-400 border-t-transparent animate-spin" />
          Acquiring volcanic alert telemetry…
        </div>
      )}

      {!loading && error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/40 bg-red-500/5 p-4">
          <div>
            <div className="text-sm font-medium text-red-400">Volcano feed unavailable</div>
            <code className="text-xs text-slate-500">{error}</code>
          </div>
          <button onClick={fetchVolcanoes} className="px-3 py-1.5 text-xs rounded-md bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30">Retry</button>
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-emerald-400">
          No volcanoes currently above normal background level. {rows.length} systems monitored.
        </div>
      )}

      <div className="flex flex-col gap-2">
        {(Array.isArray(visible) ? visible : []).map(v => {
          const av = aviationStyle(v.aviation_code);
          const open = expandedId === v.id;
          const ash = v.ash_cloud;
          const ashActive = ash && (ash.active === true || (typeof ash.height_ft === 'number' && ash.height_ft > 0));
          return (
            <div key={v.id} className={`rounded-lg border ${st.border} ${st.bg} overflow-visible`}>
              <button onClick={() => setExpandedId(open ? null : v.id)} className="w-full flex flex-wrap items-center justify-between gap-3 p-3 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: av.color, boxShadow: `0 0 8px ${av.color}` }} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100 truncate">{v.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{v.region}{typeof v.elevation_m === 'number' ? ` · ${Math.round(v.elevation_m)} m` : ''}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {ashActive && <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-700 text-slate-200 border border-slate-600">ASH CLOUD</span>}
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold border" style={{ color: av.color, borderColor: av.color }}>{v.aviation_code || 'N/A'}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${st.text} border ${st.border}`}>{st.label}</span>
                  <span className={`text-slate-500 text-xs transition-transform ${open ? 'rotate-90' : ''}`}>▸</span>
                </div>
              </button>
              {open && (
                <div className="border-t border-slate-800 p-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Current Activity</div>
                      <p className="text-slate-300 leading-relaxed mt-0.5">{v.activity || 'No activity narrative published by the responsible volcano observatory for this reporting cycle.'}</p>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Aviation Color Code</div>
                      <p className="mt-0.5" style={{ color: av.color }}>{av.label}</p>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Last Eruption</div>
                      <p className="text-slate-300 mt-0.5">{v.last_eruption || 'Not recorded in USGS catalog'}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Coordinates</div>
                      <p className="text-slate-300 mt-0.5">{typeof v.lat === 'number' && typeof v.lon === 'number' ? `${v.lat.toFixed(3)}°, ${v.lon.toFixed(3)}°` : 'Coordinates unavailable'}</p>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Ash Cloud Tracking</div>
                      {ashActive ? (
                        <div className="mt-0.5 space-y-0.5 text-slate-300">
                          <div>Plume height: {typeof ash.height_ft === 'number' ? `${Math.round(ash.height_ft).toLocaleString()} ft` : 'Unreported'}</div>
                          <div>Drift direction: {ash.direction || 'Unreported'}</div>
                          <div>Extent: {typeof ash.extent_km === 'number' ? `${Math.round(ash.extent_km)} km from vent` : 'Unreported'}</div>
                          <div>Advisory: {ash.advisory || 'See VAAC bulletin'}</div>
                        </div>
                      ) : (
                        <p className="text-slate-500 mt-0.5">No active ash emission detected. VAAC monitoring continues.</p>
                      )}
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">Report Updated</div>
                      <p className="text-slate-300 mt-0.5">{v.updated || 'Timestamp not supplied'}</p>
                    </div>
                    {v.url && <a href={v.url} target="_blank" rel="noreferrer" className="inline-block text-orange-400 hover:text-orange-300 underline">Open observatory report →</a>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
export default SeismicAndVolcanicLayoutBottomVo_04;