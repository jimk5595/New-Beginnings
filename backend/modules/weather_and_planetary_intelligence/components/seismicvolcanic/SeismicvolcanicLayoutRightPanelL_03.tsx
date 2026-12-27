import React, { useCallback, useEffect, useMemo, useState } from 'react';



const SeismicvolcanicLayoutRightPanelL_03:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [filterText, setFilterText] = useState('');
  const [minMag, setMinMag] = useState(0);

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      setLoading(false);
      setError('Seismic telemetry timed out — retry.');
    }, 10000);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const eqs = Array.isArray(data?.earthquakes) ? data.earthquakes : [];
      setEarthquakes(eqs);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (e: any) {
      setError(e?.message || 'Feed unavailable');
    } finally {
      clearTimeout(t);
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, 300000);
    return () => clearInterval(id);
  }, [fetchData]);

  const filtered = React.useMemo(() => {
    let list = earthquakes;
    if (minMag > 0) list = list?.filter((eq: any) => (eq.magnitude || 0) >= minMag);
    if (filterText.trim()) {
      const q = filterText.toLowerCase();
      list = list?.filter((eq: any) => (eq.place || '').toLowerCase().includes(q));
    }
    return list.slice(0, 80);
  }, [earthquakes, minMag, filterText]);

  const getDepthColor = (depth: number) => {
    if (depth <= 30) return '#f97316';
    if (depth <= 100) return '#ef4444';
    return '#8b5cf6';
  };

  const getDepthLabel = (depth: number) => {
    if (depth <= 30) return 'Shallow';
    if (depth <= 100) return 'Intermediate';
    return 'Deep';
  };

  const getMagColor = (mag: number) => {
    if (mag >= 6) return '#ef4444';
    if (mag >= 4.5) return '#f97316';
    if (mag >= 3) return '#eab308';
    return '#94a3b8';
  };

  const formatTimeAgo = (timeStr: string) => {
    try {
      const parsed = new Date(timeStr.replace(' UTC', 'Z'));
      if (isNaN(parsed.getTime())) return timeStr;
      const diffMs = Date.now() - parsed.getTime();
      const diffMin = Math.floor(diffMs / 60000);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      return `${Math.floor(diffHr / 24)}d ago`;
    } catch {
      return timeStr;
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 border-l border-slate-700 overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-slate-700 bg-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-orange-400" />
            <span className="text-sm font-semibold text-slate-100 tracking-wide">Live Seismic Feed</span>
          </div>
          <button
            onClick={fetchData}
            className="p-1.5 rounded-md hover:bg-slate-700 transition-colors"
            title="Refresh feed"
          >
            <RefreshCw size={14} className={`text-slate-400 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <Clock size={11} />
            {lastUpdated ? `Updated ${lastUpdated}` : 'Loading...'}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 font-mono">
            {filtered.length} events
          </span>
        </div>
        {/* Filters */}
        <div className="mt-2 flex gap-2">
          <input
            type="text"
            placeholder="Filter by location..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { /* filter applied via useMemo */ } }}
            className="flex-1 px-2 py-1 text-xs rounded bg-slate-700 border border-slate-600 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-orange-500"
          />
          <select
            value={minMag}
            onChange={(e) => setMinMag(Number(e.target.value))}
            className="px-2 py-1 text-xs rounded bg-slate-700 border border-slate-600 text-slate-200 focus:outline-none focus:border-orange-500"
          >
            <option value={0}>All M</option>
            <option value={2.5}>M2.5+</option>
            <option value={4}>M4+</option>
            <option value={5}>M5+</option>
            <option value={6}>M6+</option>
          </select>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex-shrink-0 mx-3 mt-2 p-2 rounded-md bg-red-900/30 border border-red-700/50 flex items-center justify-between">
          <span className="text-xs text-red-300">{error}</span>
          <button
            onClick={fetchData}
            className="text-xs px-2 py-0.5 rounded bg-red-700 text-white hover:bg-red-600"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && earthquakes.length === 0 && !error && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <span className="text-xs text-slate-400">Acquiring seismic telemetry...</span>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && filtered.length === 0 && !error && (
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="text-center">
            <AlertTriangle size={24} className="mx-auto mb-2 text-slate-500" />
            <span className="text-xs text-slate-400 block">No events match current filters</span>
            {earthquakes.length === 0 && (
              <span className="text-xs text-amber-400 block mt-1">Awaiting telemetry</span>
            )}
          </div>
        </div>
      )}

      {/* Event List */}
      {filtered.length > 0 && (
        <div className="flex-1 overflow-y-auto">
          {(Array.isArray(filtered) ? filtered : []).map((eq: any, idx: number) => {
            const mag = typeof eq.magnitude === 'number' ? eq.magnitude : 0;
            const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
            const isSelected = selectedEvent?.event_id === eq.event_id;
            return (
              <button
                key={eq.event_id || idx}
                onClick={() => setSelectedEvent(isSelected ? null : eq)}
                className={`w-full text-left px-4 py-2.5 border-b border-slate-800/60 transition-colors hover:bg-slate-800/50 ${isSelected ? 'bg-slate-800/70' : ''}`}
              >
                <div className="flex items-start gap-3">
                  {/* Magnitude Badge */}
                  <div
                    className="flex-shrink-0 w-11 h-11 rounded-lg flex items-center justify-center font-bold text-sm"
                    style={{ backgroundColor: `${getMagColor(mag)}20`, color: getMagColor(mag), border: `1px solid ${getMagColor(mag)}40` }}
                  >
                    {mag.toFixed(1)}
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-200 font-medium truncate leading-tight">
                      {eq.place || 'Unknown Location'}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <span
                          className="inline-block w-2 h-2 rounded-full"
                          style={{ backgroundColor: getDepthColor(depth) }}
                        />
                        {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km · {getDepthLabel(depth)}
                      </span>
                      <span>{formatTimeAgo(eq.time_str || '')}</span>
                    </div>
                    {eq.tsunami === 1 && (
                      <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] bg-cyan-900/40 text-cyan-300 border border-cyan-700/40">
                        Tsunami Flag
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    size={14}
                    className={`flex-shrink-0 text-slate-500 transition-transform ${isSelected ? 'rotate-180' : ''}`}
                  />
                </div>

                {/* Expanded Detail */}
                {isSelected && (
                  <div className="mt-2 ml-14 p-2 rounded-md bg-slate-800/80 border border-slate-700/50 text-[11px] space-y-1.5">
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                      <div>
                        <span className="text-slate-500">Magnitude:</span>{' '}
                        <span className="text-slate-200 font-mono">{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'} {eq.magnitude_type || 'ml'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Depth:</span>{' '}
                        <span className="text-slate-200 font-mono">{typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Latitude:</span>{' '}
                        <span className="text-slate-200 font-mono">{typeof eq.lat === 'number' ? eq.lat.toFixed(3) : 'N/A'}°</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Longitude:</span>{' '}
                        <span className="text-slate-200 font-mono">{typeof eq.lon === 'number' ? eq.lon.toFixed(3) : 'N/A'}°</span>
                      </div>
                    </div>
                    <div className="text-slate-400">
                      <span className="text-slate-500">Time:</span>{' '}
                      <span className="text-slate-300">{eq.time_str || 'N/A'}</span>
                    </div>
                    {eq.alert && (
                      <div>
                        <span className="text-slate-500">Alert Level:</span>{' '}
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-yellow-900/40 text-yellow-300">{eq.alert}</span>
                      </div>
                    )}
                    {eq.url && (
                      <a
                        href={eq.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        USGS Event Page →
                      </a>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Footer Summary */}
      <div className="flex-shrink-0 px-4 py-2 border-t border-slate-700 bg-slate-800/60 flex items-center justify-between text-[10px] text-slate-500">
        <span>USGS M2.5+ · 7-Day Window</span>
        <span className="flex items-center gap-1">
          <Gauge size={10} />
          {earthquakes.length > 0 ? `${earthquakes.length} total` : '—'}
        </span>
      </div>
    </div>
  );
};
export default SeismicvolcanicLayoutRightPanelL_03;