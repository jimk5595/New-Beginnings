import React, { useCallback, useEffect, useMemo, useState } from 'react';



const HazardCenterLayoutTopActiveThrea_01:  React.FC = () => {
  const [hazardData, setHazardData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [expandedCat, setExpandedCat] = React.useState<string | null>(null);

  const fetchHazards = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setHazardData(data);
    } catch (e: any) {
      setError(e?.message || 'Upstream unavailable');
      setHazardData({ earthquake_count: 0, storm_count: 0, wildfire_count: 0, flood_count: 0, volcano_count: 0, earthquakes: [], storms: [], wildfires: [], floods: [], volcanoes: [] });
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchHazards();
    const iv = setInterval(fetchHazards, 300000);
    return () => clearInterval(iv);
  }, [fetchHazards]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      if (loading) { setLoading(false); setError('Request timed out — retry below.'); }
    }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const safeArr = (v: any): any[] => (Array.isArray(v) ? v : []);

  const categories = React.useMemo(() => {
    const d = hazardData || {};
    const eqs = safeArr(d.earthquakes);
    const storms = safeArr(d.storms);
    const fires = safeArr(d.wildfires);
    const floods = safeArr(d.floods);
    const volcs = safeArr(d.volcanoes);
    const maxMag = eqs.reduce((m: number, e: any) => Math.max(m, Number(e?.magnitude) || 0), 0);
    const activeVolcs = volcs.filter((v: any) => {
      const lvl = String(v?.alert_level || 'normal').toLowerCase();
      return lvl !== 'normal' && lvl !== 'background';
    });
    return [
      { key: 'seismic', label: 'Earthquakes (7-Day M2.5+)', count: Number(d.earthquake_count ?? eqs.length) || 0, color: '#f97316', items: eqs.slice(0, 8).map((e: any) => ({ name: e?.place || 'Unnamed event', detail: `M${typeof e?.magnitude === 'number' ? e.magnitude.toFixed(1) : '—'} · depth ${typeof e?.depth_km === 'number' ? e.depth_km.toFixed(0) : '—'} km`, time: e?.time_str || '' })), severity: maxMag >= 6 ? 'critical' : maxMag >= 4.5 ? 'elevated' : 'nominal', peak: maxMag > 0 ? `Peak M${maxMag.toFixed(1)}` : 'No significant events' },
      { key: 'storms', label: 'Active Tropical Storms', count: Number(d.storm_count ?? storms.length) || 0, color: '#22d3ee', items: storms.slice(0, 8).map((s: any) => ({ name: s?.name || 'Unnamed system', detail: `${s?.classification || 'Tropical system'} · ${typeof s?.wind_kt === 'number' ? s.wind_kt + ' kt' : 'winds n/a'}`, time: s?.date || '' })), severity: storms.length > 0 ? 'elevated' : 'nominal', peak: storms.length > 0 ? `${storms.length} named system(s) worldwide` : 'All basins quiet' },
      { key: 'wildfire', label: 'Active Wildfires', count: Number(d.wildfire_count ?? fires.length) || 0, color: '#ef4444', items: fires.slice(0, 8).map((f: any) => ({ name: f?.name || f?.location || 'Fire detection', detail: typeof f?.frp === 'number' ? `FRP ${f.frp.toFixed(1)} MW` : 'Thermal anomaly', time: f?.date || '' })), severity: fires.length > 20 ? 'critical' : fires.length > 0 ? 'elevated' : 'nominal', peak: fires.length > 0 ? `${fires.length} thermal detections` : 'No active detections' },
      { key: 'floods', label: 'Flood Warnings', count: Number(d.flood_count ?? floods.length) || 0, color: '#3b82f6', items: floods.slice(0, 8).map((f: any) => ({ name: f?.name || 'Flood event', detail: `Severity: ${f?.severity || 'unspecified'}`, time: f?.date || '' })), severity: floods.length > 0 ? 'elevated' : 'nominal', peak: floods.length > 0 ? `${floods.length} GDACS flood alert(s)` : 'No active flood alerts' },
      { key: 'volcano', label: 'Volcanic Alerts', count: Number(d.volcano_count ?? activeVolcs.length) || 0, color: '#a855f7', items: activeVolcs.slice(0, 8).map((v: any) => ({ name: v?.name || 'Volcano', detail: `Alert: ${String(v?.alert_level || '').toUpperCase()} · Aviation: ${v?.color_code || 'n/a'}`, time: v?.date || '' })), severity: activeVolcs.some((v: any) => String(v?.alert_level || '').toLowerCase() === 'warning') ? 'critical' : activeVolcs.length > 0 ? 'elevated' : 'nominal', peak: activeVolcs.length > 0 ? `${activeVolcs.length} elevated alert(s)` : 'All monitored volcanoes normal' },
    ];
  }, [hazardData]);

  const totalThreats = categories.reduce((s, c) => s + c.count, 0);
  const criticalCats = categories.filter(c => c.severity === 'critical');
  const highest = [...categories].sort((a, b) => (b.severity === 'critical' ? 2 : b.severity === 'elevated' ? 1 : 0) - (a.severity === 'critical' ? 2 : a.severity === 'elevated' ? 1 : 0) || b.count - a.count)[0];

  const sevBadge = (sev: string) => sev === 'critical'
    ? { bg: 'rgba(239,68,68,0.15)', border: '#ef4444', text: '#fca5a5', label: 'CRITICAL' }
    : sev === 'elevated'
      ? { bg: 'rgba(245,158,11,0.12)', border: '#f59e0b', text: '#fcd34d', label: 'ELEVATED' }
      : { bg: 'rgba(34,197,94,0.1)', border: '#22c55e', text: '#86efac', label: 'NOMINAL' };

  if (loading && !hazardData) {
    return (
      <div className="w-full rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex items-center gap-3">
          <Loader2 className="animate-spin text-orange-400" size={20} />
          <span className="text-sm text-slate-400">Aggregating global threat telemetry (USGS · NHC · GDACS · NASA FIRMS)...</span>
        </div>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-3">
          {[0, 1, 2, 3, 4].map(i => <div key={i} className="h-24 rounded-lg bg-slate-800/60 animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full rounded-xl border border-slate-800 bg-slate-900/70 overflow-visible">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <ShieldOff className="text-orange-400" size={22} />
          <div>
            <h2 className="text-base font-semibold text-slate-100 tracking-wide">Active Threat Summary</h2>
            <p className="text-xs text-slate-500">Live multi-agency aggregation · refreshes every 5 min</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {error && <span className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1">Live data degraded: {error}</span>}
          <div className="text-right">
            <div className="text-2xl font-bold text-slate-100">{totalThreats}</div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">Total Active Events</div>
          </div>
          <button onClick={fetchHazards} className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md px-3 py-2 transition-colors">
            <Timer size={14} /> Refresh
          </button>
        </div>
      </div>

      {highest && highest.severity !== 'nominal' && (
        <button
          onClick={() => setExpandedCat(expandedCat === highest.key ? null : highest.key)}
          className="w-full text-left px-5 py-3 flex items-center gap-3 border-b border-slate-800 hover:bg-slate-800/40 transition-colors"
          style={{ background: highest.severity === 'critical' ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.06)' }}
        >
          <CloudLightning size={18} style={{ color: highest.color }} />
          <span className="text-sm font-medium text-slate-200">Highest severity: {highest.label}</span>
          <span className="text-xs px-2 py-0.5 rounded-full border" style={{ borderColor: sevBadge(highest.severity).border, color: sevBadge(highest.severity).text, background: sevBadge(highest.severity).bg }}>{sevBadge(highest.severity).label}</span>
          <span className="text-xs text-slate-400 ml-auto">{highest.peak} — click to inspect</span>
        </button>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-5">
        {categories.map(cat => {
          const badge = sevBadge(cat.severity);
          const isOpen = expandedCat === cat.key;
          return (
            <button
              key={cat.key}
              onClick={() => setExpandedCat(isOpen ? null : cat.key)}
              className="text-left rounded-lg border p-4 transition-colors hover:bg-slate-800/50 focus:outline-none"
              style={{ borderColor: isOpen ? cat.color : '#1e293b', background: isOpen ? 'rgba(30,41,59,0.6)' : 'rgba(15,23,42,0.5)' }}
            >
              <div className="flex items-center justify-between">
                <CircleDot size={14} style={{ color: cat.color }} />
                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border" style={{ borderColor: badge.border, color: badge.text, background: badge.bg }}>{badge.label}</span>
              </div>
              <div className="mt-2 text-3xl font-bold" style={{ color: cat.count > 0 ? cat.color : '#64748b' }}>{cat.count}</div>
              <div className="mt-1 text-[11px] leading-tight text-slate-400">{cat.label}</div>
              <div className="mt-2 text-[10px] text-slate-500 truncate">{cat.peak}</div>
            </button>
          );
        })}
      </div>

      {expandedCat && (() => {
        const cat = categories.find(c => c.key === expandedCat);
        if (!cat) return null;
        return (
          <div className="mx-5 mb-5 rounded-lg border border-slate-700 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CircleDot size={14} style={{ color: cat.color }} />
                <span className="text-sm font-semibold text-slate-200">{cat.label} — Event Detail</span>
              </div>
              <button onClick={() => setExpandedCat(null)} className="text-slate-500 hover:text-slate-300 p-1"><X size={16} /></button>
            </div>
            {cat.items.length === 0 ? (
              <p className="text-xs text-slate-500">No active events in this category — sources confirm quiet conditions.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {cat.items.map((item: any, i: number) => (
                  <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-slate-900/70 border border-slate-800 px-3 py-2">
                    <MapPinOff size={12} className="text-slate-500 shrink-0" />
                    <span className="text-xs font-medium text-slate-200">{item.name}</span>
                    <span className="text-[11px] text-slate-400">{item.detail}</span>
                    {item.time && <span className="text-[10px] text-slate-600 ml-auto">{item.time}</span>}
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[10px] text-slate-600">Sources: USGS 2.5_week feed · NHC CurrentStorms · GDACS RSS · NASA FIRMS · USGS VHP. Counts reflect the same feeds used on domain pages.</p>
          </div>
        );
      })()}

      {criticalCats.length > 1 && (
        <div className="px-5 pb-4">
          <div className="flex items-center gap-2 text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
            <XOctagon size={14} />
            <span>{criticalCats.length} categories at CRITICAL severity simultaneously — cross-domain convergence elevated. Review Seismic and Hazard maps for overlapping zones.</span>
          </div>
        </div>
      )}
    </div>
  );
};
export default HazardCenterLayoutTopActiveThrea_01;