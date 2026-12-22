import React, { useCallback, useEffect, useState } from 'react';
const WeatherLayoutSixthSectionSe_06:  React.FC = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);

  const getSeverityConfig = (severity: string) => {
    const s = severity.toLowerCase();
    if (s.includes('extreme') || s.includes('severe')) return { bg: 'bg-red-950/80', border: 'border-red-500', text: 'text-red-300', badge: 'bg-red-600', icon: '🔴', pulse: true };
    if (s.includes('moderate') || s.includes('warning')) return { bg: 'bg-orange-950/80', border: 'border-orange-500', text: 'text-orange-300', badge: 'bg-orange-600', icon: '🟠', pulse: true };
    if (s.includes('minor') || s.includes('advisory') || s.includes('watch')) return { bg: 'bg-yellow-950/80', border: 'border-yellow-500', text: 'text-yellow-300', badge: 'bg-yellow-600', icon: '🟡', pulse: false };
    return { bg: 'bg-blue-950/80', border: 'border-blue-500', text: 'text-blue-300', badge: 'bg-blue-600', icon: '🔵', pulse: false };
  };

  const getTypeIcon = (type: string) => {
    const t = type.toLowerCase();
    if (t.includes('tornado')) return '🌪️';
    if (t.includes('hurricane') || t.includes('typhoon') || t.includes('tropical')) return '🌀';
    if (t.includes('flood')) return '🌊';
    if (t.includes('fire') || t.includes('wildfire')) return '🔥';
    if (t.includes('snow') || t.includes('blizzard') || t.includes('ice') || t.includes('winter')) return '❄️';
    if (t.includes('wind')) return '💨';
    if (t.includes('thunder') || t.includes('lightning') || t.includes('storm')) return '⛈️';
    if (t.includes('heat') || t.includes('excessive')) return '🌡️';
    if (t.includes('cold') || t.includes('freeze') || t.includes('frost')) return '🧊';
    if (t.includes('fog') || t.includes('visibility')) return '🌫️';
    if (t.includes('dust') || t.includes('sand')) return '🏜️';
    if (t.includes('earthquake') || t.includes('quake')) return '🌍';
    if (t.includes('tsunami')) return '🌊';
    if (t.includes('volcano') || t.includes('ash')) return '🌋';
    if (t.includes('rain') || t.includes('shower')) return '🌧️';
    if (t.includes('drizzle')) return '🌦️';
    if (t.includes('hail')) return '🌨️';
    return '⚠️';
  };

  const fetchAlerts = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/alerts?lat=${targetLat}&lon=${targetLon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const alertList = Array.isArray(data?.alerts) ? data.alerts : Array.isArray(data) ? data : [];
      setAlerts(alertList);
    } catch (e: any) {
      setError(e?.message || 'Failed to load alerts');
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      const fallbackLat = 40.7128;
      const fallbackLon = -74.0060;
      setLat(fallbackLat);
      setLon(fallbackLon);
      fetchAlerts(fallbackLat, fallbackLon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const cl = pos.coords.latitude;
        const co = pos.coords.longitude;
        setLat(cl);
        setLon(co);
        fetchAlerts(cl, co);
      },
      () => {
        const fallbackLat = 40.7128;
        const fallbackLon = -74.0060;
        setLat(fallbackLat);
        setLon(fallbackLon);
        fetchAlerts(fallbackLat, fallbackLon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchAlerts]);

  useEffect(() => {
    if (lat !== null && lon !== null) {
      const interval = setInterval(() => fetchAlerts(lat, lon), 300000);
      return () => clearInterval(interval);
    }
  }, [lat, lon, fetchAlerts]);

  if (loading) {
    return (
      <div className="w-full bg-slate-900/60 border border-slate-700 rounded-xl p-4 flex items-center gap-3">
        <div className="animate-spin h-5 w-5 border-2 border-orange-400 border-t-transparent rounded-full" />
        <span className="text-slate-400 text-sm">Scanning for severe weather alerts...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full bg-slate-900/60 border border-slate-700 rounded-xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-slate-500 text-sm">⚠️</span>
          <span className="text-slate-400 text-sm">{error}</span>
        </div>
        <button
          onClick={() => lat !== null && lon !== null && fetchAlerts(lat, lon)}
          className="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs rounded-lg transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!Array.isArray(alerts) || alerts.length === 0) {
    return (
      <div className="w-full bg-emerald-950/40 border border-emerald-700/50 rounded-xl p-4 flex items-center gap-3">
        <span className="text-emerald-400 text-lg">✅</span>
        <div>
          <p className="text-emerald-300 text-sm font-semibold">No Active Severe Weather Alerts</p>
          <p className="text-emerald-500/70 text-xs mt-0.5">All clear for your area. Monitoring conditions continuously.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <h3 className="text-red-300 text-sm font-bold uppercase tracking-wider">
            {alerts.length} Active Alert{alerts.length > 1 ? 's' : ''}
          </h3>
        </div>
        <button
          onClick={() => lat !== null && lon !== null && fetchAlerts(lat, lon)}
          className="text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center gap-1"
        >
          ↻ Refresh
        </button>
      </div>

      {(Array.isArray(alerts) ? alerts : []).map((alert: any, idx: number) => {
        const sev = String(alert.severity || alert.event || 'unknown');
        const alertType = String(alert.event || alert.type || 'Weather Alert');
        const sender = String(alert.sender || alert.sender_name || '');
        const description = String(alert.description || '');
        const start = alert.start_time ?? alert.startTime ?? alert.onset ?? '';
        const end = alert.end_time ?? alert.endTime ?? alert.expires ?? '';
        const areas = Array.isArray(alert.areas) ? alert.areas : [];
        const config = getSeverityConfig(sev);
        const isExpanded = expandedIdx === idx;

        const formatTime = (t: any): string => {
          if (!t) return 'N/A';
          if (typeof t === 'number') {
            try { return new Date(t * (t < 1e12 ? 1000 : 1)).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return 'N/A'; }
          }
          const d = new Date(t);
          return isNaN(d.getTime()) ? String(t) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        };

        return (
          <div
            key={idx}
            className={`${config.bg} border ${config.border} rounded-xl overflow-hidden transition-all duration-200`}
          >
            <button
              onClick={() => setExpandedIdx(isExpanded ? null : idx)}
              className="w-full text-left p-4 flex items-start gap-3 hover:bg-white/5 transition-colors"
            >
              <div className="text-2xl mt-0.5 flex-shrink-0">
                {getTypeIcon(alertType)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className={`${config.badge} text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide`}>
                    {sev}
                  </span>
                  <span className="text-white font-semibold text-sm truncate">{alertType}</span>
                  {config.pulse && (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-400" />
                    </span>
                  )}
                </div>
                <p className={`${config.text} text-xs leading-relaxed line-clamp-2`}>
                  {description || `Active ${alertType} in effect.`}
                </p>
                <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
                  {start && (
                    <span className="flex items-center gap-1">
                      <span className="text-slate-500">From:</span> {formatTime(start)}
                    </span>
                  )}
                  {end && (
                    <span className="flex items-center gap-1">
                      <span className="text-slate-500">Until:</span> {formatTime(end)}
                    </span>
                  )}
                  {sender && (
                    <span className="flex items-center gap-1">
                      <span className="text-slate-500">Source:</span> {sender}
                    </span>
                  )}
                </div>
              </div>
              <span className={`${config.text} text-xs flex-shrink-0 mt-1 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}>
                ▼
              </span>
            </button>

            {isExpanded && (
              <div className="border-t border-white/10 px-4 pb-4 pt-3 space-y-3">
                <div>
                  <p className="text-slate-400 text-[10px] uppercase tracking-wider font-semibold mb-1">Full Description</p>
                  <p className="text-slate-200 text-sm leading-relaxed whitespace-pre-wrap">
                    {description || 'No detailed description available for this alert.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-black/20 rounded-lg p-3">
                    <p className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Onset / Start</p>
                    <p className="text-slate-200 text-sm font-medium">{formatTime(start)}</p>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <p className="text-slate-500 text-[10px] uppercase tracking-wider mb-1">Expires / End</p>
                    <p className="text-slate-200 text-sm font-medium">{formatTime(end)}</p>
                  </div>
                </div>

                {areas.length > 0 && (
                  <div>
                    <p className="text-slate-400 text-[10px] uppercase tracking-wider font-semibold mb-1">Affected Areas</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(Array.isArray(areas) ? areas : []).map((area: any, ai: number) => (
                        <span key={ai} className="bg-black/30 text-slate-300 text-xs px-2 py-1 rounded-md">
                          {typeof area === 'string' ? area : String(area.name || area.area || JSON.stringify(area))}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {alert.urgency && (
                  <div className="flex items-center gap-4 text-xs">
                    <div>
                      <span className="text-slate-500">Urgency: </span>
                      <span className="text-slate-300 font-medium">{String(alert.urgency)}</span>
                    </div>
                    {alert.certainty && (
                      <div>
                        <span className="text-slate-500">Certainty: </span>
                        <span className="text-slate-300 font-medium">{String(alert.certainty)}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <div className={`h-1 flex-1 rounded-full ${config.badge} opacity-60`} />
                  <span className={`${config.text} text-[10px] font-medium`}>{config.icon} {sev.toUpperCase()}</span>
                  <div className={`h-1 flex-1 rounded-full ${config.badge} opacity-60`} />
                </div>
              </div>
            )}
          </div>
        );
      })}

      <p className="text-slate-600 text-[10px] text-center pt-1">
        Alerts auto-refresh every 5 minutes · Source: OpenWeatherMap One Call 3.0
      </p>
    </div>
  );
};
export default WeatherLayoutSixthSectionSe_06;