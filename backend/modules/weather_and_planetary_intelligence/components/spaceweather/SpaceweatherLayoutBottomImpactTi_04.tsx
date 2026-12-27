import React, { useCallback, useEffect, useState } from 'react';



const SpaceweatherLayoutBottomImpactTi_04:  React.FC = () => {
  const [impactData, setImpactData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const fetchImpactData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/impact_timeline');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setImpactData(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load impact timeline');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchImpactData();
    const timeout = setTimeout(() => {
      if (loading) {
        setError('Request timed out — data unavailable');
        setLoading(false);
      }
    }, 10000);
    const interval = setInterval(fetchImpactData, 300000);
    return () => { clearTimeout(timeout); clearInterval(interval); };
  }, [fetchImpactData]);

  if (loading && !impactData) {
    return (
      <div className="w-full bg-slate-900 rounded-xl p-6 border border-slate-700">
        <div className="flex items-center gap-3 mb-4">
          <SignalHigh size={20} className="text-cyan-400" />
          <h3 className="text-lg font-semibold text-white">72-Hour Impact Timeline</h3>
        </div>
        <div className="flex items-center justify-center h-48">
          <Loader2 size={24} className="animate-spin text-cyan-400" />
          <span className="ml-2 text-slate-400 text-sm">Loading space weather projections...</span>
        </div>
      </div>
    );
  }

  if (error && !impactData) {
    return (
      <div className="w-full bg-slate-900 rounded-xl p-6 border border-slate-700">
        <div className="flex items-center gap-3 mb-4">
          <SignalHigh size={20} className="text-red-400" />
          <h3 className="text-lg font-semibold text-white">72-Hour Impact Timeline</h3>
        </div>
        <div className="flex flex-col items-center justify-center h-48 gap-3">
          <p className="text-red-400 text-sm">{error}</p>
          <button onClick={fetchImpactData} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-sm font-medium transition-colors">Retry</button>
        </div>
      </div>
    );
  }

  const hourlyKp: Array<{hour: string; kp: number; timestamp: string}> = Array.isArray(impactData?.hourly_kp) ? impactData.hourly_kp : [];
  const cmeArrivals: Array<{arrival_time: string; speed_km_s: number; confidence: string; description: string}> = Array.isArray(impactData?.cme_arrivals) ? impactData.cme_arrivals : [];
  const radioBlackoutProb: number = typeof impactData?.radio_blackout_probability === 'number' ? impactData.radio_blackout_probability : 0;
  const satelliteDragFactor: number = typeof impactData?.satellite_drag_factor === 'number' ? impactData.satellite_drag_factor : 1.0;
  const geomagStormRisk: string = impactData?.geomag_storm_risk || 'None';
  const radiationStormRisk: string = impactData?.radiation_storm_risk || 'None';
  const gpsDisruptionRisk: string = impactData?.gps_disruption_risk || 'Low';
  const hfCommRisk: string = impactData?.hf_comm_risk || 'Normal';

  const getKpColor = (kp: number): string => {
    if (kp >= 8) return '#ef4444';
    if (kp >= 6) return '#f97316';
    if (kp >= 4) return '#eab308';
    if (kp >= 3) return '#22c55e';
    return '#3b82f6';
  };

  const getRiskBadgeColor = (risk: string): string => {
    const r = risk.toLowerCase();
    if (r === 'severe' || r === 'extreme') return 'bg-red-600 text-white';
    if (r === 'high') return 'bg-orange-500 text-white';
    if (r === 'moderate') return 'bg-yellow-500 text-black';
    if (r === 'low') return 'bg-green-600 text-white';
    return 'bg-slate-600 text-slate-200';
  };

  const maxKp = Math.max(...hourlyKp?.map(h => h.kp), 9);

  return (
    <div className="w-full bg-slate-900 rounded-xl p-6 border border-slate-700 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SignalHigh size={20} className="text-cyan-400" />
          <h3 className="text-lg font-semibold text-white">72-Hour Impact Timeline</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Updated: {impactData?.timestamp || 'N/A'}</span>
          <button onClick={fetchImpactData} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors" title="Refresh">
            <Timer size={14} className="text-slate-400" />
          </button>
        </div>
      </div>

      {/* Risk Assessment Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <p className="text-xs text-slate-400 mb-1">Geomagnetic Storm</p>
          <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${getRiskBadgeColor(geomagStormRisk)}`}>{geomagStormRisk}</span>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <p className="text-xs text-slate-400 mb-1">Radiation Storm</p>
          <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${getRiskBadgeColor(radiationStormRisk)}`}>{radiationStormRisk}</span>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <p className="text-xs text-slate-400 mb-1">Radio Blackout</p>
          <p className="text-lg font-bold text-white">{typeof radioBlackoutProb === 'number' ? `${Math.round(radioBlackoutProb)}%` : '—'}</p>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
          <p className="text-xs text-slate-400 mb-1">Satellite Drag</p>
          <p className="text-lg font-bold text-white">{typeof satelliteDragFactor === 'number' ? `${satelliteDragFactor.toFixed(2)}×` : '—'}</p>
        </div>
      </div>

      {/* Secondary Risk Indicators */}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 bg-slate-800 rounded-lg px-3 py-2 border border-slate-700">
          <Navigation2 size={14} className="text-blue-400" />
          <span className="text-xs text-slate-400">GPS Disruption:</span>
          <span className={`text-xs font-semibold ${gpsDisruptionRisk.toLowerCase() === 'high' ? 'text-red-400' : gpsDisruptionRisk.toLowerCase() === 'moderate' ? 'text-yellow-400' : 'text-green-400'}`}>{gpsDisruptionRisk}</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-800 rounded-lg px-3 py-2 border border-slate-700">
          <SignalMedium size={14} className="text-purple-400" />
          <span className="text-xs text-slate-400">HF Communications:</span>
          <span className={`text-xs font-semibold ${hfCommRisk.toLowerCase() === 'degraded' ? 'text-orange-400' : 'text-green-400'}`}>{hfCommRisk}</span>
        </div>
      </div>

      {/* CME Arrival Predictions */}
      {cmeArrivals.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
            <CircleDot size={14} />
            Predicted CME Arrivals
          </h4>
          <div className="space-y-2">
            {(Array.isArray(cmeArrivals) ? cmeArrivals : []).map((cme, i) => (
              <div key={i} className="bg-slate-800 rounded-lg p-3 border-l-4 border-orange-500 flex items-start gap-3">
                <div className="flex-shrink-0 mt-0.5">
                  <Disc size={16} className="text-orange-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-white">{cme.arrival_time}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${cme.confidence === 'High' ? 'bg-green-700 text-green-200' : cme.confidence === 'Medium' ? 'bg-yellow-700 text-yellow-200' : 'bg-slate-600 text-slate-300'}`}>{cme.confidence}</span>
                  </div>
                  <p className="text-xs text-slate-400">{typeof cme.speed_km_s === 'number' ? `${Math.round(cme.speed_km_s)} km/s` : ''} — {cme.description || 'Coronal mass ejection expected to arrive'}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hourly Kp Index Projection Chart */}
      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
          <BarChart4 size={14} />
          Predicted Kp Index — Next 72 Hours
        </h4>
        {hourlyKp.length > 0 ? (
          <>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={hourlyKp} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 10 }} interval={5} angle={-45} textAnchor="end" height={50} />
                  <YAxis domain={[0, maxKp]} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px', color: '#e2e8f0' }}
                    labelStyle={{ color: '#94a3b8' }}
                    formatter={(value: any) => [typeof value === 'number' ? value.toFixed(1) : String(value), 'Kp Index']}
                  />
                  <Bar dataKey="kp" radius={[3, 3, 0, 0]}>
                    {hourlyKp?.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getKpColor(entry.kp)} />
                    ))}
                  </Bar>
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
            {/* Kp Scale Legend */}
            <div className="flex items-center gap-4 text-[10px] text-slate-400 pt-1">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#3b82f6' }} />Quiet (0–2)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#22c55e' }} />Unsettled (3)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#eab308' }} />Active (4–5)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#f97316' }} />Storm (6–7)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: '#ef4444' }} />Severe (8+)</span>
            </div>
          </>
        ) : (
          <div style={{ width: '100%', height: 220 }} className="flex items-center justify-center bg-slate-800 rounded-lg">
            <p className="text-slate-500 text-sm">No hourly Kp projection data available</p>
          </div>
        )}
      </div>

      {/* Impact Summary Timeline */}
      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
          <Hourglass size={14} />
          Key Events & Windows
        </h4>
        <div className="relative">
          <div className="absolute left-3 top-0 bottom-0 w-0.5 bg-slate-700" />
          <div className="space-y-3 pl-8">
            {(Array.isArray(impactData?.key_events) ? impactData.key_events : []).slice(0, 8).map((evt: any, i: number) => (
              <div key={i} className="relative">
                <div className={`absolute left-[-20px] top-1.5 w-3 h-3 rounded-full border-2 ${evt.severity === 'high' ? 'bg-red-500 border-red-400' : evt.severity === 'moderate' ? 'bg-orange-500 border-orange-400' : 'bg-cyan-500 border-cyan-400'}`} />
                <div className="bg-slate-800 rounded-lg p-3 border border-slate-700 cursor-pointer hover:border-slate-600 transition-colors" onClick={() => setSelectedHour(selectedHour === i ? null : i)}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-white">{evt.time_window || `Hour ${i * 6}–${(i + 1) * 6}`}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${evt.severity === 'high' ? 'bg-red-900 text-red-300' : evt.severity === 'moderate' ? 'bg-orange-900 text-orange-300' : 'bg-slate-700 text-slate-300'}`}>{evt.severity || 'nominal'}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{evt.description || 'Nominal conditions expected'}</p>
                  {selectedHour === i && evt.details && (
                    <div className="mt-2 pt-2 border-t border-slate-700">
                      <p className="text-[11px] text-slate-300">{evt.details}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {(!Array.isArray(impactData?.key_events) || impactData.key_events.length === 0) && (
              <div className="bg-slate-800 rounded-lg p-4 border border-slate-700 text-center">
                <CheckCircle2 size={16} className="text-green-400 mx-auto mb-1" />
                <p className="text-sm text-slate-400">All clear — no significant space weather events predicted in the next 72 hours.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Satellite & Infrastructure Impact */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
          <div className="flex items-center gap-2 mb-2">
            <Gauge size={14} className="text-blue-400" />
            <span className="text-xs font-semibold text-slate-300">Satellite Drag Enhancement</span>
          </div>
          <p className="text-2xl font-bold text-white">{typeof satelliteDragFactor === 'number' ? `${satelliteDragFactor.toFixed(2)}×` : '—'}</p>
          <p className="text-[10px] text-slate-500 mt-1">Thermospheric density multiplier vs. nominal</p>
          <div className="mt-2 h-1.5 bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (satelliteDragFactor / 3) * 100)}%`, backgroundColor: satelliteDragFactor > 2 ? '#ef4444' : satelliteDragFactor > 1.5 ? '#f97316' : '#22c55e' }} />
          </div>
        </div>
        <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
          <div className="flex items-center gap-2 mb-2">
            <Radio size={14} className="text-purple-400" />
            <span className="text-xs font-semibold text-slate-300">Radio Blackout Probability</span>
          </div>
          <p className="text-2xl font-bold text-white">{typeof radioBlackoutProb === 'number' ? `${Math.round(radioBlackoutProb)}%` : '—'}</p>
          <p className="text-[10px] text-slate-500 mt-1">HF/VHF signal degradation likelihood</p>
          <div className="mt-2 h-1.5 bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, radioBlackoutProb)}%`, backgroundColor: radioBlackoutProb > 60 ? '#ef4444' : radioBlackoutProb > 30 ? '#f97316' : '#22c55e' }} />
          </div>
        </div>
        <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
          <div className="flex items-center gap-2 mb-2">
            <ShieldOff size={14} className="text-orange-400" />
            <span className="text-xs font-semibold text-slate-300">Peak Kp Forecast</span>
          </div>
          <p className="text-2xl font-bold" style={{ color: getKpColor(Math.max(...hourlyKp?.map(h => h.kp))) }}>
            {hourlyKp.length > 0 ? Math.max(...hourlyKp?.map(h => h.kp)).toFixed(1) : '—'}
          </p>
          <p className="text-[10px] text-slate-500 mt-1">Maximum predicted Kp in 72h window</p>
          <div className="mt-2 h-1.5 bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${hourlyKp.length > 0 ? (Math.max(...hourlyKp?.map(h => h.kp)) / 9) * 100 : 0}%`, backgroundColor: getKpColor(Math.max(...hourlyKp?.map(h => h.kp))) }} />
          </div>
        </div>
      </div>

      {/* Persona Synthesis */}
      {impactData?.persona_analysis && (
        <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
          <div className="flex items-center gap-2 mb-2">
            <Beaker size={14} className="text-cyan-400" />
            <span className="text-xs font-semibold text-slate-300">Space Weather Analyst Assessment</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">{impactData.persona_analysis}</p>
        </div>
      )}
    </div>
  );
};
export default SpaceweatherLayoutBottomImpactTi_04;