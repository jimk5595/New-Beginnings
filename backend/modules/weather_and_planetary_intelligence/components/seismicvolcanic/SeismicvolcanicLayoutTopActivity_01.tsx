import React, { useCallback, useEffect, useState } from 'react';
import { SeismicvolcanicLayoutTopActivity_01 } from 'lucide-react';



const SeismicvolcanicLayoutTopActivity_01:  React.FC = () => {
  const [seismicData, setSeismicData] = useState<any>(null);
  const [volcanoData, setVolcanoData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      setLoading(false);
      setError('Seismic telemetry timed out — retry.');
    }, 10000);
    try {
      const [sRes, vRes] = await Promise.all([
        fetch('/api/weather_and_planetary_intelligence/seismic/feed'),
        fetch('/api/weather_and_planetary_intelligence/volcano/feed')
      ]);
      if (sRes.ok) setSeismicData(await sRes.json());
      if (vRes.ok) setVolcanoData(await vRes.json());
    } catch (e) {
      setError('Failed to load seismic and volcanic data.');
    } finally {
      clearTimeout(t);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, 300000);
    return () => clearInterval(id);
  }, [fetchData]);

  const earthquakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
  const volcanoes = Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [];

  const now = Date.now();
  const last24h = earthquakes?.filter((eq: any) => {
    if (!eq.time_str) return false;
    const parts = eq.time_str.match(/(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})/);
    if (!parts) return false;
    const month = parseInt(parts[1]) - 1;
    const day = parseInt(parts[2]);
    const hour = parseInt(parts[3]);
    const min = parseInt(parts[4]);
    const d = new Date();
    d.setMonth(month);
    d.setDate(day);
    d.setHours(hour);
    d.setMinutes(min);
    return (now - d.getTime()) < 86400000;
  });

  const magRanges = [
    { label: 'M2.5–3.9', min: 2.5, max: 4.0, color: '#facc15' },
    { label: 'M4.0–5.9', min: 4.0, max: 6.0, color: '#f97316' },
    { label: 'M6.0+', min: 6.0, max: 10, color: '#ef4444' }
  ];

  const magCounts = magRanges?.map(r => ({
    ...r,
    count: last24h?.filter((eq: any) => typeof eq.magnitude === 'number' && eq.magnitude >= r.min && eq.magnitude < r.max).length
  }));

  const activeVolcanoes = volcanoes?.filter((v: any) => {
    const level = (v.alert_level || 'normal').toLowerCase();
    return ['warning', 'watch', 'advisory'].includes(level);
  });

  const alertCounts = [
    { label: 'Warning', color: '#ef4444', count: activeVolcanoes?.filter((v: any) => (v.alert_level || '').toLowerCase() === 'warning').length },
    { label: 'Watch', color: '#f97316', count: activeVolcanoes?.filter((v: any) => (v.alert_level || '').toLowerCase() === 'watch').length },
    { label: 'Advisory', color: '#facc15', count: activeVolcanoes?.filter((v: any) => (v.alert_level || '').toLowerCase() === 'advisory').length }
  ];

  const mostSignificant = last24h.length > 0
    ? last24h?.reduce((max: any, eq: any) => (typeof eq.magnitude === 'number' && (typeof max.magnitude !== 'number' || eq.magnitude > max.magnitude)) ? eq : max, last24h[0])
    : null;

  const totalQuakes = seismicData?.count ?? earthquakes.length ?? 0;
  const isUnavailable = totalQuakes === 0 && seismicData?.source_status === 'unavailable';

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <div className="animate-pulse space-y-3">
          <div className="h-8 bg-slate-800 rounded w-1/3"></div>
          <div className="grid grid-cols-3 gap-4">
            {[1,2,3].map(i => <div key={i} className="h-24 bg-slate-800 rounded"></div>)}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-4 flex items-center justify-between">
          <span className="text-red-400">{error}</span>
          <button onClick={fetchData} className="px-3 py-1 bg-red-700 text-white rounded hover:bg-red-600">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Activity size={24} className="text-orange-400" />
          Activity Summary
        </h2>
        <button onClick={fetchData} className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 rounded-lg text-sm hover:bg-slate-700 transition">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Earthquake Count Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Gauge size={18} className="text-orange-400" />
            <span className="text-sm text-slate-400">Earthquakes (7-Day M2.5+)</span>
          </div>
          {isUnavailable ? (
            <div className="text-amber-400 text-lg font-semibold">Awaiting telemetry</div>
          ) : (
            <div className="text-3xl font-bold text-slate-100">{totalQuakes}</div>
          )}
          <div className="mt-3 space-y-2">
            {magCounts?.map((m, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{backgroundColor: m.color}}></span>
                  <span className="text-slate-400">{m.label}</span>
                </span>
                <span className="font-semibold text-slate-200">{m.count}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-800 text-xs text-slate-500">
            Last 24h: {last24h.length} events
          </div>
        </div>

        {/* Active Volcanoes Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Mountain size={18} className="text-red-400" />
            <span className="text-sm text-slate-400">Active Volcanoes</span>
          </div>
          {volcanoData?.source_status === 'unavailable' ? (
            <div className="text-amber-400 text-lg font-semibold">Awaiting telemetry</div>
          ) : (
            <div className="text-3xl font-bold text-slate-100">{activeVolcanoes.length}</div>
          )}
          <div className="mt-3 space-y-2">
            {alertCounts?.map((a, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{backgroundColor: a.color}}></span>
                  <span className="text-slate-400">{a.label}</span>
                </span>
                <span className="font-semibold text-slate-200">{a.count}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-800 text-xs text-slate-500">
            Total monitored: {volcanoes.length}
          </div>
        </div>

        {/* Most Significant Event */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={18} className="text-yellow-400" />
            <span className="text-sm text-slate-400">Most Significant (24h)</span>
          </div>
          {mostSignificant ? (
            <button
              onClick={() => setSelectedEvent(mostSignificant)}
              className="w-full text-left space-y-2 hover:bg-slate-800/50 rounded-lg p-2 -m-2 transition"
            >
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-yellow-400">
                  {typeof mostSignificant.magnitude === 'number' ? `M${mostSignificant.magnitude.toFixed(1)}` : 'N/A'}
                </span>
                {mostSignificant.tsunami === 1 && (
                  <span className="text-xs bg-blue-900/50 text-blue-300 px-2 py-0.5 rounded">Tsunami</span>
                )}
              </div>
              <div className="text-sm text-slate-300 truncate">{mostSignificant.place || 'Unknown location'}</div>
              <div className="flex items-center gap-1 text-xs text-slate-500">
                <Clock size={12} />
                {mostSignificant.time_str || 'Unknown time'}
              </div>
              <div className="text-xs text-slate-500">
                Depth: {typeof mostSignificant.depth_km === 'number' ? `${mostSignificant.depth_km.toFixed(1)} km` : 'N/A'}
              </div>
            </button>
          ) : (
            <div className="text-slate-500 text-sm">No significant events in last 24 hours</div>
          )}
        </div>
      </div>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setSelectedEvent(null)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-100">Event Details</h3>
              <button onClick={() => setSelectedEvent(null)} className="text-slate-400 hover:text-slate-200">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-slate-400">Magnitude</span>
                <span className="font-semibold text-slate-100">
                  {typeof selectedEvent.magnitude === 'number' ? `M${selectedEvent.magnitude.toFixed(1)}` : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Depth</span>
                <span className="font-semibold text-slate-100">
                  {typeof selectedEvent.depth_km === 'number' ? `${selectedEvent.depth_km.toFixed(1)} km` : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Location</span>
                <span className="font-semibold text-slate-100 text-right max-w-[200px]">{selectedEvent.place || 'Unknown'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Time (UTC)</span>
                <span className="font-semibold text-slate-100">{selectedEvent.time_str || 'Unknown'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Coordinates</span>
                <span className="font-semibold text-slate-100">
                  {typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(2) : 'N/A'}°, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(2) : 'N/A'}°
                </span>
              </div>
              {selectedEvent.url && (
                <a href={selectedEvent.url} target="_blank" rel="noopener noreferrer" className="block text-blue-400 hover:underline text-sm mt-2">
                  View on USGS →
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicvolcanicLayoutTopActivity_01;