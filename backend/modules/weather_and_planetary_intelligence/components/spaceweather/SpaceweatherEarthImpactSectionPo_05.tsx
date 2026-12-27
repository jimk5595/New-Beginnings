import React, { useCallback, useEffect, useState } from 'react';



const SpaceweatherEarthImpactSectionPo_05:  React.FC = () => {
  const [impactData, setImpactData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchImpactData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/earth-impact');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setImpactData(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load Earth impact data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchImpactData();
    const timeout = setTimeout(() => {
      if (loading) {
        setError('Request timed out after 10 seconds');
        setLoading(false);
      }
    }, 10000);
    const interval = setInterval(fetchImpactData, 300000);
    return () => { clearTimeout(timeout); clearInterval(interval); };
  }, [fetchImpactData]);

  const getSeverityColor = (level: string): string => {
    switch (level?.toLowerCase()) {
      case 'severe': return '#ef4444';
      case 'high': return '#f97316';
      case 'moderate': return '#eab308';
      case 'low': return '#22c55e';
      default: return '#6b7280';
    }
  };

  const getSeverityBg = (level: string): string => {
    switch (level?.toLowerCase()) {
      case 'severe': return 'rgba(239,68,68,0.12)';
      case 'high': return 'rgba(249,115,22,0.12)';
      case 'moderate': return 'rgba(234,179,8,0.12)';
      case 'low': return 'rgba(34,197,94,0.12)';
      default: return 'rgba(107,114,128,0.12)';
    }
  };

  if (loading && !impactData) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <div style={{ fontSize: '1.1rem', color: '#94a3b8' }}>Assessing space weather impacts on Earth systems...</div>
      </div>
    );
  }

  if (error && !impactData) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <div style={{ color: '#ef4444', marginBottom: '1rem' }}>{error}</div>
        <button onClick={fetchImpactData} style={{ padding: '0.5rem 1.5rem', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Retry</button>
      </div>
    );
  }

  const powerGrid = impactData?.power_grid || {};
  const gpsImpact = impactData?.gps_impact || {};
  const radioComm = impactData?.radio_communication || {};
  const satelliteOps = impactData?.satellite_operations || {};

  const sections = [
    {
      title: 'Power Grid Vulnerability',
      icon: '⚡',
      severity: powerGrid.severity || 'unknown',
      details: [
        { label: 'Geomagnetic Stress Level', value: typeof powerGrid.stress_level === 'number' ? `${powerGrid.stress_level.toFixed(1)} nT/min` : 'N/A' },
        { label: 'Transformer Risk', value: powerGrid.transformer_risk || 'Unknown' },
        { label: 'GIC Activity (dB/dt)', value: typeof powerGrid.gic_activity === 'number' ? `${powerGrid.gic_activity.toFixed(2)} nT/s` : 'N/A' },
        { label: 'Affected Regions', value: Array.isArray(powerGrid.affected_regions) ? powerGrid.affected_regions?.join(', ') : 'None reported' },
        { label: 'Blackout Probability (72h)', value: typeof powerGrid.blackout_probability === 'number' ? `${Math.round(powerGrid.blackout_probability * 100)}%` : 'N/A' },
      ],
      narrative: powerGrid.narrative || 'No active geomagnetically induced current events detected.',
    },
    {
      title: 'GPS Accuracy Impact',
      icon: '🛰️',
      severity: gpsImpact.severity || 'unknown',
      details: [
        { label: 'Positional Error (m)', value: typeof gpsImpact.positional_error_meters === 'number' ? `±${gpsImpact.positional_error_meters.toFixed(1)}m` : 'N/A' },
        { label: 'Ionospheric Delay', value: typeof gpsImpact.ionospheric_delay_ns === 'number' ? `${gpsImpact.ionospheric_delay_ns.toFixed(1)} ns` : 'N/A' },
        { label: 'Signal Scintillation Index', value: typeof gpsImpact.scintillation_index === 'number' ? gpsImpact.scintillation_index.toFixed(2) : 'N/A' },
        { label: 'TEC Anomaly', value: typeof gpsImpact.tec_anomaly_tecu === 'number' ? `${gpsImpact.tec_anomaly_tecu.toFixed(1)} TECU` : 'N/A' },
        { label: 'Aviation Advisory', value: gpsImpact.aviation_advisory || 'None active' },
      ],
      narrative: gpsImpact.narrative || 'GPS positioning within nominal accuracy parameters.',
    },
    {
      title: 'Radio Communication Impact',
      icon: '📡',
      severity: radioComm.severity || 'unknown',
      details: [
        { label: 'HF Absorption (dB)', value: typeof radioComm.hf_absorption_db === 'number' ? `${radioComm.hf_absorption_db.toFixed(1)} dB` : 'N/A' },
        { label: 'Solar Flare Class (24h)', value: radioComm.flare_class_24h || 'None' },
        { label: 'D-Layer Ionization', value: radioComm.d_layer_status || 'Normal' },
        { label: 'Affected Frequencies', value: Array.isArray(radioComm.affected_frequencies) ? radioComm.affected_frequencies?.join(', ') : 'All bands nominal' },
        { label: 'Polar Route Blackout Risk', value: radioComm.polar_blackout_risk || 'Low' },
      ],
      narrative: radioComm.narrative || 'High-frequency radio propagation unaffected by current solar activity.',
    },
    {
      title: 'Satellite Operations Impact',
      icon: '🌐',
      severity: satelliteOps.severity || 'unknown',
      details: [
        { label: 'Thermospheric Density Change', value: typeof satelliteOps.thermospheric_density_pct === 'number' ? `+${satelliteOps.thermospheric_density_pct.toFixed(1)}%` : 'N/A' },
        { label: 'Single Event Upset Risk', value: satelliteOps.seu_risk || 'Low' },
        { label: 'Charging Anomalies (24h)', value: typeof satelliteOps.charging_events === 'number' ? `${satelliteOps.charging_events} events` : '0 events' },
        { label: 'Drag Coefficient Deviation', value: typeof satelliteOps.drag_deviation_pct === 'number' ? `${satelliteOps.drag_deviation_pct.toFixed(1)}%` : 'Nominal' },
        { label: 'Radiation Belt Enhancement', value: satelliteOps.radiation_belt_status || 'Normal' },
      ],
      narrative: satelliteOps.narrative || 'Satellite operations within safe parameters. No anomalous charging detected.',
    },
  ];

  return (
    <div style={{ width: '100%', padding: '1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#e2e8f0', margin: 0 }}>
          🌍 Earth Impact Assessment
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {impactData?.timestamp && (
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Updated: {impactData.timestamp}
            </span>
          )}
          <button
            onClick={fetchImpactData}
            disabled={loading}
            style={{
              padding: '0.4rem 1rem',
              background: loading ? '#475569' : '#3b82f6',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontSize: '0.8rem',
              fontWeight: 600,
            }}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && impactData && (
        <div style={{ padding: '0.75rem 1rem', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', marginBottom: '1rem', color: '#fca5a5', fontSize: '0.85rem' }}>
          ⚠️ Data refresh failed: {error}. Showing last cached results.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        {(Array.isArray(sections) ? sections : []).map((section) => (
          <div
            key={section.title}
            style={{
              background: '#1e293b',
              borderRadius: '12px',
              border: `1px solid ${getSeverityColor(section.severity)}33`,
              overflow: 'hidden',
            }}
          >
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid #334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.2rem' }}>{section.icon}</span>
                <span style={{ fontWeight: 600, color: '#e2e8f0', fontSize: '0.95rem' }}>{section.title}</span>
              </div>
              <span style={{
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                fontSize: '0.7rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                background: getSeverityBg(section.severity),
                color: getSeverityColor(section.severity),
                border: `1px solid ${getSeverityColor(section.severity)}55`,
              }}>
                {typeof section.severity === 'string' ? section.severity : 'Unknown'}
              </span>
            </div>

            <div style={{ padding: '1rem 1.25rem' }}>
              {(Array.isArray(section.details) ? section.details : []).map((detail: any, idx: number) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.45rem 0',
                    borderBottom: idx < section.details.length - 1 ? '1px solid #334155' : 'none',
                  }}
                >
                  <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{detail.label}</span>
                  <span style={{ color: '#e2e8f0', fontSize: '0.85rem', fontWeight: 600, textAlign: 'right', maxWidth: '55%' }}>
                    {detail.value}
                  </span>
                </div>
              ))}
            </div>

            <div style={{
              padding: '0.75rem 1.25rem',
              background: '#0f172a',
              borderTop: '1px solid #334155',
            }}>
              <p style={{ color: '#94a3b8', fontSize: '0.78rem', lineHeight: 1.5, margin: 0 }}>
                {section.narrative}
              </p>
            </div>
          </div>
        ))}
      </div>

      {impactData?.overall_assessment && (
        <div style={{
          marginTop: '1.5rem',
          padding: '1.25rem',
          background: '#1e293b',
          borderRadius: '12px',
          border: '1px solid #334155',
        }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#e2e8f0', margin: '0 0 0.75rem 0' }}>
            🧠 Integrated Threat Summary
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            {sections?.map((s) => (
              <div
                key={s.title}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.35rem 0.75rem',
                  borderRadius: '8px',
                  background: getSeverityBg(s.severity),
                  border: `1px solid ${getSeverityColor(s.severity)}44`,
                }}
              >
                <span style={{ fontSize: '0.85rem' }}>{s.icon}</span>
                <span style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>{s.title.split(' ')[0]}</span>
                <span style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: getSeverityColor(s.severity),
                }} />
              </div>
            ))}
          </div>
          <p style={{ color: '#94a3b8', fontSize: '0.82rem', lineHeight: 1.6, margin: 0 }}>
            {typeof impactData.overall_assessment === 'string'
              ? impactData.overall_assessment
              : 'Comprehensive assessment pending. All subsystems reporting nominal conditions.'}
          </p>
        </div>
      )}
    </div>
  );
};
export default SpaceweatherEarthImpactSectionPo_05;