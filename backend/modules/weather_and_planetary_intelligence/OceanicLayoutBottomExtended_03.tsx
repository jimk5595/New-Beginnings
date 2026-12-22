import React, { useCallback, useEffect, useState } from 'react';
const OceanicLayoutBottomExtended_03:  React.FC = () => {
  const [forecast, setForecast] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = React.useState<number | null>(null);

  const fetchForecast = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ocean/current?lat=40.0&lon=-40.0');
      if (!res.ok) throw new Error('Marine forecast unavailable');
      const data = await res.json();
      const days = Array.isArray(data.daily_forecast) ? data.daily_forecast : [];
      setForecast(days);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to load forecast');
      setForecast([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchForecast();
    const interval = setInterval(fetchForecast, 600000);
    return () => clearInterval(interval);
  }, [fetchForecast]);

  const getWaveIcon = (height: number): React.ReactNode => {
    if (height > 8) return <span style={{ fontSize: '1.2rem' }}>🌊</span>;
    if (height > 4) return <span style={{ fontSize: '1.1rem' }}>🌊</span>;
    if (height > 2) return <span style={{ fontSize: '1rem' }}>〰️</span>;
    return <span style={{ fontSize: '1rem' }}>💧</span>;
  };

  const getSwellLabel = (dir: number): string => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(dir / 22.5) % 16];
  };

  const getWindColor = (speed: number): string => {
    if (speed > 30) return '#ef4444';
    if (speed > 20) return '#f97316';
    if (speed > 12) return '#eab308';
    return '#22c55e';
  };

  const getVisibilityLabel = (vis: number): string => {
    if (vis < 1) return 'Poor';
    if (vis < 4) return 'Moderate';
    if (vis < 8) return 'Good';
    return 'Excellent';
  };

  const getTempColor = (temp: number): string => {
    if (temp < 40) return '#60a5fa';
    if (temp < 55) return '#34d399';
    if (temp < 70) return '#fbbf24';
    return '#f87171';
  };

  if (loading && forecast.length === 0) {
    return (
      <div style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '0.85rem' }}>Loading 7-day marine forecast...</div>
      </div>
    );
  }

  if (error && forecast.length === 0) {
    return (
      <div style={{ padding: '1.5rem', textAlign: 'center' }}>
        <div style={{ color: '#f87171', fontSize: '0.85rem', marginBottom: '0.5rem' }}>{error}</div>
        <button
          onClick={fetchForecast}
          style={{ background: '#1e293b', color: '#94a3b8', border: '1px solid #334155', borderRadius: '6px', padding: '0.4rem 1rem', cursor: 'pointer', fontSize: '0.8rem' }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', padding: '1rem 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', padding: '0 0.25rem' }}>
        <h3 style={{ color: '#e2e8f0', fontSize: '1rem', fontWeight: 600, margin: 0 }}>
          7-Day Marine Forecast
        </h3>
        <button
          onClick={fetchForecast}
          style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
        >
          ↻ Refresh
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {(Array.isArray(forecast) ? forecast : []).map((day: any, idx: number) => {
          const isExpanded = expandedIdx === idx;
          const waveH = typeof day.wave_height_ft === 'number' ? day.wave_height_ft : 0;
          const swellDir = typeof day.swell_direction_deg === 'number' ? day.swell_direction_deg : 0;
          const windSpd = typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph : 0;
          const vis = typeof day.visibility_mi === 'number' ? day.visibility_mi : 0;
          const temp = typeof day.temp_f === 'number' ? day.temp_f : 0;
          const period = typeof day.wave_period_s === 'number' ? day.wave_period_s : 0;

          return (
            <div
              key={idx}
              style={{
                flex: '1 1 120px',
                minWidth: '120px',
                maxWidth: '200px',
                background: isExpanded ? '#1e293b' : '#0f172a',
                border: `1px solid ${isExpanded ? '#3b82f6' : '#1e293b'}`,
                borderRadius: '10px',
                padding: '0.75rem',
                cursor: 'pointer',
                transition: 'border-color 0.2s, background 0.2s',
              }}
              onClick={() => setExpandedIdx(isExpanded ? null : idx)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span style={{ color: '#cbd5e1', fontSize: '0.8rem', fontWeight: 600 }}>
                  {typeof day.date === 'string' ? day.date : `Day ${idx + 1}`}
                </span>
                {getWaveIcon(waveH)}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Wave</span>
                  <span style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 500 }}>
                    {waveH.toFixed(1)} ft
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Swell</span>
                  <span style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 500 }}>
                    {getSwellLabel(swellDir)} ({Math.round(swellDir)}°)
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Wind</span>
                  <span style={{ color: getWindColor(windSpd), fontSize: '0.78rem', fontWeight: 500 }}>
                    {windSpd.toFixed(0)} mph
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Vis</span>
                  <span style={{ color: '#e2e8f0', fontSize: '0.78rem', fontWeight: 500 }}>
                    {vis.toFixed(1)} mi
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Temp</span>
                  <span style={{ color: getTempColor(temp), fontSize: '0.78rem', fontWeight: 500 }}>
                    {temp.toFixed(0)}°F
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid #334155' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Period</span>
                      <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>{period.toFixed(1)} s</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Visibility</span>
                      <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>{getVisibilityLabel(vis)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Conditions</span>
                      <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>
                        {windSpd > 25 ? 'Rough' : windSpd > 15 ? 'Moderate' : 'Calm'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '0.7rem' }}>Sea State</span>
                      <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>
                        {waveH > 6 ? 'Very Rough' : waveH > 3 ? 'Rough' : waveH > 1.5 ? 'Moderate' : 'Smooth'}
                      </span>
                    </div>
                  </div>
                  <div style={{ marginTop: '0.5rem', padding: '0.4rem', background: '#0f172a', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', fontSize: '0.65rem', lineHeight: 1.3 }}>
                      {waveH > 4
                        ? `Expect elevated seas with ${waveH.toFixed(1)} ft waves and ${windSpd.toFixed(0)} mph winds. Small craft advisory likely.`
                        : windSpd > 20
                          ? `Choppy conditions with ${windSpd.toFixed(0)} mph sustained winds reducing visibility to ${vis.toFixed(1)} miles.`
                          : `Favorable boating conditions with light seas at ${waveH.toFixed(1)} ft and winds near ${windSpd.toFixed(0)} mph.`
                      }
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {forecast.length === 0 && !loading && (
        <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.8rem', padding: '1rem' }}>
          No forecast data available for this region
        </div>
      )}
    </div>
  );
};
export default OceanicLayoutBottomExtended_03;