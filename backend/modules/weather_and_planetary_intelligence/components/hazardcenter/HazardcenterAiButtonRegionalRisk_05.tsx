import React, { useCallback, useEffect, useMemo, useState } from 'react';



const HazardcenterAiButtonRegionalRisk_05:  React.FC = () => {
  const [generating, setGenerating] = React.useState(false);
  const [narrative, setNarrative] = React.useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = React.useState<string>('Global');
  const [error, setError] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<string | null>(null);
  const [showDetail, setShowDetail] = React.useState(false);

  const regions = React.useMemo(() => [
    'Global',
    'North America',
    'Europe',
    'East Asia',
    'South Asia',
    'Southeast Asia',
    'Pacific Ring of Fire',
    'South America',
    'Africa',
    'Middle East',
    'Oceania',
    'Arctic'
  ], []);

  const fetchRegionalRisk = React.useCallback(async (region: string) => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/hazards/regional-risk?region=${encodeURIComponent(region)}`);
      if (!res.ok) {
        const body = res.status === 503 ? await res.json().catch(() => ({})) : {};
        throw new Error(body.detail || `Server responded ${res.status}`);
      }
      const data = await res.json();
      setNarrative(data.narrative || 'No narrative generated.');
      setLastUpdated(data.timestamp || new Date().toISOString());
    } catch (e: any) {
      setError(e?.message || 'Regional risk generation failed.');
      setNarrative(null);
    } finally {
      setGenerating(false);
    }
  }, []);

  React.useEffect(() => {
    if (!generating) return;
    const t = setTimeout(() => {
      setGenerating(false);
      setError('Regional risk analysis timed out after 15s.');
    }, 15000);
    return () => clearTimeout(t);
  }, [generating]);

  const handleGenerate = () => {
    fetchRegionalRisk(selectedRegion);
  };

  const stripMarkdownLocal = (text: string): string => {
    if (!text) return '';
    let cleaned = text;
    cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*(.*?)\*/g, '$1');
    cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
    cleaned = cleaned.replace(/`([^`]+)`/g, '$1');
    return cleaned.trim();
  };

  const displayNarrative = narrative ? stripMarkdownLocal(narrative) : null;

  const formatTimestamp = (ts: string | null): string => {
    if (!ts) return '--';
    try {
      const d = new Date(ts);
      return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return ts;
    }
  };

  return (
    <div className="w-full" style={{ position: 'relative' }}>
      {/* Region Selector + Generate Button */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
        <select
          value={selectedRegion}
          onChange={(e) => setSelectedRegion(e.target.value)}
          disabled={generating}
          style={{
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: 8,
            color: '#e2e8f0',
            padding: '8px 12px',
            fontSize: 13,
            minWidth: 180,
            cursor: 'pointer'
          }}
        >
          {(Array.isArray(regions) ? regions : []).map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: generating ? '#334155' : 'linear-gradient(135deg, #dc2626, #ea580c)',
            border: 'none',
            borderRadius: 8,
            color: '#fff',
            padding: '10px 20px',
            fontSize: 13,
            fontWeight: 600,
            cursor: generating ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
            opacity: generating ? 0.7 : 1
          }}
        >
          {generating ? (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: 'spin 1s linear infinite' }}>
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
              Analyzing...
            </>
          ) : (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
              Regional Risk Narrative
            </>
          )}
        </button>

        {lastUpdated && !generating && (
          <span style={{ fontSize: 11, color: '#64748b' }}>
            Last updated: {formatTimestamp(lastUpdated)}
          </span>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div style={{
          background: 'rgba(239,68,68,0.1)',
          border: '1px solid rgba(239,68,68,0.3)',
          borderRadius: 8,
          padding: '12px 16px',
          marginBottom: '1rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span style={{ color: '#fca5a5', fontSize: 13 }}>{error}</span>
          <button
            type="button"
            onClick={handleGenerate}
            style={{
              background: '#dc2626',
              border: 'none',
              borderRadius: 6,
              color: '#fff',
              padding: '6px 14px',
              fontSize: 12,
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {generating && (
        <div style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 12,
          padding: '24px',
          minHeight: 200
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #dc2626, #ea580c)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" style={{ animation: 'spin 1s linear infinite' }}>
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
            </div>
            <div>
              <div style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 600 }}>
                Generating 7-Day Risk Assessment for {selectedRegion}
              </div>
              <div style={{ color: '#64748b', fontSize: 12, marginTop: 2 }}>
                Cross-referencing seismic, volcanic, storm, wildfire, and flood telemetry across all active feeds...
              </div>
            </div>
          </div>
          {[...Array(4)].map((_, i) => (
            <div key={i} style={{
              height: 14,
              background: '#1e293b',
              borderRadius: 6,
              marginBottom: 10,
              width: `${85 - i * 12}%`,
              animation: 'pulse 1.5s ease-in-out infinite',
              animationDelay: `${i * 0.15}s`
            }} />
          ))}
        </div>
      )}

      {/* Narrative Display */}
      {!generating && displayNarrative && (
        <div style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 12,
          overflow: 'hidden'
        }}>
          {/* Header Bar */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(220,38,38,0.15), rgba(234,88,12,0.1))',
            borderBottom: '1px solid #1e293b',
            padding: '14px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #dc2626, #ea580c)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </div>
              <div>
                <div style={{ color: '#f8fafc', fontSize: 14, fontWeight: 700 }}>
                  7-Day Regional Risk — {selectedRegion}
                </div>
                <div style={{ color: '#94a3b8', fontSize: 11 }}>
                  AI-generated multi-hazard convergence assessment
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDetail(prev => !prev)}
              style={{
                background: showDetail ? '#1e293b' : 'transparent',
                border: '1px solid #334155',
                borderRadius: 6,
                color: '#94a3b8',
                padding: '5px 12px',
                fontSize: 11,
                cursor: 'pointer'
              }}
            >
              {showDetail ? 'Hide Details' : 'Show Details'}
            </button>
          </div>

          {/* Narrative Body */}
          <div style={{ padding: '20px' }}>
            <div style={{
              color: '#cbd5e1',
              fontSize: 13,
              lineHeight: 1.75,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}>
              {displayNarrative}
            </div>
          </div>

          {/* Detail Panel — drill-down with raw metrics */}
          {showDetail && (
            <div style={{
              borderTop: '1px solid #1e293b',
              padding: '16px 20px',
              background: 'rgba(15,23,42,0.6)'
            }}>
              <div style={{ color: '#94a3b8', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>
                Source & Methodology
              </div>
              <div style={{ color: '#64748b', fontSize: 11, lineHeight: 1.6 }}>
                This assessment synthesizes real-time hazard telemetry from USGS seismic feed (M2.5+ global), 
                NASA FIRMS VIIRS wildfire detections, NHC/GDACS tropical storm tracking, GDACS flood monitoring, 
                and USGS volcano alert levels. The regional risk narrative is generated by cross-domain persona 
                analysis examining convergent precursor signals across seismic, atmospheric, oceanic, and 
                geomagnetic domains. Confidence scores reflect inter-model agreement and data freshness.
              </div>
              <div style={{ marginTop: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <div style={{
                  background: '#1e293b',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontSize: 11,
                  color: '#94a3b8'
                }}>
                  Region: <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{selectedRegion}</span>
                </div>
                <div style={{
                  background: '#1e293b',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontSize: 11,
                  color: '#94a3b8'
                }}>
                  Forecast Window: <span style={{ color: '#e2e8f0', fontWeight: 600 }}>7 Days</span>
                </div>
                <div style={{
                  background: '#1e293b',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontSize: 11,
                  color: '#94a3b8'
                }}>
                  Generated: <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{formatTimestamp(lastUpdated)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div style={{
            borderTop: '1px solid #1e293b',
            padding: '12px 20px',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8
          }}>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              style={{
                background: '#1e293b',
                border: '1px solid #334155',
                borderRadius: 6,
                color: '#94a3b8',
                padding: '6px 14px',
                fontSize: 12,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M1 4v6h6" />
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
              </svg>
              Regenerate
            </button>
          </div>
        </div>
      )}

      {/* Empty State — before first generation */}
      {!generating && !displayNarrative && !error && (
        <div style={{
          background: '#0f172a',
          border: '1px dashed #334155',
          borderRadius: 12,
          padding: '32px 24px',
          textAlign: 'center'
        }}>
          <div style={{
            width: 48,
            height: 48,
            borderRadius: '50%',
            background: 'rgba(220,38,38,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.5">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <div style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
            Regional Risk Narrative
          </div>
          <div style={{ color: '#64748b', fontSize: 12, maxWidth: 400, margin: '0 auto', lineHeight: 1.5 }}>
            Select a region above and generate a comprehensive 7-day hazard risk assessment powered by 
            cross-domain AI analysis of seismic, volcanic, storm, wildfire, and flood telemetry.
          </div>
        </div>
      )}
    </div>
  );
};
export default HazardcenterAiButtonRegionalRisk_05;