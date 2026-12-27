import React, { useCallback, useEffect, useRef, useState } from 'react';



const WeatherLayoutSixthSectionSe_06:  React.FC = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const coordsRef = useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.006 });

  const fetchAlerts = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/alerts?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data?.alerts) ? data.alerts : [];
      setAlerts(items);
    } catch (e: any) {
      setError(e?.message || 'Failed to load alerts');
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        fetchAlerts(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        fetchAlerts(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    const timeout = setTimeout(() => {
      if (loading) {
        setError('Request timed out — please retry.');
        setLoading(false);
      }
    }, 10000);
    return () => clearTimeout(timeout);
  }, [fetchAlerts]);

  const getSeverityColor = (severity: string): string => {
    const s = (severity || '').toLowerCase();
    if (s.includes('extreme') || s.includes('severe')) return '#dc2626';
    if (s.includes('moderate') || s.includes('warning')) return '#f59e0b';
    if (s.includes('minor') || s.includes('advisory') || s.includes('watch')) return '#3b82f6';
    return '#6b7280';
  };

  const getSeverityBg = (severity: string): string => {
    if (s.includes('extreme') || s.includes('severe')) return 'rgba(220,38,38,0.12)';
    if (s.includes('moderate') || s.includes('warning')) return 'rgba(245,158,11,0.12)';
    if (s.includes('minor') || s.includes('advisory') || s.includes('watch')) return 'rgba(59,130,246,0.12)';
    return 'rgba(107,114,128,0.10)';
  };

  const getAlertIcon = (event: string): React.ReactNode => {
    const e = (event || '').toLowerCase();
    if (e.includes('tornado')) return <CloudLightning size={22} />;
    if (e.includes('flood')) return <Droplets size={22} />;
    if (e.includes('wind')) return <Wind size={22} />;
    if (e.includes('fire')) return <Sun size={22} />;
    if (e.includes('snow') || e.includes('ice') || e.includes('blizzard')) return <Cloud size={22} />;
    if (e.includes('heat')) return <Sun size={22} />;
    if (e.includes('storm') || e.includes('thunder')) return <CloudLightning size={22} />;
    return <Cloud size={22} />;
  };

  const formatTimeRange = (start: any, end: any): string => {
    try {
      const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
      return `${s.toLocaleString('en-US', opts)} — ${e.toLocaleString('en-US', opts)}`;
    } catch {
      return 'Time range unavailable';
    }
  };

  if (loading) {
    return (
      <div style={{ width: '100%', padding: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#94a3b8', fontSize: '0.875rem' }}>
          <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
          Scanning for severe weather alerts...
        </div>
      </div>
    );
  }

  if (error && alerts.length === 0) {
    return (
      <div style={{ width: '100%', padding: '1rem' }}>
        <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '0.5rem', padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ color: '#ef4444', fontSize: '0.875rem' }}>{error}</span>
          <button onClick={() => fetchAlerts(coordsRef.current.lat, coordsRef.current.lon)} style={{ background: '#ef4444', color: '#fff', border: 'none', borderRadius: '0.375rem', padding: '0.375rem 0.75rem', cursor: 'pointer', fontSize: '0.8rem' }}>Retry</button>
        </div>
      </div>
    );
  }

  if (alerts.length === 0) {
    return (
      <div style={{ width: '100%', padding: '0.75rem 1rem' }}>
        <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: '0.5rem', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={18} style={{ color: '#22c55e' }} />
          <span style={{ color: '#22c55e', fontSize: '0.875rem', fontWeight: 500 }}>No active severe weather alerts for your area.</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
        <AlertTriangle size={20} style={{ color: '#f59e0b' }} />
        <span style={{ fontSize: '1rem', fontWeight: 700, color: '#f1f5f9' }}>
          Severe Weather Alerts ({alerts.length})
        </span>
      </div>

      {(Array.isArray(alerts) ? alerts : []).map((alert: any, idx: number) => {
        const severity = alert.severity || alert.event || 'Unknown';
        const event = alert.event || 'Weather Alert';
        const description = alert.description || 'No description available.';
        const areaDesc = alert.area_desc || alert.regions || '';
        const starts = alert.starts || alert.onset || alert.startTime;
        const ends = alert.ends || alert.onset || alert.endTime;
        const isExpanded = expandedIdx === idx;
        const accentColor = getSeverityColor(severity);
        const bgColor = getSeverityBg(severity);

        return (
          <div
            key={`${event}-${idx}`}
            style={{
              background: bgColor,
              border: `1px solid ${accentColor}44`,
              borderLeft: `4px solid ${accentColor}`,
              borderRadius: '0.5rem',
              overflow: 'visible',
              transition: 'all 0.2s ease'
            }}
          >
            <button
              onClick={() => setExpandedIdx(isExpanded ? null : idx)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                padding: '0.875rem 1rem',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                textAlign: 'left',
                color: 'inherit'
              }}
            >
              <div style={{ flexShrink: 0, marginTop: '0.125rem', color: accentColor }}>
                {getAlertIcon(event)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#f1f5f9' }}>
                    {event}
                  </span>
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    padding: '0.125rem 0.5rem',
                    borderRadius: '9999px',
                    background: `${accentColor}22`,
                    color: accentColor,
                    border: `1px solid ${accentColor}55`
                  }}>
                    {typeof severity === 'string' ? severity : 'Warning'}
                  </span>
                </div>
                {areaDesc && (
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.25rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {areaDesc}
                  </div>
                )}
                {starts && ends && (
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>
                    {formatTimeRange(starts, ends)}
                  </div>
                )}
              </div>
              <div style={{ flexShrink: 0, color: '#64748b', marginTop: '0.25rem' }}>
                {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </button>

            {isExpanded && (
              <div style={{ padding: '0 1rem 1rem 3.25rem' }}>
                <div style={{ borderTop: `1px solid ${accentColor}33`, paddingTop: '0.75rem' }}>
                  <p style={{ fontSize: '0.85rem', color: '#cbd5e1', lineHeight: 1.6, margin: 0 }}>
                    {description}
                  </p>
                  {alert.sender_name && (
                    <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#64748b' }}>
                      Source: {alert.sender_name}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
export default WeatherLayoutSixthSectionSe_06;