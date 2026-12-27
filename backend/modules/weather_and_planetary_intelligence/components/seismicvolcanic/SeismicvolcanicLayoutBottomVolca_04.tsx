import React, { useCallback, useEffect, useState } from 'react';



const SeismicvolcanicLayoutBottomVolca_04:  React.FC = () => {
  const [volcanoData, setVolcanoData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedVolcano, setSelectedVolcano] = React.useState<any>(null);
  const [alertFilter, setAlertFilter] = React.useState<string>('all');

  const fetchVolcanoData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      setLoading(false);
      setError('Volcano telemetry timed out — retry.');
    }, 10000);
    try {
      const r = await fetch('/api/weather_and_planetary_intelligence/volcano/feed');
      if (r.ok) {
        const data = await r.json();
        setVolcanoData(data);
      } else {
        setError('Volcano feed unavailable');
      }
    } catch (e) {
      setError('Volcano telemetry connection failed');
    } finally {
      clearTimeout(t);
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchVolcanoData();
    const id = setInterval(fetchVolcanoData, 600000);
    return () => clearInterval(id);
  }, [fetchVolcanoData]);

  const volcanoes = Array.isArray(volcanoData?.volcanoes) ? volcanoData.volcanoes : [];

  const filteredVolcanoes = alertFilter === 'all'
    ? volcanoes
    : alertFilter === 'active'
      ? volcanoes?.filter((v: any) => {
          const lvl = (v.alert_level || 'normal').toLowerCase();
          return ['warning', 'watch', 'advisory'].includes(lvl);
        })
      : volcanoes?.filter((v: any) => (v.alert_level || '').toLowerCase() === alertFilter);

  const getAlertColor = (level: string): string => {
    const l = (level || '').toLowerCase();
    if (l === 'warning') return '#ef4444';
    if (l === 'watch') return '#f97316';
    if (l === 'advisory') return '#eab308';
    return '#22c55e';
  };

  const getAlertBg = (level: string): string => {
    if (l === 'warning') return 'bg-red-500/20 border-red-500/40';
    if (l === 'watch') return 'bg-orange-500/20 border-orange-500/40';
    if (l === 'advisory') return 'bg-yellow-500/20 border-yellow-500/40';
    return 'bg-green-500/20 border-green-500/40';
  };

  const getAviationCode = (level: string): string => {
    if (l === 'warning') return 'RED';
    if (l === 'watch') return 'ORANGE';
    if (l === 'advisory') return 'YELLOW';
    return 'GREEN';
  };

  const activeCount = volcanoes?.filter((v: any) => {
    return ['warning', 'watch', 'advisory'].includes(lvl);
  }).length;

  const ashCloudActive = volcanoes?.filter((v: any) => v.ash_cloud && v.ash_cloud.active);

  if (loading && !volcanoData) {
    return (
      <div className="w-full p-6 bg-slate-900/50 rounded-xl border border-slate-700/50">
        <div className="flex items-center gap-3 mb-4">
          <Mountain size={22} className="text-orange-400" />
          <h3 className="text-lg font-semibold text-slate-100">Volcanic Status</h3>
        </div>
        <div className="animate-pulse space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-16 bg-slate-800 rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !volcanoData) {
    return (
      <div className="w-full p-6 bg-slate-900/50 rounded-xl border border-slate-700/50">
        <div className="flex items-center gap-3 mb-4">
          <Mountain size={22} className="text-orange-400" />
          <h3 className="text-lg font-semibold text-slate-100">Volcanic Status</h3>
        </div>
        <div className="text-amber-400 text-sm mb-3">{error}</div>
        <button onClick={fetchVolcanoData} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm text-slate-200 transition-colors">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="w-full p-6 bg-slate-900/50 rounded-xl border border-slate-700/50">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <Mountain size={22} className="text-orange-400" />
          <h3 className="text-lg font-semibold text-slate-100">Volcanic Status</h3>
          <span className={`ml-2 px-2.5 py-0.5 rounded-full text-xs font-medium ${activeCount > 0 ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-green-500/20 text-green-400 border border-green-500/30'}`}>
            {activeCount > 0 ? `${activeCount} Active Alert${activeCount !== 1 ? 's' : ''}` : 'All Normal'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {['all', 'active', 'warning', 'watch', 'advisory', 'normal'].map(f => (
            <button
              key={f}
              onClick={() => setAlertFilter(f)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${alertFilter === f ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
          <button onClick={fetchVolcanoData} className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-400 transition-colors ml-1">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Aviation Color Code Legend */}
      <div className="flex items-center gap-4 mb-4 p-3 bg-slate-800/50 rounded-lg border border-slate-700/30">
        <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">Aviation Codes:</span>
        {[
          { code: 'RED', color: '#ef4444', label: 'Warning' },
          { code: 'ORANGE', color: '#f97316', label: 'Watch' },
          { code: 'YELLOW', color: '#eab308', label: 'Advisory' },
          { code: 'GREEN', color: '#22c55e', label: 'Normal/Background' },
        ].map(item => (
          <div key={item.code} className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="text-xs text-slate-300">{item.code}</span>
          </div>
        ))}
      </div>

      {/* Ash Cloud Tracking Alert */}
      {ashCloudActive.length > 0 && (
        <div className="mb-4 p-3 bg-red-900/20 border border-red-500/30 rounded-lg">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} className="text-red-400" />
            <span className="text-sm font-semibold text-red-300">Active Ash Cloud Detection</span>
          </div>
          {ashCloudActive?.map((v: any, i: number) => (
            <div key={i} className="text-xs text-red-200/80 ml-6">
              {v.name}: Ash cloud altitude {typeof v.ash_cloud.altitude_km === 'number' ? v.ash_cloud.altitude_km.toFixed(1) : 'N/A'} km, drifting {v.ash_cloud.direction || 'unknown'}
            </div>
          ))}
        </div>
      )}

      {/* Volcano List */}
      {filteredVolcanoes.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-sm">
          {volcanoes.length === 0 ? 'Awaiting volcano telemetry from USGS...' : 'No volcanoes match the selected filter.'}
        </div>
      ) : (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
          {(Array.isArray(filteredVolcanoes) ? filteredVolcanoes : []).map((v: any, idx: number) => {
            const alertLvl = (v.alert_level || 'normal').toLowerCase();
            const isActive = ['warning', 'watch', 'advisory'].includes(alertLvl);
            return (
              <button
                key={v.id || idx}
                onClick={() => setSelectedVolcano(selectedVolcano?.id === v.id ? null : v)}
                className={`w-full text-left p-4 rounded-lg border transition-all duration-200 ${getAlertBg(v.alert_level)} ${selectedVolcano?.id === v.id ? 'ring-2 ring-blue-500/50' : 'hover:border-slate-500/50'}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: getAlertColor(v.alert_level) }} />
                      <span className="text-sm font-semibold text-slate-100 truncate">{v.name || 'Unknown'}</span>
                      {isActive && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase" style={{ backgroundColor: getAlertColor(v.alert_level) + '30', color: getAlertColor(v.alert_level) }}>
                          {getAviationCode(v.alert_level)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-400 ml-5">
                      <span className="flex items-center gap-1">
                        <Gauge size={11} />
                        {v.country || 'N/A'}
                      </span>
                      {typeof v.elevation_m === 'number' && (
                        <span>Elev: {Math.round(v.elevation_m).toLocaleString()} m</span>
                      )}
                      {v.last_eruption && (
                        <span className="flex items-center gap-1">
                          <Clock size={11} />
                          Last eruption: {v.last_eruption}
                        </span>
                      )}
                    </div>
                    {v.current_activity && (
                      <p className="mt-2 text-xs text-slate-300 ml-5 leading-relaxed line-clamp-2">
                        {v.current_activity}
                      </p>
                    )}
                    {v.ash_cloud?.active && (
                      <div className="mt-2 ml-5 flex items-center gap-1.5 text-xs text-red-300">
                        <AlertTriangle size={11} />
                        <span>Ash cloud active — altitude {typeof v.ash_cloud.altitude_km === 'number' ? v.ash_cloud.altitude_km.toFixed(1) : 'N/A'} km</span>
                      </div>
                    )}
                  </div>
                  <ChevronDown
                    size={16}
                    className={`text-slate-500 transition-transform flex-shrink-0 mt-1 ${selectedVolcano?.id === v.id ? 'rotate-180' : ''}`}
                  />
                </div>

                {/* Expanded Detail */}
                {selectedVolcano?.id === v.id && (
                  <div className="mt-3 pt-3 border-t border-slate-600/30 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block mb-0.5">Alert Level</span>
                      <span className="font-medium" style={{ color: getAlertColor(v.alert_level) }}>
                        {(v.alert_level || 'Normal').toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block mb-0.5">Aviation Color</span>
                      <span className="font-medium text-slate-200">{getAviationCode(v.alert_level)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block mb-0.5">Coordinates</span>
                      <span className="text-slate-200">
                        {typeof v.lat === 'number' ? v.lat.toFixed(4) : 'N/A'}, {typeof v.lon === 'number' ? v.lon.toFixed(4) : 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block mb-0.5">Last Eruption</span>
                      <span className="text-slate-200">{v.last_eruption || 'Historical'}</span>
                    </div>
                    {v.tav_code && (
                      <div>
                        <span className="text-slate-500 block mb-0.5">TAV Code</span>
                        <span className="text-slate-200">{v.tav_code}</span>
                      </div>
                    )}
                    {v.color_code && (
                      <div>
                        <span className="text-slate-500 block mb-0.5">USGS Color Code</span>
                        <span className="text-slate-200">{v.color_code}</span>
                      </div>
                    )}
                    {v.url && (
                      <div className="col-span-2">
                        <a href={v.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 underline text-xs">
                          USGS Volcano Page →
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Summary Footer */}
      <div className="mt-4 pt-3 border-t border-slate-700/30 flex items-center justify-between text-xs text-slate-500">
        <span>
          Total monitored: {volcanoes.length} | Active alerts: {activeCount} | Ash clouds: {ashCloudActive.length}
        </span>
        {volcanoData?.source_status === 'unavailable' ? (
          <span className="text-amber-400 flex items-center gap-1">
            <AlertTriangle size={11} /> Awaiting telemetry
          </span>
        ) : (
          <span className="text-green-400">Live via USGS VHP</span>
        )}
      </div>
    </div>
  );
};
export default SeismicvolcanicLayoutBottomVolca_04;