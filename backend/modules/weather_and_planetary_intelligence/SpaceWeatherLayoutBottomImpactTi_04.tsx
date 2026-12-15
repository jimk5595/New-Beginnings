import React, { useCallback, useEffect, useState } from 'react';



const SpaceWeatherLayoutBottomImpactTi_04:  React.FC = () => {
  const [impactData, setImpactData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const fetchImpact = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/impact');
      if (!res.ok) throw new Error('Upstream unavailable');
      const data = await res.json();
      setImpactData(data);
    } catch (e: any) {
      setError('Live impact telemetry temporarily unavailable from NOAA SWPC.');
      setImpactData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchImpact();
    const interval = setInterval(fetchImpact, 300000);
    const timeout = setTimeout(() => {
      setLoading((prev) => {
        if (prev) setError('Impact forecast timed out — retry to reload.');
        return false;
      });
    }, 10000);
    return () => { clearInterval(interval); clearTimeout(timeout); };
  }, [fetchImpact]);

  const hourly: any[] = Array.isArray(impactData?.hourly_kp) ? impactData.hourly_kp : [];
  const cmeEvents: any[] = Array.isArray(impactData?.cme_arrivals) ? impactData.cme_arrivals : [];
  const blackoutProb = typeof impactData?.radio_blackout_pct === 'number' ? impactData.radio_blackout_pct : null;
  const dragEnhancement = typeof impactData?.satellite_drag_pct === 'number' ? impactData.satellite_drag_pct : null;
  const peakKp = hourly.length > 0 ? Math.max(...hourly.map((h: any) => Number(h.kp) || 0)) : null;

  const kpColor = (kp: number): string => kp >= 7 ? '#ef4444' : kp >= 5 ? '#f97316' : kp >= 4 ? '#eab308' : '#22c55e';
  const kpLabel = (kp: number): string => kp >= 7 ? 'Severe Storm' : kp >= 5 ? 'Geomagnetic Storm' : kp >= 4 ? 'Active' : 'Quiet';

  const chartData = hourly.map((h: any, i: number) => ({
    hour_label: h.time ?? `+${i}h`,
    kp: Number(h.kp) || 0,
    blackout: Number(h.radio_blackout_pct) || 0,
    drag: Number(h.drag_pct) || 0,
  }));

  return (
    <div className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4" style={{ overflow: 'visible' }}>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Activity size={18} className="text-purple-400" />
          <h3 className="text-sm font-bold text-slate-100 tracking-wide uppercase">72-Hour Earth Impact Timeline</h3>
        </div>
        <button
          onClick={fetchImpact}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-600 transition-colors"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-8 justify-center text-slate-400 text-sm">
          <Loader2 size={16} className="animate-spin" /> Computing impact forecast...
        </div>
      )}

      {!loading && error && (
        <div className="py-6 text-center">
          <p className="text-amber-400 text-sm mb-3">{error}</p>
          <button onClick={fetchImpact} className="px-4 py-2 text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white rounded-lg">Retry</button>
        </div>
      )}

      {!loading && !error && impactData && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
              <div className="flex items-center gap-1.5 text-[10px] uppercase text-slate-400 mb-1"><Gauge size={12} /> Peak Kp (72h)</div>
              <div className="text-xl font-bold" style={{ color: peakKp !== null ? kpColor(peakKp) : '#64748b' }}>
                {peakKp !== null ? peakKp.toFixed(1) : 'Sensor offline'}
              </div>
              <div className="text-[10px] text-slate-500">{peakKp !== null ? kpLabel(peakKp) : 'Awaiting telemetry'}</div>
            </div>
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
              <div className="flex items-center gap-1.5 text-[10px] uppercase text-slate-400 mb-1"><Zap size={12} /> CME Arrivals</div>
              <div className="text-xl font-bold text-cyan-300">{cmeEvents.length}</div>
              <div className="text-[10px] text-slate-500">{cmeEvents.length > 0 ? 'Earth-directed detected' : 'None detected in window'}</div>
            </div>
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
              <div className="flex items-center gap-1.5 text-[10px] uppercase text-slate-400 mb-1"><Radio size={12} /> Radio Blackout</div>
              <div className="text-xl font-bold" style={{ color: blackoutProb !== null && blackoutProb >= 30 ? '#f97316' : '#22c55e' }}>
                {blackoutProb !== null ? `${Math.round(blackoutProb)}%` : 'Sensor offline'}
              </div>
              <div className="text-[10px] text-slate-500">HF degradation probability</div>
            </div>
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700">
              <div className="flex items-center gap-1.5 text-[10px] uppercase text-slate-400 mb-1"><Satellite size={12} /> Satellite Drag</div>
              <div className="text-xl font-bold" style={{ color: dragEnhancement !== null && dragEnhancement >= 50 ? '#ef4444' : '#a78bfa' }}>
                {dragEnhancement !== null ? `+${Math.round(dragEnhancement)}%` : 'Sensor offline'}
              </div>
              <div className="text-[10px] text-slate-500">Thermospheric density enhancement</div>
            </div>
          </div>

          {chartData.length > 0 ? (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="hour_label" tick={{ fill: '#94a3b8', fontSize: 9 }} interval={5} />
                  <YAxis yAxisId="kp" domain={[0, 9]} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 9 }} />
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #475569', borderRadius: 8, fontSize: 11 }} labelStyle={{ color: '#e2e8f0' }} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Area yAxisId="kp" type="monotone" dataKey="kp" name="Predicted Kp" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.25} strokeWidth={2} />
                  <Line yAxisId="pct" type="monotone" dataKey="blackout" name="Blackout %" stroke="#f97316" dot={false} strokeWidth={1.5} strokeDasharray="4 2" />
                  <Line yAxisId="pct" type="monotone" dataKey="drag" name="Drag Enh. %" stroke="#22d3ee" dot={false} strokeWidth={1.5} strokeDasharray="2 2" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ width: '100%', height: 220 }} className="flex items-center justify-center text-slate-500 text-xs border border-dashed border-slate-700 rounded-lg">
              Hourly Kp forecast unavailable — NOAA SWPC feed returned no rows.
            </div>
          )}

          {hourly.length > 0 && (
            <div className="mt-3 flex gap-1 overflow-x-auto pb-1">
              {hourly.slice(0, 24).map((h: any, i: number) => {
                const kp = Number(h.kp) || 0;
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedHour(selectedHour === i ? null : i)}
                    className="flex-shrink-0 flex flex-col items-center px-1.5 py-1 rounded border transition-colors"
                    style={{ borderColor: selectedHour === i ? kpColor(kp) : '#334155', background: selectedHour === i ? '#1e293b' : 'transparent', minWidth: 44 }}
                  >
                    <span className="text-[9px] text-slate-500">{h.time ?? `+${i}h`}</span>
                    <span className="text-xs font-bold" style={{ color: kpColor(kp) }}>{kp.toFixed(1)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedHour !== null && hourly[selectedHour] && (
            <div className="mt-2 bg-slate-800 border border-slate-600 rounded-lg p-3 text-xs text-slate-300">
              <div className="font-bold text-slate-100 mb-1">{hourly[selectedHour].time ?? `Hour +${selectedHour}`} — Detailed Impact</div>
              <div className="grid grid-cols-3 gap-2">
                <div>Kp: <span style={{ color: kpColor(Number(hourly[selectedHour].kp) || 0) }}>{(Number(hourly[selectedHour].kp) || 0).toFixed(1)} ({kpLabel(Number(hourly[selectedHour].kp) || 0)})</span></div>
                <div>Blackout: {Math.round(Number(hourly[selectedHour].radio_blackout_pct) || 0)}%</div>
                <div>Drag: +{Math.round(Number(hourly[selectedHour].drag_pct) || 0)}%</div>
              </div>
            </div>
          )}

          <div className="mt-3">
            <div className="text-[10px] uppercase text-slate-400 font-bold mb-1.5 flex items-center gap-1"><CloudLightning size={12} /> CME Arrival Forecast</div>
            {cmeEvents.length > 0 ? (
              <div className="space-y-1.5">
                {cmeEvents.map((c: any, i: number) => (
                  <div key={i} className="flex items-center justify-between bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <CircleDot size={12} className="text-cyan-400" />
                      <span className="text-slate-200 font-semibold">{c.arrival_time ?? 'Arrival time computing'}</span>
                    </div>
                    <div className="flex gap-3 text-slate-400">
                      <span>Speed: {typeof c.speed_km_s === 'number' ? `${Math.round(c.speed_km_s)} km/s` : 'N/A'}</span>
                      <span>Impact Kp: {typeof c.predicted_kp === 'number' ? c.predicted_kp.toFixed(1) : 'N/A'}</span>
                      <span className="px-1.5 rounded text-[10px] font-bold" style={{ background: c.glancing ? '#78350f' : '#7f1d1d', color: c.glancing ? '#fbbf24' : '#fca5a5' }}>
                        {c.glancing ? 'GLANCING' : 'DIRECT'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-emerald-400 bg-emerald-950/30 border border-emerald-900 rounded-lg px-3 py-2">
                No Earth-directed CMEs detected in the 72-hour window — quiet geomagnetic outlook.
              </div>
            )}
          </div>

          <div className="mt-2 text-[10px] text-slate-500 text-right">
            Last updated: {impactData.timestamp ? new Date(impactData.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'just now'} · Auto-refresh 5 min
          </div>
        </>
      )}
    </div>
  );
};
export default SpaceWeatherLayoutBottomImpactTi_04;