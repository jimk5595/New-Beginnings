import React, { useCallback, useEffect, useState } from 'react';



const WeatherLayoutSecondSectionT_02:  React.FC = () => {
  const [currentData, setCurrentData] = React.useState<any>(null);
  const [hourlyData, setHourlyData] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchDetails = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const [curRes, hrRes] = await Promise.all([
        fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${lat}&lon=${lon}`),
        fetch(`/api/weather_and_planetary_intelligence/weather/hourly?lat=${lat}&lon=${lon}`)
      ]);
      if (curRes.ok) setCurrentData(await curRes.json());
      if (hrRes.ok) {
        const hd = await hrRes.json();
        setHourlyData(Array.isArray(hd?.items) ? hd.items : []);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load details');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchDetails(pos.coords.latitude, pos.coords.longitude),
      () => {
        setError('📍 Location access denied — use the search bar.');
        setLoading(false);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchDetails]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (loading) {
        setError('Request timed out after 10 seconds.');
        setLoading(false);
      }
    }, 10000);
    return () => clearTimeout(timer);
  }, [loading]);

  const getUVLabel = (uvi: number): string => {
    if (uvi >= 11) return 'Extreme';
    if (uvi >= 8) return 'Very High';
    if (uvi >= 6) return 'High';
    if (uvi >= 3) return 'Moderate';
    return 'Low';
  };

  const getUVColor = (uvi: number): string => {
    if (uvi >= 11) return '#9333ea';
    if (uvi >= 8) return '#ef4444';
    if (uvi >= 6) return '#f97316';
    if (uvi >= 3) return '#eab308';
    return '#22c55e';
  };

  const getAQILabel = (aqi: number): string => {
    if (aqi >= 301) return 'Hazardous';
    if (aqi >= 201) return 'Very Unhealthy';
    if (aqi >= 151) return 'Unhealthy';
    if (aqi >= 101) return 'Unhealthy for Sensitive';
    if (aqi >= 51) return 'Moderate';
    return 'Good';
  };

  const getAQIColor = (aqi: number): string => {
    if (aqi >= 301) return '#7e22ce';
    if (aqi >= 201) return '#991b1b';
    if (aqi >= 151) return '#ef4444';
    if (aqi >= 101) return '#f97316';
    if (aqi >= 51) return '#eab308';
    return '#22c55e';
  };

  const getAQIAdvice = (aqi: number): string => {
    if (aqi >= 301) return 'Stay indoors. Use air purifiers.';
    if (aqi >= 201) return 'Avoid outdoor activity.';
    if (aqi >= 151) return 'Reduce prolonged exertion outdoors.';
    if (aqi >= 101) return 'Sensitive groups should limit exertion.';
    if (aqi >= 51) return 'Acceptable for most people.';
    return 'Air quality is satisfactory.';
  };

  const getPollenLabel = (total: number): string => {
    if (total >= 8) return 'Very High';
    if (total >= 5) return 'High';
    if (total >= 3) return 'Moderate';
    return 'Low';
  };

  const getPollenColor = (total: number): string => {
    if (total >= 8) return '#ef4444';
    if (total >= 5) return '#f97316';
    if (total >= 3) return '#eab308';
    return '#22c55e';
  };

  const windDegToCompass = (deg: number): string => {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  };

  const pressure = typeof currentData?.pressure === 'number' ? currentData.pressure : null;
  const uvi = typeof currentData?.uvi === 'number' ? currentData.uvi : 0;
  const visibility = typeof currentData?.visibility === 'number' ? currentData.visibility : null;
  const aqi = typeof currentData?.aqi === 'number' ? currentData.aqi : 0;
  const humidity = typeof currentData?.humidity === 'number' ? currentData.humidity : 0;
  const dewPoint = typeof currentData?.dew_point === 'number' ? currentData.dew_point : null;
  const windSpeed = typeof currentData?.wind_speed_mph === 'number' ? currentData.wind_speed_mph : 0;
  const windGust = typeof currentData?.wind_gust_mph === 'number' ? currentData.wind_gust_mph : null;
  const windDeg = typeof currentData?.wind_deg === 'number' ? currentData.wind_deg : 0;
  const pollenTree = typeof currentData?.pollen_tree === 'number' ? currentData.pollen_tree : 0;
  const pollenGrass = typeof currentData?.pollen_grass === 'number' ? currentData.pollen_grass : 0;
  const pollenRagweed = typeof currentData?.pollen_ragweed === 'number' ? currentData.pollen_ragweed : 0;
  const precipChance = hourlyData.length > 0 && typeof hourlyData[0]?.precip_chance === 'number' ? hourlyData[0].precip_chance : 0;
  const precipToday = typeof currentData?.precip_today === 'number' ? currentData.precip_today : 0;

  const cardStyle: React.CSSProperties = {
    background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
    borderRadius: '12px',
    padding: '1rem',
    border: '1px solid #334155',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    minHeight: '140px'
  };

  const labelStyle: React.CSSProperties = {
    fontSize: '0.7rem',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    color: '#94a3b8',
    fontWeight: 600
  };

  const valueStyle: React.CSSProperties = {
    fontSize: '1.6rem',
    fontWeight: 700,
    color: '#f1f5f9',
    lineHeight: 1.1
  };

  const subStyle: React.CSSProperties = {
    fontSize: '0.75rem',
    color: '#64748b'
  };

  if (loading) {
    return (
      <div style={{ width: '100%', padding: '1.5rem' }}>
        <h3 style={{ color: '#94a3b8', fontSize: '1rem', marginBottom: '1rem', fontWeight: 600 }}>Today's Details</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem' }}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} style={{ ...cardStyle, opacity: 0.4, animation: 'pulse 1.5s ease-in-out infinite' }}>
              <div style={{ height: '12px', width: '60%', background: '#334155', borderRadius: '4px' }} />
              <div style={{ height: '28px', width: '80%', background: '#334155', borderRadius: '4px' }} />
              <div style={{ height: '10px', width: '50%', background: '#334155', borderRadius: '4px' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ width: '100%', padding: '1.5rem', textAlign: 'center' }}>
        <p style={{ color: '#ef4444', marginBottom: '0.75rem' }}>{error}</p>
        <button
          onClick={() => {
            if (navigator.geolocation) {
              navigator.geolocation.getCurrentPosition(
                (pos) => fetchDetails(pos.coords.latitude, pos.coords.longitude),
                () => setError('Location still unavailable'),
                { timeout: 8000, maximumAge: 30000 }
              );
            }
          }}
          style={{
            background: '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            padding: '0.5rem 1.25rem',
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  const totalPollen = pollenTree + pollenGrass + pollenRagweed;

  return (
    <div style={{ width: '100%', padding: '1.5rem' }}>
      <h3 style={{ color: '#e2e8f0', fontSize: '1.1rem', marginBottom: '1rem', fontWeight: 700, letterSpacing: '0.02em' }}>
        Today's Details
      </h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem' }}>

        {/* Card 1: Wind */}
        <div style={cardStyle}>
          <span style={labelStyle}>Wind</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ position: 'relative', width: '56px', height: '56px', flexShrink: 0 }}>
              <svg viewBox="0 0 56 56" width="56" height="56">
                <circle cx="28" cy="28" r="26" fill="none" stroke="#334155" strokeWidth="2" />
                <text x="28" y="8" textAnchor="middle" fill="#64748b" fontSize="7" fontWeight="600">N</text>
                <text x="48" y="31" textAnchor="middle" fill="#64748b" fontSize="7" fontWeight="600">E</text>
                <text x="28" y="52" textAnchor="middle" fill="#64748b" fontSize="7" fontWeight="600">S</text>
                <text x="8" y="31" textAnchor="middle" fill="#64748b" fontSize="7" fontWeight="600">W</text>
                <g transform={`rotate(${windDeg}, 28, 28)`} style={{ transition: 'transform 0.6s ease' }}>
                  <polygon points="28,6 25,18 28,15 31,18" fill="#3b82f6" />
                  <line x1="28" y1="18" x2="28" y2="42" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" />
                </g>
              </svg>
            </div>
            <div>
              <div style={valueStyle}>{typeof windSpeed === 'number' ? Math.round(windSpeed) : '--'} mph</div>
              <div style={subStyle}>{windDegToCompass(windDeg)} · {Math.round(windDeg)}°</div>
              {windGust !== null && windGust > 0 && (
                <div style={{ ...subStyle, color: '#f97316' }}>Gusts {Math.round(windGust)} mph</div>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Humidity & Dew Point */}
        <div style={cardStyle}>
          <span style={labelStyle}>Humidity</span>
          <div style={valueStyle}>{humidity}%</div>
          <div style={{ marginTop: '0.25rem' }}>
            <div style={{ width: '100%', height: '6px', background: '#1e293b', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{
                width: `${Math.min(100, humidity)}%`,
                height: '100%',
                background: humidity > 70 ? '#3b82f6' : humidity > 40 ? '#22c55e' : '#f97316',
                borderRadius: '3px',
                transition: 'width 0.5s ease'
              }} />
            </div>
          </div>
          <div style={subStyle}>
            Dew point: {typeof dewPoint === 'number' ? `${Math.round(dewPoint)}°F` : '--'}
          </div>
          <div style={subStyle}>
            {humidity > 80 ? 'Very humid — feels muggy' : humidity > 60 ? 'Moderately humid' : humidity > 40 ? 'Comfortable humidity' : 'Dry air'}
          </div>
        </div>

        {/* Card 3: Pressure */}
        <div style={cardStyle}>
          <span style={labelStyle}>Pressure</span>
          <div style={valueStyle}>
            {pressure !== null ? `${pressure.toFixed(2)} inHg` : '--'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {typeof currentData?.pressure_trend === 'string' && (
              <>
                <span style={{
                  fontSize: '1.1rem',
                  color: currentData.pressure_trend.toLowerCase().includes('rising') ? '#22c55e'
                    : currentData.pressure_trend.toLowerCase().includes('falling') ? '#ef4444'
                    : '#eab308'
                }}>
                  {currentData.pressure_trend.toLowerCase().includes('rising') ? '↑'
                    : currentData.pressure_trend.toLowerCase().includes('falling') ? '↓' : '→'}
                </span>
                <span style={{ ...subStyle, color: '#cbd5e1' }}>{currentData.pressure_trend}</span>
              </>
            )}
          </div>
          <div style={subStyle}>
            {pressure !== null && pressure > 30.1 ? 'High pressure — fair weather likely'
              : pressure !== null && pressure < 29.5 ? 'Low pressure — unsettled conditions possible'
              : 'Normal range'}
          </div>
        </div>

        {/* Card 4: UV Index */}
        <div style={cardStyle}>
          <span style={labelStyle}>UV Index</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ ...valueStyle, color: getUVColor(uvi) }}>{Math.round(uvi)}</span>
            <span style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: getUVColor(uvi),
              background: `${getUVColor(uvi)}20`,
              padding: '2px 8px',
              borderRadius: '4px'
            }}>
              {getUVLabel(uvi)}
            </span>
          </div>
          <div style={{ width: '100%', height: '6px', background: '#1e293b', borderRadius: '3px', overflow: 'hidden', marginTop: '0.25rem' }}>
            <div style={{
              width: `${Math.min(100, (uvi / 11) * 100)}%`,
              height: '100%',
              background: `linear-gradient(90deg, #22c55e, #eab308, #f97316, #ef4444, #9333ea)`,
              borderRadius: '3px',
              transition: 'width 0.5s ease'
            }} />
          </div>
          <div style={subStyle}>
            {uvi >= 8 ? 'Avoid midday sun. Use SPF 30+.' : uvi >= 6 ? 'Sun protection recommended.' : uvi >= 3 ? 'Seek shade near noon.' : 'No protection needed.'}
          </div>
        </div>

        {/* Card 5: Visibility */}
        <div style={cardStyle}>
          <span style={labelStyle}>Visibility</span>
          <div style={valueStyle}>
            {visibility !== null ? `${visibility.toFixed(1)} mi` : '--'}
          </div>
          <div style={subStyle}>
            {visibility !== null && visibility >= 10 ? 'Excellent visibility'
              : visibility !== null && visibility >= 5 ? 'Good visibility'
              : visibility !== null && visibility >= 2 ? 'Reduced visibility — drive carefully'
              : 'Poor visibility — hazardous travel'}
          </div>
          <div style={{ marginTop: '0.25rem' }}>
            <div style={{ width: '100%', height: '6px', background: '#1e293b', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{
                width: `${visibility !== null ? Math.min(100, (visibility / 10) * 100) : 0}%`,
                height: '100%',
                background: visibility !== null && visibility >= 10 ? '#22c55e' : visibility !== null && visibility >= 5 ? '#eab308' : '#ef4444',
                borderRadius: '3px'
              }} />
            </div>
          </div>
        </div>

        {/* Card 6: Air Quality Index */}
        <div style={cardStyle}>
          <span style={labelStyle}>Air Quality</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ ...valueStyle, color: getAQIColor(aqi) }}>{aqi}</span>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: getAQIColor(aqi),
              background: `${getAQIColor(aqi)}20`,
              padding: '2px 8px',
              borderRadius: '4px'
            }}>
              {getAQILabel(aqi)}
            </span>
          </div>
          <div style={{ width: '100%', height: '6px', background: '#1e293b', borderRadius: '3px', overflow: 'hidden', marginTop: '0.25rem' }}>
            <div style={{
              width: `${Math.min(100, (aqi / 300) * 100)}%`,
              height: '100%',
              background: `linear-gradient(90deg, #22c55e, #eab308, #f97316, #ef4444, #7e22ce)`,
              borderRadius: '3px'
            }} />
          </div>
          <div style={subStyle}>{getAQIAdvice(aqi)}</div>
        </div>

        {/* Card 7: Pollen */}
        <div style={cardStyle}>
          <span style={labelStyle}>Pollen Count</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ ...valueStyle, color: getPollenColor(totalPollen) }}>{totalPollen}</span>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: getPollenColor(totalPollen),
              background: `${getPollenColor(totalPollen)}20`,
              padding: '2px 8px',
              borderRadius: '4px'
            }}>
              {getPollenLabel(totalPollen)}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
            {[
              { label: 'Tree', val: pollenTree },
              { label: 'Grass', val: pollenGrass },
              { label: 'Ragweed', val: pollenRagweed }
            ].map(p => (
              <div key={p.label} style={{
                flex: 1,
                background: '#0f172a',
                borderRadius: '6px',
                padding: '0.35rem',
                textAlign: 'center',
                border: '1px solid #1e293b'
              }}>
                <div style={{ fontSize: '0.6rem', color: '#64748b', marginBottom: '2px' }}>{p.label}</div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: getPollenColor(p.val) }}>{p.val}</div>
              </div>
            ))}
          </div>
          <div style={subStyle}>
            {totalPollen >= 8 ? 'Severe allergy risk — stay indoors' : totalPollen >= 5 ? 'High allergy risk — take precautions' : totalPollen >= 3 ? 'Moderate — sensitive individuals beware' : 'Low allergy risk'}
          </div>
        </div>

        {/* Card 8: Precipitation */}
        <div style={cardStyle}>
          <span style={labelStyle}>Precipitation</span>
          <div style={valueStyle}>{Math.round(precipChance)}%</div>
          <div style={subStyle}>Chance of precipitation today</div>
          <div style={{ width: '100%', height: '6px', background: '#1e293b', borderRadius: '3px', overflow: 'hidden', marginTop: '0.25rem' }}>
            <div style={{
              width: `${Math.min(100, precipChance)}%`,
              height: '100%',
              background: precipChance > 60 ? '#3b82f6' : precipChance > 30 ? '#60a5fa' : '#94a3b8',
              borderRadius: '3px',
              transition: 'width 0.5s ease'
            }} />
          </div>
          <div style={subStyle}>
            Expected: {typeof precipToday === 'number' && precipToday > 0 ? `${precipToday.toFixed(2)} in` : 'None expected'}
          </div>
          <div style={subStyle}>
            {precipChance > 70 ? 'Umbrella recommended' : precipChance > 40 ? 'Chance of light showers' : precipChance > 15 ? 'Slight chance of rain' : 'Mostly dry'}
          </div>
        </div>

      </div>
    </div>
  );
};
export default WeatherLayoutSecondSectionT_02;