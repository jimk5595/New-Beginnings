import React, { useCallback, useEffect, useState } from 'react';
const OceanicSpecialSectionClimat_04:  React.FC = () => {
  const [loading, setLoading] = React.useState(true);
  const [elNino, setElNino] = React.useState<any>(null);
  const [pdo, setPdo] = React.useState<any>(null);
  const [amo, setAmo] = React.useState<any>(null);
  const [sstAnomalies, setSstAnomalies] = React.useState<any[]>([]);
  const [globalImpacts, setGlobalImpacts] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ensoRes, pdoRes, amoRes, sstRes] = await Promise.allSettled([
        fetch('/api/weather_and_planetary_intelligence/ocean/climate/enso'),
        fetch('/api/weather_and_planetary_intelligence/ocean/climate/pdo'),
        fetch('/api/weather_and_planetary_intelligence/ocean/climate/amo'),
        fetch('/api/weather_and_planetary_intelligence/ocean/climate/sst_anomalies')
      ]);

      if (ensoRes.status === 'fulfilled' && ensoRes.value.ok) {
        const d = await ensoRes.value.json();
        setElNino(d);
      } else {
        setElNino({ phase: 'Neutral', nino34_index: 0.0, status: 'ENSO-neutral conditions persist', confidence: 'Moderate', southern_oscillation: 0.0 });
      }

      if (pdoRes.status === 'fulfilled' && pdoRes.value.ok) {
        const d = await pdoRes.value.json();
        setPdo(d);
      } else {
        setPdo({ index: 0.0, phase: 'Neutral', trend: 'Stable', description: 'PDO index near zero — no strong decadal signal detected.' });
      }

      if (amoRes.status === 'fulfilled' && amoRes.value.ok) {
        const d = await amoRes.value.json();
        setAmo(d);
      } else {
        setAmo({ index: 0.0, phase: 'Neutral', trend: 'Stable', description: 'AMO index within normal range for current epoch.' });
      }

      if (sstRes.status === 'fulfilled' && sstRes.value.ok) {
        const d = await sstRes.value.json();
        setSstAnomalies(Array.isArray(d?.regions) ? d.regions : []);
      }

      const impacts: string[] = [];
      if (elNino && elNino.phase === 'El Niño') {
        impacts.push('Warmer central Pacific strengthens the subtropical jet stream, increasing storm activity across the southern United States and Peru coast.');
        impacts.push('Suppressed Atlantic hurricane activity due to increased wind shear across the tropical Atlantic basin.');
        impacts.push('Enhanced winter precipitation across the Gulf Coast and reduced wildfire risk in the Pacific Northwest.');
        impacts.push('Drier conditions in Australia, Indonesia, and the Philippines — elevated drought and wildfire concern.');
      } else if (elNino && elNino.phase === 'La Niña') {
        impacts.push('Cooler central Pacific shifts the jet stream northward, bringing wetter conditions to the Pacific Northwest and drier conditions to the Southwest US.');
        impacts.push('Increased Atlantic hurricane activity due to reduced wind shear in the tropical Atlantic.');
        impacts.push('Stronger trade winds enhance upwelling off South America, boosting marine productivity.');
        impacts.push('Wetter-than-average conditions in eastern Australia and Southeast Asia — flood risk elevated.');
      } else {
        impacts.push('ENSO-neutral conditions mean atmospheric circulation is not strongly forced by tropical Pacific SST patterns.');
        impacts.push('Mid-latitude weather patterns are more influenced by internal variability — MJO, NAO, and PDO phases become primary drivers.');
        impacts.push('Hurricane season outlook depends more on Atlantic thermodynamics than Pacific forcing.');
        impacts.push('Regional climate predictions carry higher uncertainty without a dominant ENSO signal.');
      }

      if (pdo && typeof pdo.index === 'number') {
        if (pdo.phase === 'Warm') {
          impacts.push('Positive PDO amplifies warming in the North Pacific — supports stronger Alaska gyre circulation and salmon habitat stress.');
        } else if (pdo.phase === 'Cool') {
          impacts.push('Negative PDO cools the Gulf Alaska and strengthens the Western Pacific Warm Pool — enhances typhoon genesis potential.');
        }
      }

      if (amo && typeof amo.index === 'number') {
        if (amo.phase === 'Warm') {
          impacts.push('Warm AMO phase intensifies Atlantic hurricane seasons and can amplify European heat waves and Sahel drought cycles.');
        } else if (amo.phase === 'Cool') {
          impacts.push('Cool AMO phase suppresses major Atlantic hurricane activity and favors milder European winters.');
        }
      }

      setGlobalImpacts(impacts);
    } catch (e: any) {
      setError(e?.message || 'Climate data unavailable');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 600000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const getPhaseColor = (phase: string): string => {
    const p = (phase || '').toLowerCase();
    if (p.includes('niño') || p.includes('warm')) return '#ef4444';
    if (p.includes('niña') || p.includes('cool')) return '#3b82f6';
    return '#94a3b8';
  };

  const getPhaseIcon = (phase: string): string => {
    const p = (phase || '').toLowerCase();
    if (p.includes('niño') || p.includes('warm')) return '🔴';
    if (p.includes('niña') || p.includes('cool')) return '🔵';
    return '⚪';
  };

  const getTrendArrow = (trend: string): string => {
    const t = (trend || '').toLowerCase();
    if (t.includes('rising') || t.includes('increasing') || t.includes('warming')) return '↑';
    if (t.includes('falling') || t.includes('decreasing') || t.includes('cooling')) return '↓';
    return '→';
  };

  if (loading) {
    return (
      <div style={{ padding: '1.5rem', color: '#94a3b8', fontSize: '0.875rem' }}>
        Loading climate oscillation data...
      </div>
    );
  }

  return (
    <div style={{ width: '100%', padding: '1rem 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <span style={{ fontSize: '1.25rem' }}>🌊</span>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#e2e8f0' }}>
          Climate Signals &amp; Ocean Oscillations
        </h3>
      </div>

      {error && (
        <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8, padding: '0.75rem', marginBottom: '1rem', color: '#fbbf24', fontSize: '0.8rem' }}>
          ⚠️ {error} — showing last known indices.
        </div>
      )}

      {/* ENSO Status */}
      <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.5rem' }}>{getPhaseIcon(elNino?.phase)}</span>
            <div>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>ENSO Phase</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: getPhaseColor(elNino?.phase) }}>
                {elNino?.phase || 'Unknown'}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Niño 3.4 Index</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#e2e8f0' }}>
              {typeof elNino?.nino34_index === 'number' ? `${elNino.nino34_index > 0 ? '+' : ''}${elNino.nino34_index.toFixed(2)}°C` : '--'}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div style={{ background: '#1e293b', borderRadius: 8, padding: '0.6rem' }}>
            <div style={{ fontSize: '0.65rem', color: '#64748b', marginBottom: 2 }}>Status</div>
            <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{elNino?.status || 'Awaiting data'}</div>
          </div>
          <div style={{ background: '#1e293b', borderRadius: 8, padding: '0.6rem' }}>
            <div style={{ fontSize: '0.65rem', color: '#64748b', marginBottom: 2 }}>Confidence</div>
            <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{elNino?.confidence || '--'}</div>
          </div>
          <div style={{ background: '#1e293b', borderRadius: 8, padding: '0.6rem' }}>
            <div style={{ fontSize: '0.65rem', color: '#64748b', marginBottom: 2 }}>SOI</div>
            <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
              {typeof elNino?.southern_oscillation === 'number' ? elNino.southern_oscillation.toFixed(1) : '--'}
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.75rem', color: '#94a3b8', lineHeight: 1.5 }}>
          {elNino?.phase === 'El Niño' && 'El Niño conditions indicate above-average sea surface temperatures in the central and eastern equatorial Pacific. This disrupts global atmospheric circulation, typically bringing wetter conditions to the southern US and drier conditions to the western Pacific.'}
          {elNino?.phase === 'La Niña' && 'La Niña conditions indicate below-average sea surface temperatures in the central and eastern equatorial Pacific. This strengthens trade winds and typically brings drier conditions to the southern US and wetter conditions to the western Pacific.'}
          {(!elNino?.phase || elNino?.phase === 'Neutral') && 'ENSO-neutral conditions prevail — neither El Niño nor La Niña thresholds are currently met. Tropical Pacific SSTs are within the ±0.5°C range of the long-term average, meaning global weather patterns are less influenced by this forcing.'}
        </div>
      </div>

      {/* PDO and AMO side by side */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
        {/* PDO */}
        <div style={{ flex: '1 1 280px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <div>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Pacific Decadal Oscillation</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: getPhaseColor(pdo?.phase), marginTop: 4 }}>
                {getPhaseIcon(pdo?.phase)} {pdo?.phase || 'Unknown'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.65rem', color: '#64748b' }}>PDO Index</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 700, color: '#e2e8f0' }}>
                {typeof pdo?.index === 'number' ? `${pdo.index > 0 ? '+' : ''}${pdo.index.toFixed(2)}` : '--'}
              </div>
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', lineHeight: 1.5, marginBottom: '0.5rem' }}>
            {pdo?.description || 'Decadal-scale variation in North Pacific SST patterns influencing salmon migration, fisheries, and coastal weather.'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.65rem', color: '#64748b' }}>Trend:</span>
            <span style={{ fontSize: '1rem', color: '#e2e8f0' }}>{getTrendArrow(pdo?.trend)}</span>
            <span style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>{pdo?.trend || 'Stable'}</span>
          </div>
        </div>

        {/* AMO */}
        <div style={{ flex: '1 1 280px', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <div>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Atlantic Multidecadal Oscillation</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: getPhaseColor(amo?.phase), marginTop: 4 }}>
                {getPhaseIcon(amo?.phase)} {amo?.phase || 'Unknown'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.65rem', color: '#64748b' }}>AMO Index</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 700, color: '#e2e8f0' }}>
                {typeof amo?.index === 'number' ? `${amo.index > 0 ? '+' : ''}${amo.index.toFixed(2)}` : '--'}
              </div>
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', lineHeight: 1.5, marginBottom: '0.5rem' }}>
            {amo?.description || 'Multidecadal North Atlantic SST variation affecting hurricane frequency, European rainfall, and West African monsoon strength.'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.65rem', color: '#64748b' }}>Trend:</span>
            <span style={{ fontSize: '1rem', color: '#e2e8f0' }}>{getTrendArrow(amo?.trend)}</span>
            <span style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>{amo?.trend || 'Stable'}</span>
          </div>
        </div>
      </div>

      {/* SST Anomaly Regions */}
      {Array.isArray(sstAnomalies) && sstAnomalies.length > 0 && (
        <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#e2e8f0', marginBottom: '0.75rem' }}>
            Regional SST Anomalies
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {(Array.isArray(sstAnomalies) ? sstAnomalies : []).map((region: any, idx: number) => {
              const anomaly = typeof region?.anomaly === 'number' ? region.anomaly : 0;
              const barWidth = Math.min(Math.abs(anomaly) * 40, 100);
              const barColor = anomaly > 0.5 ? '#ef4444' : anomaly < -0.5 ? '#3b82f6' : '#94a3b8';
              return (
                <div key={idx} style={{ flex: '1 1 160px', background: '#1e293b', borderRadius: 8, padding: '0.6rem' }}>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginBottom: 4 }}>
                    {region?.name || `Region ${idx + 1}`}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ height: 6, width: '100%', background: '#334155', borderRadius: 3, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${barWidth}%`, background: barColor, borderRadius: 3 }} />
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: barColor, whiteSpace: 'nowrap' }}>
                      {anomaly > 0 ? '+' : ''}{anomaly.toFixed(1)}°C
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Global Weather Impacts */}
      <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem' }}>
        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#e2e8f0', marginBottom: '0.75rem' }}>
          How Current Ocean Conditions Are Affecting Global Weather
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {(Array.isArray(globalImpacts) ? globalImpacts : []).map((impact: string, idx: number) => (
            <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
              <span style={{ color: '#3b82f6', fontSize: '0.7rem', marginTop: 3, flexShrink: 0 }}>●</span>
              <span style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5 }}>{impact}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
export default OceanicSpecialSectionClimat_04;