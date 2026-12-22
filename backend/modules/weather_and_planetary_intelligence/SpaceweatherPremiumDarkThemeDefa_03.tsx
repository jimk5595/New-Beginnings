import React, { useCallback, useEffect, useRef, useState } from 'react';
const SpaceweatherPremiumDarkThemeDefa_03:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);

  const fetchSpaceWeather = React.useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSpaceData(data);
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (e: any) {
      setError(e.message || 'Failed to fetch space weather data');
      setSpaceData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpaceWeather();
    const interval = setInterval(fetchSpaceWeather, 300000);
    return () => clearInterval(interval);
  }, [fetchSpaceWeather]);

  useEffect(() => {
    if (!mapRef.current || !spaceData?.aurora_oval_lat || mapInstanceRef.current) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapRef.current, { zoomControl: true, minZoom: 2, maxZoom: 6 }).setView([65, 0], 3);
    setTimeout(() => map.invalidateSize(), 150);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB',
      maxBounds: [[-85, -180], [85, 180]]
    }).addTo(map);
    const ovalLat = spaceData.aurora_oval_lat;
    const points: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 5) {
      let lat = ovalLat;
      if (lon >= -120 && lon <= -60) lat -= 3;
      points.push([lat, lon]);
    }
    for (let lon = 180; lon >= -180; lon -= 5) {
      let lat = ovalLat + 15;
      if (lon >= -120 && lon <= -60) lat -= 3;
      points.push([lat, lon]);
    }
    const color = ovalLat < 55 ? '#ef4444' : ovalLat < 60 ? '#f97316' : '#8b5cf6';
    L.polygon(points, { color, fillColor: color, fillOpacity: 0.15, weight: 2 }).addTo(map);
    mapInstanceRef.current = map;
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, [spaceData?.aurora_oval_lat]);

  const kpIndex = typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : null;
  const solarWindSpeed = typeof spaceData?.solar_wind_speed === 'number' ? spaceData.solar_wind_speed : null;
  const plasmaDensity = typeof spaceData?.plasma_density === 'number' ? spaceData.plasma_density : null;
  const imfBz = typeof spaceData?.imf_bz === 'number' ? spaceData.imf_bz : null;
  const radioFlux = typeof spaceData?.radio_flux_sfu === 'number' ? spaceData.radio_flux_sfu : null;
  const auroraOvalLat = typeof spaceData?.aurora_oval_lat === 'number' ? spaceData.aurora_oval_lat : null;
  const flares = spaceData?.solar_flares_24h || {};
  const xFlares = typeof flares.X === 'number' ? flares.X : 0;
  const mFlares = typeof flares.M === 'number' ? flares.M : 0;
  const cFlares = typeof flares.C === 'number' ? flares.C : 0;
  const cmeCount = typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : 0;
  const cmeSpeed = typeof spaceData?.cme_latest_speed === 'number' ? spaceData.cme_latest_speed : null;

  const getKpDescription = (): string => {
    if (kpIndex === null) return 'Awaiting telemetry from NOAA satellite network';
    if (kpIndex <= 2) return `Quiet geomagnetic conditions with Kp=${kpIndex.toFixed(1)}. Minimal disturbance expected at high latitudes.`;
    if (kpIndex <= 4) return `Unsettled to active geomagnetic field with Kp=${kpIndex.toFixed(1)}. Aurora may be visible at higher latitudes.`;
    if (kpIndex <= 5) return `Active geomagnetic storm levels with Kp=${kpIndex.toFixed(1)}. Minor power grid fluctuations possible.`;
    if (kpIndex <= 6) return `Minor G1 storm with Kp=${kpIndex.toFixed(1)}. Weak power grid fluctuations and aurora visible as far south as New York.`;
    if (kpIndex <= 7) return `Moderate G2 storm with Kp=${kpIndex.toFixed(1)}. Possible voltage alarms on transformers and aurora visible to mid-latitudes.`;
    if (kpIndex <= 8) return `Strong G3 storm with Kp=${kpIndex.toFixed(1)}. Wide-area voltage control and false GPS readings likely.`;
    return `Severe G4+ storm with Kp=${kpIndex.toFixed(1)}. Widespread power bottlenecks and transformer damage possible.`;
  };

  const getSolarWindDescription = (): string => {
    if (solarWindSpeed === null) return 'NOAA plasma sensor data unavailable — awaiting next telemetry window';
    if (solarWindSpeed < 350) return `Slow solar wind at ${Math.round(solarWindSpeed)} km/s. Typical background flow from coronal streamers.`;
    if (solarWindSpeed < 500) return `Moderate solar wind at ${Math.round(solarWindSpeed)} km/s. Elevated flow suggesting recent coronal hole high-speed stream.`;
    if (solarWindSpeed < 700) return `Fast solar wind at ${Math.round(solarWindSpeed)} km/s. High-speed stream or CME arrival likely causing geomagnetic disturbance.`;
    return `Very fast solar wind at ${Math.round(solarWindSpeed)} km/s. Potential CME-driven shock — strong geomagnetic activity expected.`;
  };

  const getBzDescription = (): string => {
    if (imfBz === null) return 'IMF magnetometer data not yet received';
    if (imfBz > 5) return `Northward IMF Bz at +${imfBz.toFixed(1)} nT. Geomagnetic field is shielded — quiet conditions favored.`;
    if (imfBz > 0) return `Slightly northward Bz at +${imfBz.toFixed(1)} nT. Neutral conditions with minimal coupling.`;
    if (imfBz > -5) return `Southward Bz at ${imfBz.toFixed(1)} nT. Energy transfer into magnetosphere increasing — unsettled conditions.`;
    if (imfBz > -15) return `Strongly southward Bz at ${imfBz.toFixed(1)} nT. Efficient solar wind-magnetosphere coupling — storm activity likely within hours.`;
    return `Extremely southward Bz at ${imfBz.toFixed(1)} nT. Intense energy loading — severe geomagnetic storm conditions developing.`;
  };

  const getAuroraDescription = (): string => {
    if (auroraOvalLat === null) return 'Aurora oval calculation pending Kp index data';
    if (auroraOvalLat >= 67) return `Aurora confined to polar regions above ${auroraOvalLat.toFixed(1)}° latitude. Visible only in Arctic zones like Iceland and northern Alaska.`;
    if (auroraOvalLat >= 60) return `Aurora visible above ${auroraOvalLat.toFixed(1)}° latitude. Best seen from Scotland, southern Alaska, and northern Canada.`;
    if (auroraOvalLat >= 55) return `Aurora extends to ${auroraOvalLat.toFixed(1)}° latitude. Possible sightings across northern US states and central Europe.`;
    if (auroraOvalLat >= 50) return `Aurora reaching ${auroraOvalLat.toFixed(1)}° latitude. Strong storm — visible across mid-northern US and Europe.`;
    return `Rare low-latitude aurora down to ${auroraOvalLat.toFixed(1)}° latitude. Extreme event — visible across the continental US and southern Europe.`;
  };

  const MetricCard: React.FC<{ label: string; value: string; description: string; statusColor: string }> = ({ label, value, description, statusColor }) => (
    <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: '1.75rem', fontWeight: 700, color: statusColor }}>{value}</div>
      <div style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.5 }}>{description}</div>
    </div>
  );

  const SectionHeader: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
    <div style={{ marginBottom: '1rem' }}>
      <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#e2e8f0', margin: 0 }}>{title}</h2>
      <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.25rem 0 0 0' }}>{subtitle}</p>
    </div>
  );

  if (loading) {
    return (
      <div className="w-full" style={{ minHeight: '100vh', background: '#030712', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ width: '48px', height: '48px', border: '3px solid #1e293b', borderTop: '3px solid #8b5cf6', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Acquiring real-time space weather telemetry from NOAA SWPC...</p>
      </div>
    );
  }

  return (
    <div className="w-full" style={{ minHeight: '100vh', background: '#030712', color: '#e2e8f0', overflowY: 'auto' }}>
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '2rem 1.5rem' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f8fafc', margin: 0 }}>Space Weather Intelligence</h1>
            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '0.5rem 0 0 0', maxWidth: '600px', lineHeight: 1.6 }}>
              Real-time monitoring of solar wind, geomagnetic field disturbances, solar flare activity, and auroral oval boundaries. Data sourced from NOAA Geostationary Operational Environmental Satellites and advanced ground-based magnetometer networks.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: error ? '#ef4444' : '#22c55e' }} />
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
              {error ? 'Connection Issue' : `Live — Updated ${lastUpdated}`}
            </span>
            <button onClick={fetchSpaceWeather} style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px', padding: '0.5rem 1rem', color: '#e2e8f0', cursor: 'pointer', fontSize: '0.8rem' }}>
              Refresh Data
            </button>
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div style={{ background: '#1c1917', border: '1px solid #dc2626', borderRadius: '12px', padding: '1rem 1.25rem', marginBottom: '1.5rem' }}>
            <p style={{ color: '#fca5a5', fontSize: '0.85rem', margin: 0 }}>
              ⚠ Data acquisition issue: {error}. Displaying last known values or defaults. The system will automatically retry every 5 minutes.
            </p>
          </div>
        )}

        {/* Primary Metrics Grid */}
        <SectionHeader title="Current Geomagnetic Conditions" subtitle="Key indicators measured by NOAA satellites positioned at Lagrange point L1, approximately 1.5 million km sunward" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem', marginBottom: '2.5rem' }}>
          <MetricCard
            label="Planetary K-Index (Kp)"
            value={kpIndex !== null ? kpIndex.toFixed(1) : 'Sensor Offline'}
            description={getKpDescription()}
            statusColor={kpIndex !== null && kpIndex >= 5 ? '#ef4444' : kpIndex !== null && kpIndex >= 4 ? '#f97316' : '#22c55e'}
          />
          <MetricCard
            label="Solar Wind Speed"
            value={solarWindSpeed !== null ? `${Math.round(solarWindSpeed)} km/s` : 'Sensor Offline'}
            description={getSolarWindDescription()}
            statusColor={solarWindSpeed !== null && solarWindSpeed > 600 ? '#ef4444' : solarWindSpeed !== null && solarWindSpeed > 450 ? '#f97316' : '#22c55e'}
          />
          <MetricCard
            label="Plasma Density"
            value={plasmaDensity !== null ? `${plasmaDensity.toFixed(1)} particles/cm³` : 'Sensor Offline'}
            description={plasmaDensity !== null ? `Solar wind proton density at ${plasmaDensity.toFixed(1)} per cubic centimeter. ${plasmaDensity > 10 ? 'Elevated density increases magnetospheric compression.' : 'Normal background density levels.'}` : 'Awaiting DSCOVR/ACE solar wind analyzer data'}
            statusColor="#38bdf8"
          />
          <MetricCard
            label="Interplanetary Magnetic Field (Bz)"
            value={imfBz !== null ? `${imfBz.toFixed(1)} nT` : 'Sensor Offline'}
            description={getBzDescription()}
            statusColor={imfBz !== null && imfBz < -10 ? '#ef4444' : imfBz !== null && imfBz < -3 ? '#f97316' : '#22c55e'}
          />
          <MetricCard
            label="Solar Radio Flux (F10.7)"
            value={radioFlux !== null ? `${Math.round(radioFlux)} sfu` : 'Sensor Offline'}
            description={radioFlux !== null ? `Solar microwave flux at 10.7 cm wavelength measuring ${Math.round(radioFlux)} solar flux units. ${radioFlux > 150 ? 'High solar activity — increased ionization in Earth upper atmosphere.' : radioFlux > 100 ? 'Moderate solar output maintaining normal HF radio propagation.' : 'Low solar activity reducing high-frequency radio reliability.'}` : 'Penticton/DRAO radio telescope data unavailable'}
            statusColor="#a78bfa"
          />
          <MetricCard
            label="Aurora Oval Boundary"
            value={auroraOvalLat !== null ? `${auroraOvalLat.toFixed(1)}° N` : 'Computing...'}
            description={getAuroraDescription()}
            statusColor={auroraOvalLat !== null && auroraOvalLat < 55 ? '#ef4444' : auroraOvalLat !== null && auroraOvalLat < 60 ? '#f97316' : '#8b5cf6'}
          />
        </div>

        {/* Solar Activity Panel */}
        <SectionHeader title="Solar Flare & CME Activity (Past 24 Hours)" subtitle="X-ray flare classifications from GOES-18 satellite and coronal mass ejection detections from SOHO/LASCO imagery" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2.5rem' }}>
          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>X-Class Flares (Extreme)</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: xFlares > 0 ? '#ef4444' : '#22c55e' }}>{xFlares}</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.5rem' }}>{xFlares > 0 ? 'Earth-directed X-flares can cause radio blackouts on the sunlit hemisphere' : 'No extreme events detected in the past 24 hours'}</div>
          </div>
          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>M-Class Flares (Moderate)</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: mFlares > 3 ? '#f97316' : '#22c55e' }}>{mFlares}</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.5rem' }}>{mFlares > 0 ? `${mFlares} moderate flares — can cause brief polar radio blackouts` : 'No significant moderate flares recorded'}</div>
          </div>
          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>C-Class Flares (Small)</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#38bdf8' }}>{cFlares}</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.5rem' }}>{cFlares > 0 ? `${cFlares} small flares — minimal impact on Earth systems` : 'Background level — very quiet Sun'}</div>
          </div>
          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.25rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>CMEs Detected (7 Days)</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: cmeCount > 2 ? '#f97316' : '#22c55e' }}>{cmeCount}</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.5rem' }}>{cmeCount > 0 ? `${cmeCount} coronal mass ejections observed${cmeSpeed ? `, fastest at ${Math.round(cmeSpeed)} km/s` : ''}` : 'No Earth-directed CMEs in the past week'}</div>
          </div>
        </div>

        {/* Aurora Map */}
        <SectionHeader title="Global Auroral Visibility Forecast" subtitle="Computed oval boundary showing the lowest latitude where northern lights may be visible based on current Kp index" />
        <div style={{ position: 'relative', marginBottom: '2.5rem' }}>
          <div ref={mapRef} style={{ height: '480px', width: '100%', maxHeight: '70vh', borderRadius: '12px', border: '1px solid #1e293b' }} />
          {/* Legend overlay */}
          <div style={{ position: 'absolute', bottom: '16px', left: '16px', background: 'rgba(15,23,42,0.92)', borderRadius: '8px', padding: '0.75rem 1rem', zIndex: 1000, pointerEvents: 'none' }}>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginBottom: '0.5rem', fontWeight: 600 }}>AURORA OVAL INTENSITY</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#8b5cf6' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>Kp 0–3 (Quiet) — Polar only</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#f97316' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>Kp 4–5 (Active) — Northern latitudes</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>Kp 6+ (Storm) — Mid-latitudes</span>
            </div>
          </div>
        </div>

        {/* Persona Analysis */}
        {spaceData?.persona_analysis && (
          <>
            <SectionHeader title="Scientific Analysis & Outlook" subtitle="Expert interpretation by Julian Rourke, Space Weather Specialist — synthesizing multi-source telemetry into actionable intelligence" />
            <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.5rem', marginBottom: '2rem' }}>
              <p style={{ color: '#cbd5e1', fontSize: '0.9rem', lineHeight: 1.8, margin: 0, whiteSpace: 'pre-wrap' }}>
                {typeof spaceData.persona_analysis === 'string' ? spaceData.persona_analysis.replace(/\*\*/g, '').replace(/#/g, '').replace(/\*/g, '') : 'Analysis pending...'}
              </p>
            </div>
          </>
        )}

        {/* Data Sources Footer */}
        <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1.25rem', marginTop: '1rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.75rem' }}>DATA SOURCES & UPDATE FREQUENCY</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.6 }}>
              <strong style={{ color: '#e2e8f0' }}>NOAA SWPC:</strong> Planetary K-index updated every 3 hours. Solar wind plasma and magnetometer data sampled at 1-minute cadence from DSCOVR satellite at L1 point.
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.6 }}>
              <strong style={{ color: '#e2e8f0' }}>GOES-18 XRS:</strong> Solar X-ray flux measured in 0.5–4 Å and 1–8 Å channels. Flare classifications updated in near-real-time during each observation.
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.6 }}>
              <strong style={{ color: '#e2e8f0' }}>NASA DONKI:</strong> Coronal Mass Ejection catalog from SOHO/LASCO and STEREO coronagraphs. Earth-directed CME analysis within 48 hours of observation.
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.6 }}>
              <strong style={{ color: '#e2e8f0' }}>Radio Flux:</strong> F10.7 cm solar microwave flux measured daily by Penticton Radio Observatory, Canada. Key indicator of solar EUV output driving ionization.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default SpaceweatherPremiumDarkThemeDefa_03;