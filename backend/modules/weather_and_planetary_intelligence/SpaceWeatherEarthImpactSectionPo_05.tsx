import React, { useCallback, useEffect, useState } from 'react';



const SpaceWeatherEarthImpactSectionPo_05:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  const fetchSpace = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      if (res.ok) {
        const data = await res.json();
        setSpaceData(data);
        setError(null);
        setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      } else {
        setSpaceData((prev: any) => prev ?? {});
        setError('Live telemetry temporarily unavailable from NOAA SWPC.');
      }
    } catch (e) {
      setSpaceData((prev: any) => prev ?? {});
      setError('Connection to space weather feed interrupted. Retrying automatically.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpace();
    const interval = setInterval(fetchSpace, 120000);
    const timeoutGuard = setTimeout(() => {
      setLoading(false);
      setError((prev) => prev ?? 'Telemetry request timed out — retry below.');
    }, 10000);
    return () => { clearInterval(interval); clearTimeout(timeoutGuard); };
  }, [fetchSpace]);

  const num = (v: any): number | null => (typeof v === 'number' && !isNaN(v) ? v : null);
  const fmt = (v: any, digits = 1, suffix = ''): string => {
    const n = num(v);
    return n === null ? 'Sensor offline' : `${n.toFixed(digits)}${suffix}`;
  };

  const kp = num(spaceData?.kp_index ?? spaceData?.kp);
  const windSpeed = num(spaceData?.solar_wind_speed);
  const bz = num(spaceData?.imf_bz ?? spaceData?.bz_gsm);
  const density = num(spaceData?.solar_wind_density ?? spaceData?.plasma_density);
  const radioFlux = num(spaceData?.radio_flux_sfu);
  const flaresX = num(spaceData?.solar_flares_24h?.X) ?? 0;
  const flaresM = num(spaceData?.solar_flares_24h?.M) ?? 0;
  const auroraLat = num(spaceData?.aurora_oval_lat);

  const hasTelemetry = kp !== null || windSpeed !== null || bz !== null;

  const stormScale = kp === null ? -1 : kp >= 9 ? 5 : kp >= 8 ? 4 : kp >= 7 ? 3 : kp >= 6 ? 2 : kp >= 5 ? 1 : 0;
  const gLabels = ['Quiet', 'G1 Minor', 'G2 Moderate', 'G3 Strong', 'G4 Severe', 'G5 Extreme'];
  const gColors = ['#22c55e', '#eab308', '#f97316', '#ef4444', '#dc2626', '#7f1d1d'];

  const southwardBz = bz !== null && bz < 0;
  const bzSeverity = bz === null ? 0 : bz <= -20 ? 3 : bz <= -10 ? 2 : bz < 0 ? 1 : 0;
  const windSeverity = windSpeed === null ? 0 : windSpeed >= 800 ? 3 : windSpeed >= 600 ? 2 : windSpeed >= 450 ? 1 : 0;
  const flareSeverity = flaresX > 0 ? 3 : flaresM >= 3 ? 2 : flaresM > 0 ? 1 : 0;

  const gridRisk = Math.min(10, Math.round((stormScale * 1.6) + (bzSeverity * 1.2) + (windSeverity * 0.8)));
  const gpsRisk = Math.min(10, Math.round((flareSeverity * 2.0) + (stormScale * 1.2) + (bzSeverity * 0.6)));
  const radioRisk = Math.min(10, Math.round((flareSeverity * 2.4) + (stormScale * 0.9)));
  const satRisk = Math.min(10, Math.round((windSeverity * 1.4) + (stormScale * 1.3) + (flareSeverity * 0.7)));

  const riskColor = (r: number) => r >= 8 ? '#ef4444' : r >= 5 ? '#f97316' : r >= 3 ? '#eab308' : '#22c55e';
  const riskLabel = (r: number) => r >= 8 ? 'SEVERE' : r >= 5 ? 'ELEVATED' : r >= 3 ? 'MODERATE' : 'NOMINAL';

  const gridDetail = kp === null
    ? 'Geomagnetic index unavailable — grid vulnerability cannot be assessed until Kp telemetry resumes.'
    : stormScale >= 3
      ? `A ${gLabels[stormScale]} geomagnetic storm is in progress (Kp ${kp.toFixed(1)}). Geomagnetically induced currents (GICs) may saturate high-voltage transformers at latitudes above ${(auroraLat ?? 55).toFixed(0)}°. Grid operators in northern interconnects should monitor reactive power reserves and consider deferring transformer switching operations.`
      : stormScale >= 1
        ? `Storm conditions at ${gLabels[stormScale]} (Kp ${kp.toFixed(1)}). Weak GICs possible in high-latitude transmission corridors. Voltage irregularities are the primary concern; widespread transformer damage is unlikely at this level.`
        : `Geomagnetic field is quiet (Kp ${kp.toFixed(1)}). Induced ground currents are negligible and power infrastructure faces no elevated space-weather stress.`;

  const gpsDetail = flareSeverity >= 2
    ? `Recent X/M-class flare activity (${flaresX} X-class, ${flaresM} M-class in 24h) is enhancing ionospheric total electron content. Single-frequency GPS receivers may see positioning errors of 10–30 m; dual-frequency correction and SBAS augmentation recommended for precision operations.`
    : stormScale >= 2
      ? `Ionospheric disturbance from ${gLabels[stormScale]} storm activity is degrading GNSS signal integrity, particularly at high latitudes. Expect intermittent loss-of-lock on L-band signals and degraded RTK fix reliability.`
      : hasTelemetry
        ? 'Ionospheric conditions are stable. Standard GPS/GNSS accuracy is within nominal bounds; no significant TEC gradients detected from current solar activity.'
        : 'Solar telemetry unavailable — GPS impact assessment pending data recovery.';

  const radioDetail = flareSeverity >= 3
    ? `X-class flare emission is driving a shortwave radio blackout on the sunlit hemisphere (NOAA R-scale event). HF propagation below ~20 MHz is severely degraded or absorbed in the D-region. Aviation and maritime HF users should shift to SATCOM or VHF relay where available.`
    : flareSeverity >= 1
      ? `M-class flare activity is causing minor to moderate HF degradation on sunlit paths. Expect fading and reduced maximum usable frequency; polar routes additionally affected by auroral absorption when Kp is elevated.`
      : hasTelemetry
        ? 'No significant flare-driven absorption events. HF, VHF and trans-ionospheric links operating within normal parameters.'
        : 'Flare telemetry offline — radio impact status unknown.';

  const satDetail = windSeverity >= 2 || stormSeverityHigh(stormScale)
    ? `Enhanced solar wind (${fmt(windSpeed, 0, ' km/s')}) and geomagnetic heating are expanding the thermosphere. LEO satellites experience increased atmospheric drag — orbit decay accelerates and conjunction screening windows shift. Operators should expect updated ephemeris uncertainty and consider postponing station-keeping maneuvers during peak Kp.`
    : stormScale >= 1
      ? `Moderate geomagnetic activity increases surface charging risk on GEO spacecraft and single-event upset probability in high-inclination orbits. Anomaly resolution teams should correlate any faults with the current Kp trend.`
      : hasTelemetry
        ? 'Space environment is benign for satellite operations. Drag, charging and radiation levels near background; routine operations unaffected.'
        : 'Solar wind telemetry unavailable — satellite impact assessment deferred.';

  function stormSeverityHigh(s: number): boolean { return s >= 3; }

  const cards = [
    { id: 'grid', title: 'Power Grid Vulnerability', icon: '⚡', risk: gridRisk, detail: gridDetail, metric: `Kp ${fmt(kp, 1)} · Bz ${fmt(bz, 1, ' nT')}`, advice: gridRisk >= 5 ? 'Notify grid operators · monitor GIC sensors' : 'Routine monitoring sufficient' },
    { id: 'gps', title: 'GPS / GNSS Accuracy', icon: '🛰️', risk: gpsRisk, detail: gpsDetail, metric: `Flares 24h: ${flaresX}X / ${flaresM}M`, advice: gpsRisk >= 5 ? 'Use dual-frequency corrections' : 'Standard positioning reliable' },
    { id: 'radio', title: 'Radio Communications', icon: '📡', risk: radioRisk, detail: radioDetail, metric: `Radio flux ${fmt(radioFlux, 0, ' sfu')}`, advice: radioRisk >= 5 ? 'Shift HF traffic to SATCOM' : 'HF/VHF bands nominal' },
    { id: 'sat', title: 'Satellite Operations', icon: '🚀', risk: satRisk, detail: satDetail, metric: `Wind ${fmt(windSpeed, 0, ' km/s')} · ρ ${fmt(density, 1, ' p/cc')}`, advice: satRisk >= 5 ? 'Defer maneuvers · track drag updates' : 'Routine ops unaffected' },
  ];

  const overallRisk = Math.max(gridRisk, gpsRisk, radioRisk, satRisk);

  return (
    <div className="w-full rounded-xl border border-slate-700/60 bg-slate-900/70 backdrop-blur-sm" style={{ padding: '1.25rem' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center text-xl" style={{ background: 'linear-gradient(135deg,#1e3a8a,#7c3aed)' }}>🌍</div>
          <div>
            <h3 className="text-slate-100 font-semibold text-lg leading-tight">Earth Impact Assessment</h3>
            <p className="text-slate-400 text-xs">Infrastructure vulnerability derived from live NOAA SWPC telemetry</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasTelemetry ? (
            <span className="px-3 py-1 rounded-full text-xs font-bold tracking-wide" style={{ backgroundColor: riskColor(overallRisk) + '22', color: riskColor(overallRisk), border: `1px solid ${riskColor(overallRisk)}55` }}>
              OVERALL: {riskLabel(overallRisk)}
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/40">Awaiting telemetry — condition unknown</span>
          )}
          {lastUpdated && <span className="text-slate-500 text-xs">Updated {lastUpdated}</span>}
          <button onClick={fetchSpace} className="px-2 py-1 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition-colors">↻ Refresh</button>
        </div>
      </div>

      {error && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">{error}</div>
      )}

      {loading && !spaceData ? (
        <div className="flex items-center justify-center gap-3 py-10 text-slate-400">
          <div className="w-5 h-5 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
          <span className="text-sm">Acquiring space weather telemetry…</span>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            {[
              { label: 'Geomagnetic Storm', value: kp === null ? 'Offline' : gLabels[stormScale], color: kp === null ? '#64748b' : gColors[stormScale] },
              { label: 'Kp Index', value: fmt(kp, 1), color: '#94a3b8' },
              { label: 'IMF Bz', value: fmt(bz, 1, ' nT'), color: southwardBz ? '#f97316' : '#22c55e' },
              { label: 'Aurora Boundary', value: auroraLat === null ? 'Offline' : `${auroraLat.toFixed(1)}° lat`, color: '#a78bfa' },
            ].map((m) => (
              <div key={m.label} className="flex-1 min-w-[130px] rounded-lg bg-slate-800/60 border border-slate-700/50 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">{m.label}</div>
                <div className="text-sm font-semibold" style={{ color: m.color }}>{m.value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(Array.isArray(cards) ? cards : []).map((card) => {
              const c = riskColor(card.risk);
              const expanded = expandedCard === card.id;
              return (
                <button
                  key={card.id}
                  onClick={() => setExpandedCard(expanded ? null : card.id)}
                  className="text-left rounded-lg border transition-colors w-full"
                  style={{ borderColor: c + '44', background: expanded ? c + '0d' : 'rgba(15,23,42,0.6)', padding: '0.9rem' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{card.icon}</span>
                      <span className="text-slate-200 font-medium text-sm">{card.title}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold shrink-0" style={{ backgroundColor: c + '22', color: c, border: `1px solid ${c}55` }}>
                      {hasTelemetry ? `${riskLabel(card.risk)} ${card.risk}/10` : 'UNKNOWN'}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${hasTelemetry ? card.risk * 10 : 0}%`, backgroundColor: c }} />
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 font-mono">{card.metric}</div>
                  <div className="mt-1 text-[11px]" style={{ color: c }}>{card.advice}</div>
                  {expanded && (
                    <p className="mt-3 text-xs text-slate-300 leading-relaxed border-t border-slate-700/60 pt-3">{card.detail}</p>
                  )}
                  <div className="mt-2 text-[10px] text-slate-600">{expanded ? '▲ Collapse assessment' : '▼ Tap for full impact analysis'}</div>
                </button>
              );
            })}
          </div>

          {southwardBz && bzSeverity >= 2 && (
            <div className="mt-4 px-3 py-2 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-300 text-xs leading-relaxed">
              ⚠ Sustained southward IMF Bz ({fmt(bz, 1, ' nT')}) is efficiently coupling solar wind energy into the magnetosphere — Earth impact scores will escalate if this orientation persists alongside elevated wind speed.
            </div>
          )}
        </>
      )}
    </div>
  );
};
export default SpaceWeatherEarthImpactSectionPo_05;