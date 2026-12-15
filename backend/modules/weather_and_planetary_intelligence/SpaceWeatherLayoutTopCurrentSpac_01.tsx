import React, { useCallback, useEffect, useState } from 'react';



const SpaceWeatherLayoutTopCurrentSpac_01:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const fetchSpace = React.useCallback(async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current', { signal: controller.signal });
      clearTimeout(timer);
      const data = res.ok ? await res.json() : {};
      setSpaceData(data && typeof data === 'object' ? data : {});
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      if (!res.ok) setError('Live telemetry temporarily unavailable — showing last known state.');
      else setError(null);
    } catch (e: any) {
      setSpaceData((prev: any) => prev || {});
      setError('Telemetry link interrupted. Retrying automatically.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpace();
    const interval = setInterval(fetchSpace, 120000);
    return () => clearInterval(interval);
  }, [fetchSpace]);

  const num = (v: any): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
  const fmt = (v: any, digits: number = 1): string => {
    const n = num(v);
    return n === null ? '--' : n.toFixed(digits);
  };

  const kp = num(spaceData?.kp_index ?? spaceData?.kp);
  const windSpeed = num(spaceData?.solar_wind_speed);
  const windDensity = num(spaceData?.solar_wind_density ?? spaceData?.plasma_density);
  const bt = num(spaceData?.imf_bt ?? spaceData?.bt);
  const bz = num(spaceData?.imf_bz ?? spaceData?.bz);
  const auroraLat = num(spaceData?.aurora_oval_lat);
  const flares = spaceData?.solar_flares_24h && typeof spaceData.solar_flares_24h === 'object' ? spaceData.solar_flares_24h : null;
  const radioFlux = num(spaceData?.radio_flux_sfu);

  const kpLevel = kp === null ? 0 : Math.max(0, Math.min(9, Math.round(kp)));
  const severity = kp === null
    ? { label: 'Awaiting Telemetry', color: '#64748b', bg: 'rgba(100,116,139,0.15)', desc: 'Current condition unknown — magnetometer feed pending.' }
    : kp >= 7 ? { label: 'Severe Storm', color: '#ef4444', bg: 'rgba(239,68,68,0.15)', desc: 'Extreme geomagnetic disturbance. Widespread aurora and grid stress possible.' }
    : kp >= 5 ? { label: 'Storm Active', color: '#f97316', bg: 'rgba(249,115,22,0.15)', desc: 'Geomagnetic storm in progress. Aurora visible at mid-latitudes.' }
    : kp >= 4 ? { label: 'Unsettled', color: '#eab308', bg: 'rgba(234,179,8,0.15)', desc: 'Active conditions. High-latitude aurora enhanced.' }
    : kp >= 3 ? { label: 'Active', color: '#22d3ee', bg: 'rgba(34,211,238,0.12)', desc: 'Minor activity. Aurora confined to polar regions.' }
    : { label: 'Quiet', color: '#22c55e', bg: 'rgba(34,197,94,0.12)', desc: 'Calm geomagnetic field. Nominal solar-terrestrial environment.' };

  const bzSouth = bz !== null && bz < 0;
  const bzLabel = bz === null ? 'No IMF data' : bzSouth ? 'Southward — coupling favorable' : 'Northward — coupling suppressed';
  const auroraLevel = kp === null ? 'Unknown' : kp >= 7 ? 'Extreme' : kp >= 5 ? 'Strong' : kp >= 4 ? 'Moderate' : kp >= 3 ? 'Low-Moderate' : 'Weak';
  const speedOffline = windSpeed === null;
  const densityOffline = windDensity === null;

  const kpScale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const kpColor = (i: number) => i >= 7 ? '#ef4444' : i >= 5 ? '#f97316' : i >= 4 ? '#eab308' : i >= 3 ? '#22d3ee' : '#22c55e';

  const MetricTile: React.FC<{ title: string; value: string; unit: string; sub: string; accent: string; offline?: boolean }> = ({ title, value, unit, sub, accent, offline }) => (
    <div style={{ flex: '1 1 180px', minWidth: 170, background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(51,65,85,0.8)', borderRadius: 12, padding: '0.9rem 1rem' }}>
      <div style={{ fontSize: '0.68rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#94a3b8', marginBottom: 6 }}>{title}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontSize: '1.7rem', fontWeight: 700, color: offline ? '#f59e0b' : accent, lineHeight: 1.1 }}>{offline ? 'Sensor Offline' : value}</span>
        {!offline && <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{unit}</span>}
      </div>
      <div style={{ fontSize: '0.72rem', color: offline ? '#f59e0b' : '#94a3b8', marginTop: 6 }}>{sub}</div>
    </div>
  );

  return (
    <div className="w-full" style={{ background: 'linear-gradient(180deg, #0b1120 0%, #0f172a 100%)', border: '1px solid rgba(51,65,85,0.9)', borderRadius: 16, padding: '1.25rem', color: '#e2e8f0' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Activity size={20} style={{ color: severity.color }} />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, letterSpacing: '0.02em' }}>Current Space Weather Status</h2>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>NOAA SWPC · Real-time solar-terrestrial telemetry{lastUpdated ? ` · Updated ${lastUpdated}` : ''}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: severity.bg, border: `1px solid ${severity.color}`, borderRadius: 999, padding: '0.35rem 0.9rem' }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: severity.color, boxShadow: `0 0 8px ${severity.color}`, display: 'inline-block' }} />
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: severity.color }}>{severity.label}</span>
        </div>
      </div>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: 8, padding: '0.5rem 0.75rem', marginBottom: '0.9rem', fontSize: '0.75rem', color: '#fbbf24' }}>
          <AlertTriangle size={14} />
          <span>{error}</span>
          <button onClick={fetchSpace} style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid rgba(245,158,11,0.5)', color: '#fbbf24', borderRadius: 6, padding: '2px 10px', fontSize: '0.7rem', cursor: 'pointer' }}>Retry</button>
        </div>
      )}

      {loading && !spaceData ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '2rem 0', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
          <Loader2 size={18} className="animate-spin" /> Acquiring live magnetometer and plasma telemetry...
        </div>
      ) : (
        <>
          <div style={{ fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '1rem', lineHeight: 1.5 }}>{severity.desc}</div>

          <div style={{ background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(51,65,85,0.8)', borderRadius: 12, padding: '1rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Gauge size={16} style={{ color: '#94a3b8' }} />
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>Planetary Kp Index</span>
              </div>
              <span style={{ fontSize: '1.9rem', fontWeight: 800, color: kp === null ? '#f59e0b' : kpColor(kpLevel) }}>{kp === null ? '--' : kp.toFixed(1)}</span>
            </div>
            <div style={{ display: 'flex', gap: 3 }}>
              {kpScale.map((i) => (
                <div key={i} style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ height: 10, borderRadius: 3, background: kp !== null && i <= kpLevel ? kpColor(i) : 'rgba(51,65,85,0.6)', boxShadow: kp !== null && i === kpLevel ? `0 0 8px ${kpColor(i)}` : 'none', transition: 'background 0.3s' }} />
                  <div style={{ fontSize: '0.62rem', color: kp !== null && i === kpLevel ? kpColor(i) : '#475569', marginTop: 3 }}>{i}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: '#475569', marginTop: 4 }}>
              <span>Quiet</span><span>Storm G1</span><span>Extreme G5</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <MetricTile title="Solar Wind Speed" value={fmt(windSpeed, 0)} unit="km/s" offline={speedOffline}
              sub={speedOffline ? 'Plasma feed gap — awaiting DSCOVR' : windSpeed! > 600 ? 'High-speed stream — elevated forcing' : windSpeed! > 450 ? 'Enhanced flow' : 'Nominal ambient flow'}
              accent={windSpeed !== null && windSpeed > 600 ? '#f97316' : '#22d3ee'} />
            <MetricTile title="Proton Density" value={fmt(windDensity, 1)} unit="n/cc" offline={densityOffline}
              sub={densityOffline ? 'Plasma feed gap' : windDensity! > 15 ? 'Dense plasma — compression likely' : 'Typical interplanetary density'}
              accent={windDensity !== null && windDensity > 15 ? '#f97316' : '#22d3ee'} />
            <MetricTile title="IMF Total Field (Bt)" value={fmt(bt, 1)} unit="nT" offline={bt === null}
              sub={bt === null ? 'Magnetometer feed gap' : bt! > 15 ? 'Strong field — storm potential' : 'Moderate field strength'}
              accent={bt !== null && bt > 15 ? '#f97316' : '#a78bfa'} />
            <MetricTile title="IMF Bz Component" value={fmt(bz, 1)} unit="nT" offline={bz === null}
              sub={bzLabel}
              accent={bzSouth ? '#ef4444' : '#22c55e'} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ flex: '1 1 240px', minWidth: 220, background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(139,92,246,0.4)', borderRadius: 12, padding: '0.9rem 1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Sparkles size={15} style={{ color: '#a78bfa' }} />
                <span style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>Aurora Activity</span>
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: kp === null ? '#f59e0b' : '#a78bfa' }}>{auroraLevel}</div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>
                {auroraLat === null ? 'Oval boundary unavailable' : `Visible to ~${auroraLat.toFixed(1)}° geographic latitude`}
              </div>
            </div>
            <div style={{ flex: '1 1 240px', minWidth: 220, background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(51,65,85,0.8)', borderRadius: 12, padding: '0.9rem 1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Sun size={15} style={{ color: '#fbbf24' }} />
                <span style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>Solar Flares (24h)</span>
              </div>
              {flares ? (
                <div style={{ display: 'flex', gap: 14 }}>
                  <span style={{ fontSize: '1rem', fontWeight: 700, color: '#ef4444' }}>X: {num(flares.X) ?? 0}</span>
                  <span style={{ fontSize: '1rem', fontWeight: 700, color: '#f97316' }}>M: {num(flares.M) ?? 0}</span>
                  <span style={{ fontSize: '1rem', fontWeight: 700, color: '#eab308' }}>C: {num(flares.C) ?? 0}</span>
                </div>
              ) : (
                <div style={{ fontSize: '0.85rem', color: '#f59e0b' }}>N/A — X-ray feed unavailable</div>
              )}
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 6 }}>
                {radioFlux === null ? 'F10.7 flux: N/A' : `F10.7 radio flux: ${radioFlux.toFixed(0)} sfu`}
              </div>
            </div>
            <div style={{ flex: '1 1 240px', minWidth: 220, background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(51,65,85,0.8)', borderRadius: 12, padding: '0.9rem 1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Globe2 size={15} style={{ color: '#22d3ee' }} />
                <span style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>Earth Impact Assessment</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                {kp === null
                  ? 'Impact assessment pending telemetry recovery.'
                  : bzSouth && kp >= 5
                  ? 'Southward Bz is actively coupling solar wind energy into the magnetosphere. Expect auroral expansion, HF radio degradation at high latitudes, and possible induced currents in power grids.'
                  : bzSouth
                  ? 'Southward IMF orientation primes the magnetosphere for energy loading. Conditions may escalate if solar wind speed remains elevated.'
                  : 'Northward IMF limits energy transfer. Satellite drag nominal, HF propagation stable, and power grid risk low at present.'}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
export default SpaceWeatherLayoutTopCurrentSpac_01;