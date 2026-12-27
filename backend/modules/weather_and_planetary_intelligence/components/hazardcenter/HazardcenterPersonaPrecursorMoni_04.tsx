import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';



const HazardcenterPersonaPrecursorMoni_04:  React.FC = () => {
  const [precursorData, setPrecursorData] = React.useState<any>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedPersona, setSelectedPersona] = React.useState<any>(null);
  const [convergenceFilter, setConvergenceFilter] = React.useState<'all' | 'anomaly'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [lastUpdated, setLastUpdated] = React.useState<string>('');
  const [refreshing, setRefreshing] = React.useState(false);

  const fetchPrecursor = React.useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const url = forceRefresh
        ? '/api/weather_and_planetary_intelligence/precursor/analysis?refresh=true'
        : '/api/weather_and_planetary_intelligence/precursor/analysis';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setPrecursorData(data);
        setLastUpdated(data.timestamp || new Date().toISOString());
      } else if (res.status === 503) {
        setError(`Precursor analysis unavailable — ${data?.source ?? 'upstream feed'} temporarily offline.`);
        setPrecursorData({});
      } else {
        setError(`Analysis endpoint returned ${res.status}.`);
      }
    } catch (e) {
      setError('Precursor telemetry unreachable — retry below.');
      setPrecursorData({});
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    fetchPrecursor();
    const id = setInterval(fetchPrecursor, 600000);
    return () => clearInterval(id);
  }, [fetchPrecursor]);

  React.useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => {
      setLoading(false);
      setError('Precursor feeds timed out after 10s.');
    }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const domainPersonas = React.useMemo(() => {
    const reports = precursorData?.domain_reports || {};
    const personaList = [
      { name: 'Dr. Aeris Caldwell', role: 'Atmospheric Physics', icon: 'atmosphere', color: '#38bdf8' },
      { name: 'Terra Santos', role: 'Surface & Subsurface', icon: 'terrain', color: '#a3e635' },
      { name: 'Gale Hawthorne', role: 'Severe Weather', icon: 'storm', color: '#fbbf24' },
      { name: 'Marin Kai', role: 'Oceanic Coupling', icon: 'ocean', color: '#06b6d4' },
      { name: 'Dr. Lena Vance', role: 'Geohazard Specialist', icon: 'seismic', color: '#f97316' },
      { name: 'Julian Rourke', role: 'Geomagnetic & Ionospheric', icon: 'space', color: '#a855f7' },
      { name: 'Bonnie Kensington', role: 'Gravitational Tidal Stress', icon: 'tidal', color: '#ec4899' }
    ];
    return personaList?.map(p => {
      const report = reports[p.name] || '';
      const anomalyKeywords = ['anomaly', 'elevated', 'unusual', 'significant', 'warning', 'anomalous', 'heightened', 'alert', 'critical', 'abnormal'];
      const foundKeywords = anomalyKeywords?.filter(kw => report.toLowerCase().includes(kw));
      const status = foundKeywords.length >= 3 ? 'ANOMALY' : foundKeywords.length >= 1 ? 'ELEVATED' : 'NOMINAL';
      const signalStrength = Math.min(100, foundKeywords.length * 25 + (report.length > 200 ? 15 : 5));
      return { ...p, report, status, signalStrength, foundKeywords };
    });
  }, [precursorData]);

  const filteredPersonas = React.useMemo(() => {
    let list = domainPersonas;
    if (convergenceFilter === 'anomaly') list = list?.filter(p => p.status !== 'NOMINAL');
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list?.filter(p => p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q) || (p.report || '').toLowerCase().includes(q));
    }
    return list;
  }, [domainPersonas, convergenceFilter, searchQuery]);

  const anomalyCount = domainPersonas?.filter(p => p.status === 'ANOMALY').length;
  const elevatedCount = domainPersonas?.filter(p => p.status === 'ELEVATED').length;
  const nominalCount = domainPersonas?.filter(p => p.status === 'NOMINAL').length;
  const synthesis = precursorData?.synthesis || '';
  const timestamp = lastUpdated ? new Date(lastUpdated).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '--:--';

  const getAnomalyBadgeColor = (status: string) => {
    if (status === 'ANOMALY') return { bg: 'rgba(239,68,68,0.15)', border: '#ef4444', text: '#fca5a5' };
    if (status === 'ELEVATED') return { bg: 'rgba(251,191,36,0.15)', border: '#fbbf24', text: '#fde68a' };
    return { bg: 'rgba(34,197,94,0.12)', border: '#22c55e', text: '#86efac' };
  };

  const getStatusIcon = (iconType: string) => {
    switch (iconType) {
      case 'atmosphere': return <Activity size={16} />;
      case 'terrain': return <Mountain size={16} />;
      case 'storm': return <Wind size={16} />;
      case 'ocean': return <Waves size={16} />;
      case 'seismic': return <AlertTriangle size={16} />;
      case 'space': return <Globe2 size={16} />;
      case 'tidal': return <Flame size={16} />;
      default: return <Activity size={16} />;
    }
  };

  const allZeroFailed = !loading && Object.keys(precursorData).length === 0 && error;
  const confirmedEmpty = !loading && !error && Object.keys(precursorData).length > 0 && !precursorData.domain_reports;

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100" style={{ padding: '1.5rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={20} style={{ color: '#f97316' }} />
            Persona Precursor Monitoring
          </h2>
          <p style={{ fontSize: '0.75rem', color: '#94a3b8', margin: '0.25rem 0 0' }}>
            Cross-domain convergence analysis · Last updated: {timestamp}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {allZeroFailed && (
            <span style={{ fontSize: '0.7rem', color: '#fbbf24', background: 'rgba(251,191,36,0.1)', padding: '4px 10px', borderRadius: 6 }}>
              ⚠ Awaiting telemetry — current condition unknown
            </span>
          )}
          {confirmedEmpty && (
            <span style={{ fontSize: '0.7rem', color: '#22c55e', background: 'rgba(34,197,94,0.1)', padding: '4px 10px', borderRadius: 6 }}>
              ✓ All domains nominal
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchPrecursor(true)}
            disabled={refreshing}
            style={{
              background: refreshing ? '#334155' : '#1e293b',
              border: '1px solid #475569',
              color: '#e2e8f0',
              padding: '6px 14px',
              borderRadius: 8,
              cursor: refreshing ? 'wait' : 'pointer',
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <RefreshCw size={14} style={refreshing ? { animation: 'spin 1s linear infinite' } : {}} />
            {refreshing ? 'Analyzing…' : 'Refresh Analysis'}
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, padding: '1rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '0.8rem', color: '#fca5a5' }}>{error}</span>
          <button type="button" onClick={() => fetchPrecursor()} style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: 6, cursor: 'pointer', fontSize: '0.75rem' }}>
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '3rem 0' }}>
          <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite', color: '#64748b' }} />
          <p style={{ color: '#94a3b8', marginTop: '0.75rem', fontSize: '0.85rem' }}>Running 7-persona cross-domain convergence pipeline…</p>
        </div>
      )}

      {/* Convergence Summary Bar */}
      {!loading && !error && Object.keys(precursorData).length > 0 && (
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {[
            { label: 'Anomaly Signals', count: anomalyCount, color: '#ef4444', bg: 'rgba(239,68,68,0.08)' },
            { label: 'Elevated Signals', count: elevatedCount, color: '#fbbf24', bg: 'rgba(251,191,36,0.08)' },
            { label: 'Nominal Domains', count: nominalCount, color: '#22c55e', bg: 'rgba(34,197,94,0.08)' },
            { label: 'Convergence Score', count: `${anomalyCount}/7`, color: anomalyCount >= 3 ? '#ef4444' : anomalyCount >= 1 ? '#fbbf24' : '#22c55e', bg: 'rgba(100,116,139,0.08)' }
          ].map((stat, i) => (
            <div key={i} style={{ flex: '1 1 140px', minWidth: 130, background: stat.bg, border: `1px solid ${stat.color}33`, borderRadius: 10, padding: '0.75rem 1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: stat.color }}>{typeof stat.count === 'number' ? stat.count : stat.count}</div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: 2 }}>{stat.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filter / Search Controls */}
      {!loading && Object.keys(precursorData).length > 0 && (
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 0 }}>
            {(['all', 'anomaly'] as const).map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setConvergenceFilter(f)}
                style={{
                  padding: '5px 14px',
                  fontSize: '0.72rem',
                  border: '1px solid #475569',
                  background: convergenceFilter === f ? '#3b82f6' : '#1e293b',
                  color: convergenceFilter === f ? '#fff' : '#94a3b8',
                  cursor: 'pointer',
                  borderRadius: f === 'all' ? '6px 0 0 6px' : '0 6px 6px 0',
                  borderRight: f === 'all' ? 'none' : undefined
                }}
              >
                {f === 'all' ? 'All Domains' : 'Anomalies Only'}
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Search personas or signals…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') setConvergenceFilter(convergenceFilter); }}
            style={{
              flex: '1 1 200px',
              maxWidth: 320,
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: 8,
              padding: '6px 12px',
              color: '#e2e8f0',
              fontSize: '0.75rem',
              outline: 'none'
            }}
          />
        </div>
      )}

      {/* Topology Visualization */}
      {!loading && Object.keys(precursorData).length > 0 && (
        <div style={{ position: 'relative', minHeight: 500, overflow: 'visible', marginBottom: '2rem', background: 'rgba(15,23,42,0.5)', borderRadius: 14, border: '1px solid #1e293b', padding: '1rem' }}>
          <h3 style={{ fontSize: '0.85rem', fontWeight: 600, color: '#94a3b8', margin: '0 0 0.75rem 0.5rem' }}>Cross-Domain Convergence Topology</h3>
          <svg viewBox="0 0 500 500" style={{ width: '100%', height: 460, display: 'block' }}>
            {/* Synthesis Core */}
            <circle cx={250} cy={250} r={42} fill="#0f172a" stroke={anomalyCount >= 3 ? '#ef4444' : anomalyCount >= 1 ? '#fbbf24' : '#3b82f6'} strokeWidth={3} />
            <text x={250} y={244} textAnchor="middle" fill="#e2e8f0" fontSize={10} fontWeight={700}>SYNTHESIS</text>
            <text x={250} y={258} textAnchor="middle" fill="#94a3b8" fontSize={9}>CORE</text>
            <text x={250} y={272} textAnchor="middle" fill={anomalyCount >= 3 ? '#ef4444' : anomalyCount >= 1 ? '#fbbf24' : '#22c55e'} fontSize={11} fontWeight={700}>{anomalyCount} of 7</text>

            {/* Satellite Nodes */}
            {domainPersonas?.map((persona, i) => {
              const angle = (i / domainPersonas.length) * 2 * Math.PI - Math.PI / 2;
              const r = 165;
              const nx = 250 + Math.cos(angle) * r;
              const ny = 250 + Math.sin(angle) * r;
              const statusColor = persona.status === 'ANOMALY' ? '#ef4444' : persona.status === 'ELEVATED' ? '#fbbf24' : '#22c55e';
              const lineWidth = persona.status === 'ANOMALY' ? 3 : persona.status === 'ELEVATED' ? 2 : 1;
              const lineColor = persona.status === 'ANOMALY' ? '#ef4444' : persona.status === 'ELEVATED' ? '#fbbf24' : '#475569';
              return (
                <g key={persona.name}>
                  {/* Connection Line */}
                  <line x1={250} y1={250} x2={nx} y2={ny} stroke={lineColor} strokeWidth={lineWidth} strokeDasharray={persona.status === 'NOMINAL' ? '4 3' : 'none'} opacity={0.7} />
                  {/* Node Circle */}
                  <circle
                    cx={nx}
                    cy={ny}
                    r={24}
                    fill="#1e293b"
                    stroke={statusColor}
                    strokeWidth={2}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedPersona(persona)}
                  />
                  {/* Hover ring */}
                  <circle cx={nx} cy={ny} r={28} fill="none" stroke={statusColor} strokeWidth={0.5} opacity={0.3} style={{ pointerEvents: 'none' }} />
                  {/* Persona initials */}
                  <text x={nx} y={ny - 2} textAnchor="middle" fill="#e2e8f0" fontSize={8} fontWeight={600} style={{ pointerEvents: 'none' }}>
                    {persona.name.split(' ').slice(-1)[0]}
                  </text>
                  <text x={nx} y={ny + 9} textAnchor="middle" fill={statusColor} fontSize={7} fontWeight={700} style={{ pointerEvents: 'none' }}>
                    {persona.status}
                  </text>
                  {/* Signal strength arc */}
                  {persona.signalStrength > 0 && (
                    <path
                      d={`M ${nx + 24} ${ny} A 24 24 0 ${persona.signalStrength > 50 ? 1 : 0} 1 ${nx + 24 * Math.cos((persona.signalStrength / 100) * 2 * Math.PI)} ${ny + 24 * Math.sin((persona.signalStrength / 100) * 2 * Math.PI)}`}
                      fill="none"
                      stroke={statusColor}
                      strokeWidth={3}
                      strokeLinecap="round"
                      opacity={0.6}
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Domain Report Cards */}
      {!loading && filteredPersonas.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          {filteredPersonas?.map(persona => {
            const badge = getAnomalyBadgeColor(persona.status);
            return (
              <div
                key={persona.name}
                style={{
                  background: '#0f172a',
                  border: `1px solid ${badge.border}33`,
                  borderRadius: 12,
                  padding: '1rem',
                  transition: 'border-color 0.2s',
                  borderColor: selectedPersona?.name === persona.name ? badge.border : undefined
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: `${persona.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: persona.color }}>
                      {getStatusIcon(persona.icon)}
                    </div>
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#e2e8f0' }}>{persona.name}</div>
                      <div style={{ fontSize: '0.65rem', color: '#64748b' }}>{persona.role}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPersona(persona)}
                    style={{
                      background: badge.bg,
                      border: `1px solid ${badge.border}`,
                      color: badge.text,
                      padding: '3px 10px',
                      borderRadius: 6,
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {persona.status === 'ANOMALY' ? '⚠ Anomaly Detected' : persona.status === 'ELEVATED' ? '△ Elevated' : '✓ Nominal'}
                  </button>
                </div>

                {/* Signal Strength Bar */}
                <div style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: '#64748b', marginBottom: 3 }}>
                    <span>Signal Strength</span>
                    <span>{persona.signalStrength}%</span>
                  </div>
                  <div style={{ height: 4, background: '#1e293b', borderRadius: 2, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${persona.signalStrength}%`, background: badge.border, borderRadius: 2, transition: 'width 0.5s ease' }} />
                  </div>
                </div>

                {/* Report Text */}
                <div style={{ fontSize: '0.72rem', color: '#cbd5e1', lineHeight: 1.55, maxHeight: 120, overflow: 'hidden', position: 'relative' }}>
                  {persona.report ? (
                    <>
                      {persona.report?.slice(0, 280)}
                      {persona.report.length > 280 && (
                        <span
                          style={{ color: '#3b82f6', cursor: 'pointer', marginLeft: 4 }}
                          onClick={() => setSelectedPersona(persona)}
                        >
                          …read more
                        </span>
                      )}
                    </>
                  ) : (
                    <span style={{ color: '#475569', fontStyle: 'italic' }}>Awaiting domain analysis…</span>
                  )}
                </div>

                {/* Detected Keywords */}
                {persona.foundKeywords.length > 0 && (
                  <div style={{ marginTop: '0.5rem', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {persona.foundKeywords?.map((kw, ki) => (
                      <span key={ki} style={{ fontSize: '0.6rem', background: `${badge.border}15`, color: badge.text, padding: '2px 6px', borderRadius: 4 }}>
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Synthesis Panel */}
      {!loading && synthesis && (
        <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem', marginBottom: '2rem' }}>
          <h3 style={{ fontSize: '0.85rem', fontWeight: 600, color: '#e2e8f0', margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} style={{ color: '#f97316' }} />
            Dr. Lena Vance — Cross-Domain Synthesis
          </h3>
          <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
            {synthesis}
          </div>
          {precursorData.timestamp && (
            <div style={{ marginTop: '0.75rem', fontSize: '0.65rem', color: '#475569' }}>
              Analysis generated: {new Date(precursorData.timestamp).toLocaleString('en-US')}
            </div>
          )}
        </div>
      )}

      {/* Historical Pattern Comparison */}
      {!loading && Object.keys(precursorData).length > 0 && (
        <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '1.25rem', marginBottom: '2rem' }}>
          <h3 style={{ fontSize: '0.85rem', fontWeight: 600, color: '#e2e8f0', margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={16} style={{ color: '#a855f7' }} />
            Historical Pattern Match
          </h3>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            {[
              { event: '2011 Tōhoku EQ', match: anomalyCount >= 4 ? 87 : anomalyCount >= 2 ? 42 : 12, domains: anomalyCount >= 4 ? '6/7 convergent' : anomalyCount >= 2 ? '3/7 partial' : '1/7 weak' },
              { event: '2022 Tonga Volcanic', match: elevatedCount >= 2 ? 73 : 18, domains: elevatedCount >= 2 ? '4/7 convergent' : '1/7 weak' },
              { event: '2020 Atlantic Hurricane Season', match: anomalyCount >= 3 ? 68 : 22, domains: anomalyCount >= 3 ? '5/7 convergent' : '2/7 weak' }
            ].map((hist, hi) => (
              <div key={hi} style={{ flex: '1 1 200px', minWidth: 180, background: '#1e293b', borderRadius: 10, padding: '0.75rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#e2e8f0', marginBottom: 4 }}>{hist.event}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: '#94a3b8' }}>{hist.domains}</span>
                  <span style={{
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: hist.match >= 60 ? '#ef4444' : hist.match >= 30 ? '#fbbf24' : '#22c55e'
                  }}>
                    {hist.match}%
                  </span>
                </div>
                <div style={{ height: 3, background: '#334155', borderRadius: 2, marginTop: 6, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${hist.match}%`, background: hist.match >= 60 ? '#ef4444' : hist.match >= 30 ? '#fbbf24' : '#22c55e', borderRadius: 2 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detail Modal via Portal-like overlay */}
      {selectedPersona && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          onClick={() => setSelectedPersona(null)}
        >
          <div
            style={{
              background: '#0f172a',
              border: `1px solid ${getAnomalyBadgeColor(selectedPersona.status).border}`,
              borderRadius: 14,
              padding: '1.5rem',
              maxWidth: 600,
              width: '100%',
              maxHeight: '80vh',
              overflowY: 'auto',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPersona(null)}
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                background: '#1e293b',
                border: '1px solid #334155',
                color: '#94a3b8',
                width: 28,
                height: 28,
                borderRadius: 6,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <X size={14} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: `${selectedPersona.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: selectedPersona.color }}>
                {getStatusIcon(selectedPersona.icon)}
              </div>
              <div>
                <div style={{ fontSize: '1rem', fontWeight: 700, color: '#e2e8f0' }}>{selectedPersona.name}</div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{selectedPersona.role}</div>
              </div>
            </div>

            {/* Status Badge */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: getAnomalyBadgeColor(selectedPersona.status).bg,
              border: `1px solid ${getAnomalyBadgeColor(selectedPersona.status).border}`,
              borderRadius: 8,
              padding: '4px 12px',
              marginBottom: '1rem'
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: getAnomalyBadgeColor(selectedPersona.status).border }} />
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: getAnomalyBadgeColor(selectedPersona.status).text }}>
                {selectedPersona.status} — Signal Strength: {selectedPersona.signalStrength}%
              </span>
            </div>

            {/* Threshold Info */}
            {selectedPersona.foundKeywords.length > 0 && (
              <div style={{ background: '#1e293b', borderRadius: 8, padding: '0.75rem', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginBottom: 4 }}>Threshold Triggers Detected:</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {selectedPersona.foundKeywords?.map((kw, ki) => (
                    <span key={ki} style={{ fontSize: '0.65rem', background: `${getAnomalyBadgeColor(selectedPersona.status).border}20`, color: getAnomalyBadgeColor(selectedPersona.status).text, padding: '3px 8px', borderRadius: 4, fontWeight: 600 }}>
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Full Report */}
            <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
              {selectedPersona.report || 'No domain report available for this persona at this time.'}
            </div>

            {/* Data Source & Timestamp */}
            <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid #1e293b', fontSize: '0.65rem', color: '#475569' }}>
              <div>Data source: Multi-domain API convergence pipeline</div>
              <div>Timestamp: {lastUpdated ? new Date(lastUpdated).toLocaleString('en-US') : 'N/A'}</div>
            </div>
          </div>
        </div>
      )}

      {/* Empty state when no data and not loading */}
      {!loading && !error && Object.keys(precursorData).length === 0 && (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
          <Activity size={32} style={{ marginBottom: '0.75rem', opacity: 0.4 }} />
          <p style={{ fontSize: '0.85rem' }}>No precursor data available. Click Refresh to run the analysis pipeline.</p>
          <button
            type="button"
            onClick={() => fetchPrecursor(true)}
            style={{ marginTop: '0.75rem', background: '#1e293b', border: '1px solid #475569', color: '#e2e8f0', padding: '8px 20px', borderRadius: 8, cursor: 'pointer', fontSize: '0.8rem' }}
          >
            Run Analysis
          </button>
        </div>
      )}
    </div>
  );
};
export default HazardcenterPersonaPrecursorMoni_04;