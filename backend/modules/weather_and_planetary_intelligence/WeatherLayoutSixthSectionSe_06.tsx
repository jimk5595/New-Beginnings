import React, { useEffect, useState } from 'react';



const WeatherLayoutSixthSectionSe_06:  React.FC = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!navigator.geolocation) {
      setError('Geolocation unavailable — showing national alert feed.');
      setCoords({ lat: 40.7128, lon: -74.006 });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!cancelled) setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => {
        if (!cancelled) {
          setError('Location access denied — enter your city to localize alerts.');
          setCoords({ lat: 40.7128, lon: -74.006 });
        }
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!coords) return;
    let alive = true;
    const timer = setTimeout(() => {
      if (alive && loading) {
        setLoading(false);
        setError('Alert service timed out after 10 seconds.');
      }
    }, 10000);

    const fetchAlerts = async () => {
      try {
        const res = await fetch(
          `/api/weather_and_planetary_intelligence/weather/alerts?lat=${coords.lat}&lon=${coords.lon}`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!alive) return;
        const list = Array.isArray(data?.alerts) ? data.alerts : [];
        setAlerts(list);
        setError(null);
      } catch (e: any) {
        if (!alive) return;
        setAlerts([]);
        setError('Live alert data temporarily unavailable from OpenWeatherMap.');
      } finally {
        if (alive) { setLoading(false); clearTimeout(timer); }
      }
    };

    fetchAlerts();
    const poll = setInterval(fetchAlerts, 120000);
    return () => { alive = false; clearTimeout(timer); clearInterval(poll); };
  }, [coords]);

  const severityRank = (sev: string): number => {
    const s = String(sev || '').toLowerCase();
    if (s.includes('extreme')) return 4;
    if (s.includes('severe')) return 3;
    if (s.includes('moderate')) return 2;
    if (s.includes('minor')) return 1;
    return 0;
  };

  const palette = (sev: string) => {
    const r = severityRank(sev);
    if (r === 4) return { bar: '#7f1d1d', bg: 'rgba(127,29,29,0.22)', border: '#ef4444', text: '#fecaca', chip: '#ef4444' };
    if (r === 3) return { bar: '#7c2d12', bg: 'rgba(124,45,18,0.22)', border: '#f97316', text: '#fed7aa', chip: '#f97316' };
    if (r === 2) return { bar: '#713f12', bg: 'rgba(113,63,18,0.20)', border: '#eab308', text: '#fef08a', chip: '#eab308' };
    return { bar: '#1e3a8a', bg: 'rgba(30,58,138,0.20)', border: '#3b82f6', text: '#bfdbfe', chip: '#3b82f6' };
  };

  const fmtTime = (v: any): string => {
    if (typeof v === 'number' && v > 0) {
      return new Date(v * 1000).toLocaleString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    }
    if (typeof v === 'string' && v.length > 0 && !/^\d+$/.test(v)) return v;
    return 'Time not specified';
  };

  const visible = (Array.isArray(alerts) ? alerts : [])
    .filter((a: any) => !dismissed[String(a?.event || '') + String(a?.start || '')])
    .sort((a: any, b: any) => severityRank(b?.severity) - severityRank(a?.severity));

  if (loading) {
    return (
      <div className="w-full rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-3 flex items-center gap-3">
        <Loader2 size={18} className="animate-spin text-sky-400" />
        <span className="text-sm text-slate-300">Scanning active severe weather alerts…</span>
      </div>
    );
  }

  if (visible.length === 0) {
    return (
      <div className="w-full rounded-xl border border-emerald-800/60 bg-emerald-950/30 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck size={18} className="text-emerald-400" />
          <div>
            <p className="text-sm font-semibold text-emerald-200">No active severe weather alerts</p>
            <p className="text-xs text-emerald-400/70">
              {error ? error : 'National Weather Service and OpenWeatherMap report no watches, warnings, or advisories for this location.'}
            </p>
          </div>
        </div>
        <button
          onClick={() => { setLoading(true); setCoords(coords ? { ...coords } : { lat: 40.7128, lon: -74.006 }); }}
          className="shrink-0 rounded-lg border border-emerald-700 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-900/50 transition-colors"
        >
          Recheck
        </button>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <AlertTriangle size={16} className="text-orange-400" />
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-300">
            Active Severe Alerts · {visible.length}
          </h3>
        </div>
        <span className="text-[10px] text-slate-500">Auto-refresh every 2 min</span>
      </div>

      {(Array.isArray(visible) ? visible : []).map((alert: any, idx: number) => {
        const p = palette(alert?.severity);
        const key = String(alert?.event || 'Alert') + String(alert?.start || idx);
        const isOpen = expandedIdx === idx;
        const desc = String(alert?.description || alert?.plain_english || '').trim();
        const shortDesc = desc.length > 190 ? desc.slice(0, 190).trim() + '…' : desc;
        return (
          <div
            key={key}
            className="w-full overflow-hidden rounded-xl border"
            style={{ borderColor: p.border, background: p.bg }}
          >
            <div className="flex items-stretch">
              <div style={{ width: 5, background: p.chip }} />
              <div className="flex-1 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <CloudLightning size={22} style={{ color: p.chip }} className="mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold leading-tight" style={{ color: p.text }}>
                          {String(alert?.event || 'Weather Alert')}
                        </h4>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950"
                          style={{ background: p.chip }}
                        >
                          {String(alert?.severity || 'Unknown')}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                        <Clock size={12} />
                        {fmtTime(alert?.start)} → {fmtTime(alert?.end)}
                      </p>
                      {alert?.sender_name ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">Issued by {String(alert.sender_name)}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setExpandedIdx(isOpen ? null : idx)}
                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-white/5"
                      style={{ borderColor: p.border, color: p.text }}
                    >
                      {isOpen ? 'Collapse' : 'Full Threat Brief'}
                    </button>
                    <button
                      onClick={() => setDismissed((prev) => ({ ...prev, [key]: true }))}
                      aria-label="Dismiss alert"
                      className="rounded-lg border border-slate-600 p-1.5 text-slate-400 hover:bg-white/5 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {shortDesc ? (
                  <p className="mt-3 text-sm leading-relaxed text-slate-200">{shortDesc}</p>
                ) : (
                  <p className="mt-3 text-sm text-slate-400">
                    No narrative supplied by the issuing agency — expand for raw advisory metadata.
                  </p>
                )}

                {isOpen && (
                  <div className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2" style={{ borderColor: p.border }}>
                    <div className="sm:col-span-2">
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                        Plain-English Threat Description
                      </p>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">
                        {desc || 'The issuing agency provided no descriptive text for this advisory.'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-900/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Certainty</p>
                      <p className="mt-1 text-sm text-slate-200">{String(alert?.certainty || 'Not specified')}</p>
                    </div>
                    <div className="rounded-lg bg-slate-900/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Urgency</p>
                      <p className="mt-1 text-sm text-slate-200">{String(alert?.urgency || 'Not specified')}</p>
                    </div>
                    {(Array.isArray(alert?.tags) ? alert.tags : []).length > 0 && (
                      <div className="sm:col-span-2 flex flex-wrap gap-1.5">
                        {(Array.isArray(alert?.tags) ? alert.tags : []).map((t: any, ti: number) => (
                          <span
                            key={`${key}-tag-${ti}`}
                            className="rounded-md border border-slate-600 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-300"
                          >
                            {String(t)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
export default WeatherLayoutSixthSectionSe_06;