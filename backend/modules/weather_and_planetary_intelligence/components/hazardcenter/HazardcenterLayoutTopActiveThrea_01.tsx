import React, { useCallback, useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';



const HazardcenterLayoutTopActiveThrea_01:  React.FC = () => {
  const [hazardData, setHazardData] = React.useState<any>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedHazard, setSelectedHazard] = React.useState<any>(null);

  const fetchHazards = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      const data = res.ok ? await res.json() : {};
      setHazardData(data);
      if (res.status === 503) {
        setError(`Live data temporarily unavailable from ${data.source ?? 'upstream feed'}`);
      }
    } catch {
      setHazardData({});
      setError('Hazard telemetry unreachable — retry below.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchHazards();
    const id = setInterval(fetchHazards, 300000);
    return () => clearInterval(id);
  }, [fetchHazards]);

  React.useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => {
      setLoading(false);
      setError('Hazard feeds timed out after 10s.');
    }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const allFailed = error && !hazardData?.earthquake_count && !hazardData?.storm_count && !hazardData?.fire_count && !hazardData?.flood_count && !hazardData?.volcano_count;

  const severityColor = (count: number | undefined, threshold: number): string => {
    const c = typeof count === 'number' ? count : 0;
    if (c >= threshold * 2) return '#ef4444';
    if (c >= threshold) return '#f97316';
    if (c > 0) return '#eab308';
    return '#64748b';
  };

  const statCards: Array<{
    key: string;
    label: string;
    sublabel: string;
    icon: React.ReactNode;
    count: number;
    color: string;
    items: any[];
  }> = [
    {
      key: 'quakes',
      label: 'Earthquakes',
      sublabel: '7-Day M2.5+',
      icon: <Activity size={22} />,
      count: hazardData?.earthquake_count ?? 0,
      color: severityColor(hazardData?.earthquake_count, 50),
      items: Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : [],
    },
    {
      key: 'volcanoes',
      label: 'Volcanic Alerts',
      sublabel: 'Active Warnings',
      icon: <Mountain size={22} />,
      count: hazardData?.volcano_count ?? 0,
      color: severityColor(hazardData?.volcano_count, 3),
      items: Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : [],
    },
    {
      key: 'storms',
      label: 'Tropical Storms',
      sublabel: 'Worldwide Active',
      icon: <Waves size={22} />,
      count: hazardData?.storm_count ?? 0,
      color: severityColor(hazardData?.storm_count, 2),
      items: Array.isArray(hazardData?.storms) ? hazardData.storms : [],
    },
    {
      key: 'fires',
      label: 'Wildfires',
      sublabel: 'VIIRS Detections',
      icon: <Flame size={22} />,
      count: hazardData?.fire_count ?? 0,
      color: severityColor(hazardData?.fire_count, 100),
      items: Array.isArray(hazardData?.fires) ? hazardData.fires : [],
    },
    {
      key: 'floods',
      label: 'Flood Events',
      sublabel: 'GDACS Active',
      icon: <Waves size={22} />,
      count: hazardData?.flood_count ?? 0,
      color: severityColor(hazardData?.flood_count, 5),
      items: Array.isArray(hazardData?.floods) ? hazardData.floods : [],
    },
  ];

  const highestSeverity = statCards?.reduce((max, card) => {
    if (card.count > max.count) return card;
    return max;
  }, statCards[0]);

  return (
    <div className="w-full" style={{ padding: '1.5rem 1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <AlertTriangle size={26} style={{ color: allFailed ? '#f59e0b' : highestSeverity.count > 0 ? '#ef4444' : '#22c55e' }} />
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0, letterSpacing: '-0.02em' }}>Active Threat Summary</h2>
            <p style={{ fontSize: '0.78rem', color: '#94a3b8', margin: 0 }}>
              {allFailed
                ? 'Awaiting telemetry — current condition unknown'
                : loading
                  ? 'Scanning global hazard feeds…'
                  : `Highest severity: ${highestSeverity.label} (${highestSeverity.count})`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchHazards}
          disabled={loading}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 8,
            background: loading ? '#1e293b' : '#0f172a', border: '1px solid #334155',
            color: '#94a3b8', fontSize: 12, cursor: loading ? 'wait' : 'pointer',
          }}
        >
          <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div style={{
          background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
          borderRadius: 10, padding: '10px 16px', marginBottom: '1rem',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <span style={{ color: '#fca5a5', fontSize: 13 }}>{error}</span>
          <button type="button" onClick={fetchHazards} style={{
            padding: '4px 12px', borderRadius: 6, background: '#dc2626', color: '#fff',
            border: 'none', fontSize: 12, cursor: 'pointer', fontWeight: 600,
          }}>
            Retry
          </button>
        </div>
      )}

      {/* Stat Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
        {statCards?.map(card => (
          <div
            key={card.key}
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              border: `1px solid ${card.count > 0 ? card.color + '40' : '#1e293b'}`,
              borderRadius: 12, padding: '1rem 1.15rem', position: 'relative', overflow: 'hidden',
            }}
          >
            {/* Accent bar */}
            <div style={{
              position: 'absolute', top: 0, left: 0, width: 4, height: '100%',
              background: card.count > 0 ? card.color : '#334155', borderRadius: '12px 0 0 12px',
            }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                  {card.label}
                </div>
                <div style={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1, color: card.count > 0 ? card.color : '#64748b' }}>
                  {loading ? '—' : card.count}
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{card.sublabel}</div>
              </div>
              <div style={{
                width: 44, height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: card.count > 0 ? card.color + '18' : '#1e293b',
                color: card.count > 0 ? card.color : '#475569',
              }}>
                {card.icon}
              </div>
            </div>
            {/* Severity badge */}
            {card.count > 0 && (
              <div style={{
                marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                background: card.color + '20', color: card.color,
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: card.color, display: 'inline-block' }} />
                ACTIVE
              </div>
            )}
            {card.count === 0 && !loading && !allFailed && (
              <div style={{
                marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                background: '#22c55e15', color: '#22c55e',
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                No active events
              </div>
            )}
            {allFailed && (
              <div style={{
                marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 600,
                background: '#f59e0b15', color: '#f59e0b',
              }}>
                Sensor offline
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Highest Severity Highlight Strip */}
      {!loading && !allFailed && highestSeverity.count > 0 && (
        <div style={{
          background: 'linear-gradient(90deg, ' + highestSeverity.color + '15 0%, transparent 100%)',
          border: `1px solid ${highestSeverity.color}30`,
          borderRadius: 10, padding: '12px 16px', marginBottom: '1.25rem',
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: highestSeverity.color + '25', color: highestSeverity.color,
          }}>
            {highestSeverity.icon}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: highestSeverity.color }}>
              Highest Severity: {highestSeverity.label}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              {highestSeverity.count} active {highestSeverity.key === 'quakes' ? 'events' : highestSeverity.key === 'fires' ? 'detections' : 'systems'} detected across global monitoring feeds
            </div>
          </div>
          {/* Show top event as drill-down */}
          {(Array.isArray(highestSeverity.items) && highestSeverity.items.length > 0) && (
            <button
              type="button"
              onClick={() => setSelectedHazard(highestSeverity.items[0])}
              style={{
                padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                background: highestSeverity.color + '20', color: highestSeverity.color,
                border: `1px solid ${highestSeverity.color}40`, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
              }}
            >
              <MapPin size={13} />
              View Top Event
            </button>
          )}
        </div>
      )}

      {/* Quick-glance recent events row */}
      {!loading && !allFailed && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Recent Quakes */}
          {(Array.isArray(hazardData?.earthquakes) && hazardData.earthquakes.length > 0) && (
            <div style={{ flex: '1 1 320px', minWidth: 300, background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#f97316', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Activity size={14} /> Recent Earthquakes
              </div>
              {hazardData.earthquakes?.slice(0, 5).map((eq: any, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedHazard(eq)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    width: '100%', padding: '6px 8px', marginBottom: 4, borderRadius: 6,
                    background: '#1e293b', border: 'none', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
                    <span style={{
                      fontWeight: 800, fontSize: 14, minWidth: 36, textAlign: 'center',
                      color: eq.magnitude >= 5 ? '#ef4444' : eq.magnitude >= 4 ? '#f97316' : '#eab308',
                    }}>
                      {typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}
                    </span>
                    <span style={{ fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {eq.place || 'Unknown location'}
                    </span>
                  </div>
                  <span style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap', marginLeft: 8 }}>
                    {eq.time_str || ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Active Volcanoes */}
          {(Array.isArray(hazardData?.volcanoes) && hazardData.volcanoes?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').length > 0) && (
            <div style={{ flex: '1 1 320px', minWidth: 300, background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#a855f7', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Mountain size={14} /> Active Volcanic Alerts
              </div>
              {hazardData.volcanoes
                .filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background')
                .slice(0, 5)
                .map((v: any, i: number) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedHazard(v)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      width: '100%', padding: '6px 8px', marginBottom: 4, borderRadius: 6,
                      background: '#1e293b', border: 'none', cursor: 'pointer', textAlign: 'left',
                    }}
                  >
                    <span style={{ fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.name || 'Unknown'}
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                      background: v.alert_level === 'warning' ? '#ef444420' : '#f9731620',
                      color: v.alert_level === 'warning' ? '#ef4444' : '#f97316',
                    }}>
                      {v.alert_level.toUpperCase()}
                    </span>
                  </button>
                ))}
            </div>
          )}

          {/* Active Storms */}
          {(Array.isArray(hazardData?.storms) && hazardData.storms.length > 0) && (
            <div style={{ flex: '1 1 320px', minWidth: 300, background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#06b6d4', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Wind size={14} /> Active Tropical Systems
              </div>
              {hazardData.storms?.slice(0, 5).map((s: any, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedHazard(s)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    width: '100%', padding: '6px 8px', marginBottom: 4, borderRadius: 6,
                    background: '#1e293b', border: 'none', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.name || 'Unnamed System'}
                  </span>
                  <span style={{ fontSize: 10, color: '#06b6d4', fontWeight: 600 }}>
                    {s.category || s.type || 'Tropical'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Flood Warnings */}
          {(Array.isArray(hazardData?.floods) && hazardData.floods.length > 0) && (
            <div style={{ flex: '1 1 320px', minWidth: 300, background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#3b82f6', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Globe2 size={14} /> Flood Warnings
              </div>
              {hazardData.floods?.slice(0, 5).map((f: any, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedHazard(f)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    width: '100%', padding: '6px 8px', marginBottom: 4, borderRadius: 6,
                    background: '#1e293b', border: 'none', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {f.name || 'Flood Event'}
                  </span>
                  <span style={{ fontSize: 10, color: '#3b82f6', fontWeight: 600 }}>
                    {f.severity || 'Warning'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Wildfire Hotspots */}
          {(Array.isArray(hazardData?.fires) && hazardData.fires.length > 0) && (
            <div style={{ flex: '1 1 320px', minWidth: 300, background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fb923c', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Flame size={14} /> Wildfire Hotspots
              </div>
              {hazardData.fires?.slice(0, 5).map((f: any, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedHazard(f)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    width: '100%', padding: '6px 8px', marginBottom: 4, borderRadius: 6,
                    background: '#1e293b', border: 'none', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {typeof f.lat === 'number' && typeof f.lon === 'number'
                      ? `${f.lat.toFixed(2)}°, ${f.lon.toFixed(2)}°`
                      : 'Location pending'}
                  </span>
                  <span style={{ fontSize: 10, color: '#fb923c', fontWeight: 600 }}>
                    {f.brightness ? `${Math.round(f.brightness)}K` : 'Detected'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Detail Panel Modal */}
      {selectedHazard && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 9999, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          }}
          onClick={() => setSelectedHazard(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0f172a', border: '1px solid #334155', borderRadius: 14,
              padding: '1.5rem', maxWidth: 480, width: '90%', maxHeight: '80vh', overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Hazard Detail</h3>
              <button
                type="button"
                onClick={() => setSelectedHazard(null)}
                style={{
                  width: 28, height: 28, borderRadius: 6, border: '1px solid #334155',
                  background: '#1e293b', color: '#94a3b8', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <X size={14} />
              </button>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              {selectedHazard.magnitude !== undefined && (
                <DetailRow label="Magnitude" value={typeof selectedHazard.magnitude === 'number' ? selectedHazard.magnitude.toFixed(1) : 'N/A'} />
              )}
              {selectedHazard.depth_km !== undefined && (
                <DetailRow label="Depth" value={typeof selectedHazard.depth_km === 'number' ? `${selectedHazard.depth_km.toFixed(1)} km` : 'N/A'} />
              )}
              {selectedHazard.place && <DetailRow label="Location" value={selectedHazard.place} />}
              {selectedHazard.name && <DetailRow label="Name" value={selectedHazard.name} />}
              {selectedHazard.alert_level && <DetailRow label="Alert Level" value={String(selectedHazard.alert_level).toUpperCase()} />}
              {selectedHazard.category && <DetailRow label="Category" value={selectedHazard.category} />}
              {selectedHazard.severity && <DetailRow label="Severity" value={selectedHazard.severity} />}
              {selectedHazard.time_str && <DetailRow label="Time" value={selectedHazard.time_str} />}
              {selectedHazard.date && <DetailRow label="Date" value={selectedHazard.date} />}
              {typeof selectedHazard.lat === 'number' && typeof selectedHazard.lon === 'number' && (
                <DetailRow label="Coordinates" value={`${selectedHazard.lat.toFixed(4)}, ${selectedHazard.lon.toFixed(4)}`} />
              )}
              {selectedHazard.brightness !== undefined && (
                <DetailRow label="Brightness" value={typeof selectedHazard.brightness === 'number' ? `${Math.round(selectedHazard.brightness)} K` : 'N/A'} />
              )}
              {selectedHazard.acq_date && <DetailRow label="Acquisition Date" value={selectedHazard.acq_date} />}
              {selectedHazard.type && <DetailRow label="Type" value={selectedHazard.type} />}
              <DetailRow label="Data Source" value={selectedHazard.source || 'USGS / GDACS / NHC / FIRMS'} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const DetailRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #1e293b' }}>
    <span style={{ fontSize: 12, color: '#64748b' }}>{label}</span>
    <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 600, textAlign: 'right', maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
  </div>
);
export default HazardcenterLayoutTopActiveThrea_01;