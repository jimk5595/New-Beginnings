import React, { useCallback, useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';



const HazardcenterSectionsActiveTropic_03:  React.FC = () => {
  const [storms, setStorms] = React.useState<any[]>([]);
  const [fires, setFires] = React.useState<any[]>([]);
  const [floods, setFloods] = React.useState<any[]>([]);
  const [drought, setDrought] = React.useState<any[]>([]);
  const [lightning, setLightning] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedHazard, setSelectedHazard] = React.useState<any>(null);
  const [activeTab, setActiveTab] = React.useState<'storms' | 'fires' | 'floods' | 'drought' | 'lightning'>('storms');

  const fetchHazards = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      const data = res.ok ? await res.json() : {};
      if (res.status === 503) {
        setError(`Live data temporarily unavailable from ${data.source ?? 'upstream feed'}`);
        setHazardData({});
      } else {
        setStorms(Array.isArray(data.storms) ? data.storms : []);
        setFires(Array.isArray(data.fires) ? data.fires : []);
        setFloods(Array.isArray(data.floods) ? data.floods : []);
        setDrought(Array.isArray(data.drought) ? data.drought : []);
        setLightning(Array.isArray(data.lightning) ? data.lightning : []);
      }
    } catch {
      setError('Hazard telemetry unreachable — retry below.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { fetchHazards(); const id = setInterval(fetchHazards, 300000); return () => clearInterval(id); }, [fetchHazards]);

  React.useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => { setLoading(false); setError('Hazard feeds timed out after 10s.'); }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const allClear = !error && storms.length === 0 && fires.length === 0 && floods.length === 0;

  const tabs: { key: typeof activeTab; label: string; count: number; icon: React.ReactNode }[] = [
    { key: 'storms', label: 'Tropical Storms', count: storms.length, icon: <Waves size={16} /> },
    { key: 'fires', label: 'Wildfire Report', count: fires.length, icon: <Flame size={16} /> },
    { key: 'floods', label: 'Flood Warnings', count: floods.length, icon: <Waves size={16} /> },
    { key: 'drought', label: 'Drought Monitor', count: drought.length, icon: <Sun size={16} /> },
    { key: 'lightning', label: 'Lightning Activity', count: lightning.length, icon: <Zap size={16} /> },
  ];

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100 p-4 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <AlertTriangle size={28} className="text-amber-400" />
          <h2 className="text-xl font-bold tracking-tight">Hazard Center</h2>
        </div>
        <button type="button" onClick={fetchHazards} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm transition-colors">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Status Banner */}
      {error && (
        <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-950 border border-amber-700 text-amber-300 text-sm">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button type="button" onClick={fetchHazards} className="ml-auto px-3 py-1 rounded bg-amber-800 hover:bg-amber-700 text-amber-100 text-xs font-semibold">Retry</button>
        </div>
      )}
      {!error && allClear && !loading && (
        <div className="p-3 rounded-lg bg-emerald-950 border border-emerald-700 text-emerald-300 text-sm flex items-center gap-2">
          <Activity size={16} /> No active hazard events detected across monitored feeds.
        </div>
      )}
      {loading && (
        <div className="p-3 rounded-lg bg-slate-800 text-slate-400 text-sm flex items-center gap-2">
          <RefreshCw size={14} className="animate-spin" /> Loading hazard intelligence feeds...
        </div>
      )}

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
        {tabs?.map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-sm font-medium transition-colors ${
              activeTab === t.key ? 'bg-slate-800 text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.icon} {t.label}
            {t.count > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-xs">{t.count}</span>}
          </button>
        ))}
      </div>

      {/* Active Tropical Storms */}
      {activeTab === 'storms' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          {(Array.isArray(storms) ? storms : []).length === 0 && !loading && (
            <div className="w-full text-center py-8 text-slate-500">No active tropical storms worldwide.</div>
          )}
          {(Array.isArray(storms) ? storms : []).map((s: any, i: number) => (
            <div key={i} style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-lg text-cyan-300">{typeof s.name === 'string' ? s.name : 'Unnamed System'}</h3>
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                  s.category === 'Hurricane' || s.category === 'Typhoon' ? 'bg-red-600 text-white' :
                  s.category === 'Tropical Storm' ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white'
                }`}>{typeof s.category === 'string' ? s.category : 'Tropical Depression'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm text-slate-300">
                <div><span className="text-slate-500">Location:</span> {typeof s.location === 'string' ? s.location : '--'}</div>
                <div><span className="text-slate-500">Category:</span> {typeof s.category === 'string' ? s.category : '--'}</div>
                <div><span className="text-slate-500">Max Wind:</span> {typeof s.max_wind_mph === 'number' ? `${s.max_wind_mph.toFixed(0)} mph` : '--'}</div>
                <div><span className="text-slate-500">Pressure:</span> {typeof s.pressure_mb === 'number' ? `${s.pressure_mb.toFixed(0)} mb` : '--'}</div>
                <div><span className="text-slate-500">Movement:</span> {typeof s.movement === 'string' ? s.movement : '--'}</div>
                <div><span className="text-slate-500">Timing:</span> {typeof s.timing === 'string' ? s.timing : '--'}</div>
              </div>
              {typeof s.track === 'string' && (
                <div className="text-xs text-slate-400 mt-1"><span className="text-slate-500">Track:</span> {s.track}</div>
              )}
              {s.alert && (
                <button type="button" onClick={() => setSelectedHazard(s)} className="mt-2 px-2 py-1 rounded bg-red-900 text-red-300 text-xs font-semibold hover:bg-red-800">
                  ⚠ Anomaly Detected
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Wildfire Report */}
      {activeTab === 'fires' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          {(Array.isArray(fires) ? fires : []).length === 0 && !loading && (
            <div className="w-full text-center py-8 text-slate-500">No active wildfire detections in current satellite pass.</div>
          )}
          {(Array.isArray(fires) ? fires : []).map((f: any, i: number) => (
            <div key={i} style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-orange-900 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-orange-300 flex items-center gap-2"><Flame size={18} /> {typeof f.name === 'string' ? f.name : `Hotspot ${typeof f.lat === 'number' ? f.lat.toFixed(2) : '--'}, ${typeof f.lon === 'number' ? f.lon.toFixed(2) : '--'}`}</h3>
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                  typeof f.confidence === 'number' && f.confidence > 80 ? 'bg-red-600 text-white' : 'bg-orange-600 text-white'
                }`}>{typeof f.confidence === 'number' ? `${f.confidence}%` : '--'} Confidence</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm text-slate-300">
                <div><span className="text-slate-500">Size:</span> {typeof f.size_hectares === 'number' ? `${f.size_hectares.toFixed(1)} ha` : '--'}</div>
                <div><span className="text-slate-500">Containment:</span> {typeof f.containment === 'number' ? `${f.containment.toFixed(0)}%` : typeof f.containment === 'string' ? f.containment : '--'}</div>
                <div><span className="text-slate-500">Detected:</span> {typeof f.detected === 'string' ? f.detected : '--'}</div>
                <div><span className="text-slate-500">Satellite:</span> {typeof f.satellite === 'string' ? f.satellite : '--'}</div>
              </div>
              {typeof f.threat_level === 'string' && f.threat_level !== 'low' && (
                <button type="button" onClick={() => setSelectedHazard(f)} className="mt-2 px-2 py-1 rounded bg-red-900 text-red-300 text-xs font-semibold hover:bg-red-800">
                  Threat to Communities: {f.threat_level}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Flood Warnings */}
      {activeTab === 'floods' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          {(Array.isArray(floods) ? floods : []).length === 0 && !loading && (
            <div className="w-full text-center py-8 text-slate-500">No active flood warnings from GDACS or regional authorities.</div>
          )}
          {(Array.isArray(floods) ? floods : []).map((f: any, i: number) => (
            <div key={i} style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-blue-900 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-blue-300 flex items-center gap-2"><MapPin size={16} /> {typeof f.name === 'string' ? f.name : 'Flood Event'}</h3>
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                  f.severity === 'Red' ? 'bg-red-600 text-white' : f.severity === 'Orange' ? 'bg-orange-600 text-white' : 'bg-yellow-600 text-white'
                }`}>{typeof f.severity === 'string' ? f.severity : 'Unknown'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm text-slate-300">
                <div><span className="text-slate-500">Region:</span> {typeof f.region === 'string' ? f.region : '--'}</div>
                <div><span className="text-slate-500">Coordinates:</span> {typeof f.lat === 'number' ? f.lat.toFixed(2) : '--'}, {typeof f.lon === 'number' ? f.lon.toFixed(2) : '--'}</div>
                <div><span className="text-slate-500">Severity:</span> {typeof f.severity === 'string' ? f.severity : '--'}</div>
                <div><span className="text-slate-500">Date:</span> {typeof f.date === 'string' ? f.date : '--'}</div>
              </div>
              {typeof f.affected_population === 'number' && f.affected_population > 0 && (
                <button type="button" onClick={() => setSelectedHazard(f)} className="mt-2 px-2 py-1 rounded bg-blue-900 text-blue-300 text-xs font-semibold hover:bg-blue-800">
                  Affected Population: {f.affected_population.toLocaleString()}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Drought Monitor */}
      {activeTab === 'drought' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          {(Array.isArray(drought) ? drought : []).length === 0 && !loading && (
            <div className="w-full text-center py-8 text-slate-500">No active drought conditions reported by monitoring services.</div>
          )}
          {(Array.isArray(drought) ? drought : []).map((d: any, i: number) => (
            <div key={i} style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-amber-900 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-amber-300">{typeof d.region === 'string' ? d.region : 'Drought Region'}</h3>
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                  d.severity === 'D4' || d.severity === 'Exceptional' ? 'bg-red-700 text-white' :
                  d.severity === 'D3' || d.severity === 'Extreme' ? 'bg-red-600 text-white' :
                  d.severity === 'D2' || d.severity === 'Severe' ? 'bg-orange-600 text-white' : 'bg-amber-600 text-white'
                }`}>{typeof d.severity === 'string' ? d.severity : '--'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm text-slate-300">
                <div><span className="text-slate-500">Coverage:</span> {typeof d.coverage_pct === 'number' ? `${d.coverage_pct.toFixed(0)}%` : '--'}</div>
                <div><span className="text-slate-500">Duration:</span> {typeof d.duration_days === 'number' ? `${d.duration_days} days` : '--'}</div>
                <div><span className="text-slate-500">Soil Moisture:</span> {typeof d.soil_moisture_pct === 'number' ? `${d.soil_moisture_pct.toFixed(0)}%` : '--'}</div>
                <div><span className="text-slate-500">Trend:</span> {typeof d.trend === 'string' ? d.trend : '--'}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightning Activity */}
      {activeTab === 'lightning' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          {(Array.isArray(lightning) ? lightning : []).length === 0 && !loading && (
            <div className="w-full text-center py-8 text-slate-500">No significant lightning activity detected in the past hour.</div>
          )}
          {(Array.isArray(lightning) ? lightning : []).map((l: any, i: number) => (
            <div key={i} style={{ flex: '1 1 320px', minWidth: 300 }} className="bg-slate-900 border border-yellow-900 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-yellow-300 flex items-center gap-2"><Zap size={16} /> Lightning Cluster</h3>
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-yellow-700 text-white">
                  {typeof l.strikes_per_min === 'number' ? `${l.strikes_per_min.toFixed(1)} strikes/min` : '--'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm text-slate-300">
                <div><span className="text-slate-500">Location:</span> {typeof l.location === 'string' ? l.location : `${typeof l.lat === 'number' ? l.lat.toFixed(2) : '--'}, ${typeof l.lon === 'number' ? l.lon.toFixed(2) : '--'}`}</div>
                <div><span className="text-slate-500">Density:</span> {typeof l.density === 'string' ? l.density : '--'}</div>
                <div><span className="text-slate-500">Peak Intensity:</span> {typeof l.peak_kA === 'number' ? `${l.peak_kA.toFixed(0)} kA` : '--'}</div>
                <div><span className="text-slate-500">Time:</span> {typeof l.timestamp === 'string' ? l.timestamp : '--'}</div>
              </div>
              {typeof l.severity === 'string' && l.severity !== 'low' && (
                <button type="button" onClick={() => setSelectedHazard(l)} className="mt-2 px-2 py-1 rounded bg-yellow-900 text-yellow-300 text-xs font-semibold hover:bg-yellow-800">
                  Severity: {l.severity}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Detail Panel Modal */}
      {selectedHazard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60" onClick={() => setSelectedHazard(null)}>
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-cyan-300">Hazard Detail</h3>
              <button type="button" onClick={() => setSelectedHazard(null)} className="text-slate-400 hover:text-white"><X size={20} /></button>
            </div>
            <div className="space-y-2 text-sm text-slate-300">
              {Object.entries(selectedHazard).map(([key, val]) => (
                <div key={key} className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500 capitalize">{key.replace(/_/g, ' ')}:</span>
                  <span className="text-right max-w-[60%] truncate">{typeof val === 'number' ? val.toFixed(2) : String(val)}</span>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setSelectedHazard(null)} className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">Close</button>
          </div>
        </div>
      )}
    </div>
  );
};
export default HazardcenterSectionsActiveTropic_03;