import React, { useCallback, useEffect, useMemo, useState } from 'react';
const SeismicLayoutBottomVolcanic_04:  React.FC = () => {
  const [volcanoes, setVolcanoes] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedVolcano, setSelectedVolcano] = React.useState<any | null>(null);
  const [filterLevel, setFilterLevel] = React.useState<string>('all');

  const fetchVolcanoes = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/volcano/feed');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setVolcanoes(Array.isArray(data?.volcanoes) ? data.volcanoes : []);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Failed to load volcanic data');
      setVolcanoes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchVolcanoes();
    const interval = setInterval(fetchVolcanoes, 300000);
    return () => clearInterval(interval);
  }, [fetchVolcanoes]);

  const getAlertColor = (level: string): string => {
    const l = (level || '').toLowerCase();
    if (l === 'warning') return '#ef4444';
    if (l === 'watch') return '#f97316';
    if (l === 'advisory') return '#eab308';
    if (l === 'normal' || l === 'background') return '#22c55e';
    return '#6b7280';
  };

  const getAviationColor = (level: string): string => {
    const l = (level || '').toLowerCase();
    if (l === 'warning') return '#dc2626';
    if (l === 'watch') return '#ea580c';
    if (l === 'advisory') return '#ca8a04';
    return '#16a34a';
  };

  const getAviationLabel = (level: string): string => {
    const l = (level || '').toLowerCase();
    if (l === 'warning') return 'RED';
    if (l === 'watch') return 'ORANGE';
    if (l === 'advisory') return 'YELLOW';
    return 'GREEN';
  };

  const filteredVolcanoes = React.useMemo(() => {
    if (filterLevel === 'all') return volcanoes;
    if (filterLevel === 'active') return volcanoes.filter(v => {
      const l = (v.alert_level || '').toLowerCase();
      return l !== 'normal' && l !== 'background';
    });
    return volcanoes.filter(v => (v.alert_level || '').toLowerCase() === filterLevel);
  }, [volcanoes, filterLevel]);

  const activeCount = React.useMemo(() =>
    volcanoes.filter(v => {
      const l = (v.alert_level || '').toLowerCase();
      return l !== 'normal' && l !== 'background';
    }).length, [volcanoes]);

  const formatLastEruption = (dateStr: string | null): string => {
    if (!dateStr) return 'Unknown';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 'Unknown';
      const now = new Date();
      const diffMs = now.getTime() - d.getTime();
      const diffYears = Math.floor(diffMs / (365.25 * 24 * 3600 * 1000));
      if (diffYears > 0) return `${diffYears} year${diffYears > 1 ? 's' : ''} ago`;
      const diffDays = Math.floor(diffMs / (24 * 3600 * 1000));
      if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      const diffHrs = Math.floor(diffMs / (3600 * 1000));
      return `${diffHrs} hour${diffHrs !== 1 ? 's' : ''} ago`;
    } catch { return 'Unknown'; }
  };

  if (loading) {
    return (
      <div className="w-full p-4 bg-slate-900 rounded-xl border border-slate-700">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-400 text-sm">Loading volcanic monitoring data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-900 rounded-xl border border-slate-700 overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-700 bg-slate-800/50">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2">
                <path d="M8 2h8l4 10H4L8 2z" />
                <path d="M4 12l2 10h12l2-10" />
                <circle cx="12" cy="6" r="1" fill="#f97316" />
              </svg>
            </div>
            <div>
              <h3 className="text-white font-semibold text-base">Volcanic Status Monitor</h3>
              <p className="text-slate-400 text-xs mt-0.5">
                {volcanoes.length} tracked · {activeCount} active alert{activeCount !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {['all', 'active', 'warning', 'watch', 'advisory'].map(f => (
              <button
                key={f}
                onClick={() => setFilterLevel(f)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  filterLevel === f
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
            <button
              onClick={fetchVolcanoes}
              className="ml-2 px-3 py-1.5 rounded-md text-xs bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
            >
              ↻ Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="px-5 py-3 bg-red-900/20 border-b border-red-800/50">
          <p className="text-red-400 text-sm">⚠ {error}</p>
        </div>
      )}

      {/* Volcano List */}
      <div className="max-h-[520px] overflow-y-auto">
        {filteredVolcanoes.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-slate-500 text-sm">No volcanoes match the current filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {(Array.isArray(filteredVolcanoes) ? filteredVolcanoes : []).map((v: any, idx: number) => {
              const alertLevel = (v.alert_level || 'normal').toLowerCase();
              const isActive = alertLevel !== 'normal' && alertLevel !== 'background';
              const isSelected = selectedVolcano?.id === v.id || selectedVolcano?.name === v.name;

              return (
                <div key={v.id || v.name || idx}>
                  <button
                    onClick={() => setSelectedVolcano(isSelected ? null : v)}
                    className={`w-full text-left px-5 py-4 hover:bg-slate-800/50 transition-colors ${
                      isSelected ? 'bg-slate-800/70' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="inline-block w-3 h-3 rounded-full flex-shrink-0"
                            style={{ backgroundColor: getAlertColor(alertLevel) }}
                          />
                          <h4 className="text-white font-medium text-sm truncate">{v.name || 'Unknown'}</h4>
                          {isActive && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-500/20 text-red-400 animate-pulse">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-slate-400 text-xs truncate">
                          {v.location || v.region || 'Location unknown'}
                        </p>
                        {v.last_eruption && (
                          <p className="text-slate-500 text-xs mt-1">
                            Last eruption: {formatLastEruption(v.last_eruption)}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-2 flex-shrink-0">
                        <div
                          className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide"
                          style={{
                            backgroundColor: `${getAviationColor(alertLevel)}20`,
                            color: getAviationColor(alertLevel),
                            border: `1px solid ${getAviationColor(alertLevel)}40`
                          }}
                        >
                          ✈ {getAviationLabel(alertLevel)}
                        </div>
                        <span
                          className="text-xs font-medium capitalize"
                          style={{ color: getAlertColor(alertLevel) }}
                        >
                          {alertLevel}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Expanded Detail Panel */}
                  {isSelected && (
                    <div className="px-5 pb-4 bg-slate-800/30 border-t border-slate-700/50">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                        <div className="bg-slate-800 rounded-lg p-3">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wide mb-1">Alert Level</p>
                          <p className="text-sm font-semibold capitalize" style={{ color: getAlertColor(alertLevel) }}>
                            {alertLevel}
                          </p>
                        </div>
                        <div className="bg-slate-800 rounded-lg p-3">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wide mb-1">Aviation Color</p>
                          <p className="text-sm font-semibold" style={{ color: getAviationColor(alertLevel) }}>
                            {getAviationLabel(alertLevel)}
                          </p>
                        </div>
                        <div className="bg-slate-800 rounded-lg p-3">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wide mb-1">Elevation</p>
                          <p className="text-sm font-semibold text-white">
                            {typeof v.elevation_ft === 'number' ? `${Math.round(v.elevation_ft).toLocaleString()} ft` : '—'}
                          </p>
                        </div>
                        <div className="bg-slate-800 rounded-lg p-3">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wide mb-1">Coordinates</p>
                          <p className="text-sm font-semibold text-white">
                            {typeof v.lat === 'number' && typeof v.lon === 'number'
                              ? `${v.lat.toFixed(2)}°, ${v.lon.toFixed(2)}°`
                              : '—'}
                          </p>
                        </div>
                      </div>

                      {v.activity_description && (
                        <div className="mt-3 bg-slate-800 rounded-lg p-3">
                          <p className="text-slate-500 text-[10px] uppercase tracking-wide mb-1">Current Activity</p>
                          <p className="text-slate-300 text-xs leading-relaxed">{v.activity_description}</p>
                        </div>
                      )}

                      {v.ash_cloud_height && (
                        <div className="mt-3 bg-red-900/20 border border-red-800/40 rounded-lg p-3">
                          <p className="text-red-400 text-[10px] uppercase tracking-wide mb-1 font-semibold">
                            ⚠ Ash Cloud Tracking Active
                          </p>
                          <p className="text-slate-300 text-xs">
                            Estimated ash column height:{' '}
                            {typeof v.ash_cloud_height === 'number'
                              ? `${Math.round(v.ash_cloud_height).toLocaleString()} ft ASL`
                              : 'Monitoring'}
                          </p>
                          {v.ash_cloud_direction && (
                            <p className="text-slate-400 text-xs mt-1">
                              Drift direction: {v.ash_cloud_direction}
                            </p>
                          )}
                        </div>
                      )}

                      {v.last_eruption && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                          <span className="text-slate-500">Last confirmed eruption:</span>
                          <span className="text-white">{v.last_eruption}</span>
                        </div>
                      )}

                      {v.type && (
                        <div className="mt-2 text-xs text-slate-500">
                          Volcano type: <span className="text-slate-300 capitalize">{v.type}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Summary */}
      <div className="px-5 py-3 border-t border-slate-700 bg-slate-800/30 flex items-center justify-between">
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-500" /> Normal
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-yellow-500" /> Advisory
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-orange-500" /> Watch
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" /> Warning
          </span>
        </div>
        <p className="text-slate-600 text-[10px]">
          Source: USGS Volcano Hazards Program · Auto-refresh every 5 min
        </p>
      </div>
    </div>
  );
};
export default SeismicLayoutBottomVolcanic_04;