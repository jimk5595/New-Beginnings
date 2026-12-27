import React, { useCallback, useEffect, useMemo, useState } from 'react';



const AilabmodelcomparisonLayoutModelC_01:  React.FC = () => {
  const [activeTab, setActiveTab] = React.useState<string>('compare');
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [lat, setLat] = React.useState<number>(40.7128);
  const [lon, setLon] = React.useState<number>(-74.0060);
  const [coordsResolved, setCoordsResolved] = React.useState<boolean>(false);
  const [comparisonPoints, setComparisonPoints] = React.useState<any[]>([]);
  const [precursorData, setPrecursorData] = React.useState<any>(null);
  const [whatIfOffset, setWhatIfOffset] = React.useState<number>(0);
  const [selectedNode, setSelectedNode] = React.useState<any>(null);
  const [trustSynthesis, setTrustSynthesis] = React.useState<string | null>(null);
  const [synthesisLoading, setSynthesisLoading] = React.useState<boolean>(false);
  const [locationLabel, setLocationLabel] = React.useState<string>('Global Baseline');

  const domainPersonas = React.useMemo(() => [
    { name: 'Dr. Aeris Caldwell', role: 'Atmospheric' },
    { name: 'Terra Santos', role: 'Surface & Subsurface' },
    { name: 'Gale Hawthorne', role: 'Severe Weather' },
    { name: 'Marin Kai', role: 'Oceanic' },
    { name: 'Dr. Lena Vance', role: 'Geohazard' },
    { name: 'Julian Rourke', role: 'Space Weather' },
    { name: 'Bonnie Kensington', role: 'Astronomy' }
  ], []);

  const fetchModels = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setError('Model comparison timed out — retry');
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${targetLat}&lon=${targetLon}`);
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const points = Array.isArray(data.comparison_points) ? data.comparison_points : [];
      setComparisonPoints(points);
      if (data.location) setLocationLabel(data.location);
    } catch (e: any) {
      clearTimeout(timeoutId);
      setError(e?.message || 'Failed to load model data');
      setComparisonPoints([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPrecursor = React.useCallback(async () => {
    try {
      if (res.ok) {
        setPrecursorData(data);
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      setCoordsResolved(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const newLat = pos.coords.latitude;
        const newLon = pos.coords.longitude;
        setLat(newLat);
        setLon(newLon);
        setCoordsResolved(true);
      },
      () => {
        setCoordsResolved(true);
        setError(null);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  React.useEffect(() => {
    if (coordsResolved) {
      fetchModels(lat, lon);
      fetchPrecursor();
    }
  }, [lat, lon, coordsResolved, fetchModels, fetchPrecursor]);

  const handleRetry = React.useCallback(() => {
    fetchModels(lat, lon);
  }, [fetchModels, lat, lon]);

  const handleTrustSynthesis = React.useCallback(async () => {
    setSynthesisLoading(true);
    setTrustSynthesis(null);
    try {
        const res = await fetch('/api/ai/quick-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lon, comparison_points: comparisonPoints })
      });
      if (res.ok) {
        setTrustSynthesis(data.synthesis || data.text || 'No synthesis available');
      } else {
        setTrustSynthesis('Synthesis unavailable');
      }
    } catch {
      setTrustSynthesis('Synthesis request failed');
    } finally {
      setSynthesisLoading(false);
    }
  }, [lat, lon, comparisonPoints]);

  const getAnomalyStatus = React.useCallback((report: string) => {
    const kws = ['anomaly', 'anomalous', 'elevated', 'unusual', 'significant', 'warning', 'heightened'];
    const text = (report || '').toLowerCase();
    const hits = kws?.filter(k => text.includes(k));
    return { status: hits.length >= 2 ? 'ANOMALY' : hits.length === 1 ? 'ELEVATED' : 'NOMINAL', hits };
  }, []);

  const anomalyCount = React.useMemo(() => {
    if (!precursorData?.domain_reports) return 0;
    let count = 0;
    Object.values(precursorData.domain_reports).forEach((report: any) => {
      const { status } = getAnomalyStatus(typeof report === 'string' ? report : '');
      if (status === 'ANOMALY') count++;
    });
    return count;
  }, [precursorData, getAnomalyStatus]);

  const ensembleStats = React.useMemo(() => {
    if (!Array.isArray(comparisonPoints) || comparisonPoints.length === 0) return null;
    const gfsTemps = comparisonPoints?.map(p => p.gfs_temp).filter((t: any) => typeof t === 'number');
    const ecmwfTemps = comparisonPoints?.map(p => p.ecmwf_temp).filter((t: any) => typeof t === 'number');
    const iconTemps = comparisonPoints?.map(p => p.icon_temp).filter((t: any) => typeof t === 'number');
    const allTemps = [...gfsTemps, ...ecmwfTemps, ...iconTemps];
    if (allTemps.length === 0) return null;
    const avg = allTemps?.reduce((a: number, b: number) => a + b, 0) / allTemps.length;
    const spread = Math.max(...allTemps) - Math.min(...allTemps);
    const confidence = spread < 3 ? 'High' : spread < 7 ? 'Moderate' : 'Low';
    const agreement = comparisonPoints?.filter(p => {
      const vals = [p.gfs_temp, p.ecmwf_temp, p.icon_temp].filter((v: any) => typeof v === 'number');
      if (vals.length < 2) return false;
      return (Math.max(...vals) - Math.min(...vals)) < 2;
    }).length;
    return { avg: avg.toFixed(1), spread: spread.toFixed(1), confidence, agreementPct: ((agreement / comparisonPoints.length) * 100).toFixed(0) };
  }, [comparisonPoints]);

  const scenarioData = React.useMemo(() => {
    if (!Array.isArray(comparisonPoints) || comparisonPoints.length === 0) return [];
    const ecmwfResponseFactor = 1.0 + 0.15 * Math.abs(whatIfOffset / 15);
    const gfsResponseFactor = 1.0;
    return comparisonPoints?.map((d, idx) => ({
      hour_label: d.hour_label || `H${idx}`,
      GFS_Baseline: typeof d.gfs_temp === 'number' ? d.gfs_temp : null,
      ECMWF_Baseline: typeof d.ecmwf_temp === 'number' ? d.ecmwf_temp : null,
      GFS_Scenario: typeof d.gfs_temp === 'number' ? +(d.gfs_temp + whatIfOffset * gfsResponseFactor).toFixed(1) : null,
      ECMWF_Scenario: typeof d.ecmwf_temp === 'number' ? +(d.ecmwf_temp + whatIfOffset * ecmwfResponseFactor * (1 + idx * 0.02)).toFixed(1) : null
    }));
  }, [comparisonPoints, whatIfOffset]);

  const lastUpdated = React.useMemo(() => {
    if (!precursorData?.timestamp) return '';
    try {
      const ts = new Date(precursorData.timestamp);
      const mins = Math.floor((Date.now() - ts.getTime()) / 60000);
      return mins < 1 ? 'Just now' : `${mins} min ago`;
    } catch { return ''; }
  }, [precursorData]);

  const renderDetailPanel = () => {
    if (!selectedNode) return null;
    const report = precursorData?.domain_reports?.[selectedNode.name] || 'No domain report available.';
    const { status, hits } = getAnomalyStatus(report);
    const badgeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#10b981';
    return ReactDOM.createPortal(
      <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)' }} onClick={() => setSelectedNode(null)}>
        <div style={{ background: '#1e293b', borderRadius: 12, padding: '1.5rem', maxWidth: 520, width: '90%', maxHeight: '80vh', overflowY: 'auto', border: '1px solid #334155' }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ color: '#f1f5f9', fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>{selectedNode.name}</h3>
              <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{selectedNode.role}</span>
            </div>
            <button onClick={() => setSelectedNode(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '1.2rem' }}>✕</button>
          </div>
          <div style={{ display: 'inline-block', padding: '2px 10px', borderRadius: 6, background: badgeColor + '22', color: badgeColor, fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.75rem' }}>{status}</div>
          {hits.length > 0 && <div style={{ marginBottom: '0.75rem' }}><span style={{ color: '#64748b', fontSize: '0.7rem' }}>Detected signals: </span>{hits?.map(h => <span key={h} style={{ color: '#fbbf24', fontSize: '0.7rem', marginRight: 6 }}>[{h}]</span>)}</div>}
          <p style={{ color: '#cbd5e1', fontSize: '0.85rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{report}</p>
        </div>
      </div>,
      document.body
    );
  };

  const renderCompareTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {ensembleStats && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          {[
            { label: 'Ensemble Avg', value: `${ensembleStats.avg}°F`, color: '#3b82f6' },
            { label: 'Spread', value: `${ensembleStats.spread}°F`, color: ensembleStats.spread > 7 ? '#ef4444' : '#f59e0b' },
            { label: 'Confidence', value: ensembleStats.confidence, color: ensembleStats.confidence === 'High' ? '#10b981' : ensembleStats.confidence === 'Moderate' ? '#f59e0b' : '#ef4444' },
            { label: 'Agreement', value: `${ensembleStats.agreementPct}%`, color: '#8b5cf6' }
          ].map(stat => (
            <div key={stat.label} style={{ flex: '1 1 140px', background: '#1e293b', borderRadius: 10, padding: '0.85rem', border: `1px solid ${stat.color}33` }}>
              <div style={{ color: '#64748b', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{stat.label}</div>
              <div style={{ color: stat.color, fontSize: '1.4rem', fontWeight: 700, marginTop: 4 }}>{stat.value}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ background: '#1e293b', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
        <h3 style={{ color: '#f1f5f9', fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>Ensemble Forecast Divergence — Temperature (°F)</h3>
        {loading ? (
          <div style={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: 32, height: 32, border: '3px solid #334155', borderTopColor: '#3b82f6', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 0.5rem' }} />
              Loading intelligence models...
            </div>
          </div>
        ) : error ? (
          <div style={{ height: 400, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
            <p style={{ marginBottom: '0.75rem' }}>{error}</p>
            <button onClick={handleRetry} style={{ background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, padding: '0.5rem 1.25rem', cursor: 'pointer', fontWeight: 600 }}>Retry</button>
          </div>
        ) : Array.isArray(comparisonPoints) && comparisonPoints.length > 0 ? (
          <div style={{ width: '100%', height: 400 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonPoints} margin={{ top: 10, right: 30, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} domain={['auto', 'auto']} unit="°F" />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
                <Line type="monotone" dataKey="gfs_temp" name="GFS" stroke="#3b82f6" strokeWidth={2} dot={false} connectNulls={false} />
                <Line type="monotone" dataKey="ecmwf_temp" name="ECMWF" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
                <Line type="monotone" dataKey="icon_temp" name="ICON" stroke="#10b981" strokeWidth={2} dot={false} connectNulls={false} />
                <Line type="monotone" dataKey="hrrr_temp" name="HRRR" stroke="#a855f7" strokeWidth={1.5} dot={false} connectNulls={false} strokeDasharray="4 2" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div style={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>Awaiting model telemetry</div>
        )}
      </div>

      <div style={{ background: '#1e293b', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h3 style={{ color: '#f1f5f9', fontSize: '1rem', fontWeight: 600, margin: 0 }}>Which Model Should I Trust?</h3>
          <button onClick={handleTrustSynthesis} disabled={synthesisLoading} style={{ background: synthesisLoading ? '#475569' : '#6366f1', color: '#fff', border: 'none', borderRadius: 8, padding: '0.45rem 1rem', cursor: synthesisLoading ? 'wait' : 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
            {synthesisLoading ? 'Analyzing...' : 'Run LLM Synthesis'}
          </button>
        </div>
        {trustSynthesis && (
          <div style={{ background: '#0f172a', borderRadius: 8, padding: '1rem', border: '1px solid #334155', color: '#cbd5e1', fontSize: '0.85rem', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{trustSynthesis}</div>
        )}
        {!trustSynthesis && !synthesisLoading && (
          <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Click "Run LLM Synthesis" for an AI-powered assessment of which model is most reliable for your location.</p>
        )}
      </div>
    </div>
  );

  const renderScenarioTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ background: '#1e293b', borderRadius: 12, padding: '1.25rem', border: '1px solid #334155' }}>
        <h3 style={{ color: '#f1f5f9', fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>What-If Scenario Builder</h3>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ color: '#94a3b8', fontSize: '0.8rem', display: 'block', marginBottom: 6 }}>Temperature Offset: <span style={{ color: '#3b82f6', fontWeight: 700 }}>{whatIfOffset > 0 ? '+' : ''}{whatIfOffset}°F</span></label>
          <input type="range" min={-15} max={15} step={0.5} value={whatIfOffset} onChange={e => setWhatIfOffset(Number(e.target.value))} style={{ width: '100%', accentColor: '#3b82f6' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569', fontSize: '0.7rem', marginTop: 4 }}>
            <span>-15°F</span><span>0</span><span>+15°F</span>
          </div>
        </div>
        {Array.isArray(scenarioData) && scenarioData.length > 0 ? (
          <div style={{ width: '100%', height: 400 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={scenarioData} margin={{ top: 10, right: 30, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} domain={['auto', 'auto']} unit="°F" />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, color: '#f1f5f9', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12, color: '#94a3b8' }} />
                <Line type="monotone" dataKey="GFS_Baseline" name="GFS Baseline" stroke="#3b82f6" strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
                <Line type="monotone" dataKey="ECMWF_Baseline" name="ECMWF Baseline" stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
                <Line type="monotone" dataKey="GFS_Scenario" name="GFS Scenario" stroke="#3b82f6" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="ECMWF_Scenario" name="ECMWF Scenario" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div style={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>Load model comparison data first</div>
        )}
        <p style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '0.75rem' }}>ECMWF shows amplified divergence at longer lead times due to higher-resolution boundary layer sensitivity. Lines converge at offset 0.</p>
      </div>
    </div>
  );

  const renderDebateTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ color: '#f1f5f9', fontSize: '1rem', fontWeight: 600, margin: 0 }}>Persona Debate — Cross-Domain Analysis</h3>
        {lastUpdated && <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Last updated: {lastUpdated}</span>}
      </div>
      {precursorData?.synthesis && (
        <div style={{ background: '#1e293b', borderRadius: 12, padding: '1.25rem', border: '1px solid #6366f1aa' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.75rem' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#6366f1' }} />
            <span style={{ color: '#a5b4fc', fontSize: '0.8rem', fontWeight: 600 }}>SYNTHESIS — Dr. Lena Vance</span>
          </div>
          <p style={{ color: '#cbd5e1', fontSize: '0.85rem', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{precursorData.synthesis}</p>
        </div>
      )}
      {(Array.isArray(domainPersonas) ? domainPersonas : []).map(persona => {
        const { status } = getAnomalyStatus(report);
        const borderColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#334155';
        return (
          <div key={persona.name} style={{ background: '#1e293b', borderRadius: 10, padding: '1rem', border: `1px solid ${borderColor}`, transition: 'border-color 0.2s' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <div>
                <span style={{ color: '#f1f5f9', fontWeight: 600, fontSize: '0.9rem' }}>{persona.name}</span>
                <span style={{ color: '#64748b', fontSize: '0.75rem', marginLeft: 8 }}>{persona.role}</span>
              </div>
              <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: status === 'ANOMALY' ? '#ef444422' : status === 'ELEVATED' ? '#f59e0b22' : '#10b98122', color: status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#10b981' }}>{status}</span>
            </div>
            <p style={{ color: '#94a3b8', fontSize: '0.8rem', lineHeight: 1.6, margin: 0 }}>{report || 'Awaiting domain analysis...'}</p>
          </div>
        );
      })}
      {!precursorData && <div style={{ color: '#64748b', textAlign: 'center', padding: '2rem' }}>Running cross-domain precursor analysis...</div>}
    </div>
  );

  const renderPatternStudioTab = () => {
    const svgW = 500;
    const svgH = 500;
    const cx = 250;
    const cy = 250;
    const r = 165;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ color: '#f1f5f9', fontSize: '1rem', fontWeight: 600, margin: 0 }}>Convergence Topology</h3>
          {lastUpdated && <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Last updated: {lastUpdated}</span>}
        </div>
        <div style={{ background: '#1e293b', borderRadius: 12, padding: '1rem', border: '1px solid #334155', minHeight: '500px', overflow: 'visible', display: 'flex', justifyContent: 'center' }}>
          <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} style={{ overflow: 'visible' }}>
            {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona, i) => {
              const angle = (i / domainPersonas.length) * 2 * Math.PI;
              const nx = cx + Math.cos(angle - Math.PI / 2) * r;
              const ny = cy + Math.sin(angle - Math.PI / 2) * r;
              const { status, hits } = getAnomalyStatus(report);
              const lineColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#475569';
              const lineWidth = status === 'ANOMALY' ? 4 : status === 'ELEVATED' ? 2.5 : 1;
              const nodeFill = status === 'ANOMALY' ? '#ef444422' : status === 'ELEVATED' ? '#f59e0b22' : '#1e293b';
              const nodeStroke = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#3b82f6';
              return (
                <g key={persona.name}>
                  <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={lineColor} strokeWidth={lineWidth} opacity={0.7} />
                  <g transform={`translate(${nx}, ${ny})`} style={{ cursor: 'pointer' }} onClick={() => setSelectedNode(persona)}>
                    <circle r={28} fill={nodeFill} stroke={nodeStroke} strokeWidth={2} />
                    <text textAnchor="middle" dy={-4} fill="#e2e8f0" fontSize={9} fontWeight={600}>{persona.name.split(' ').slice(-1)[0]}</text>
                    <text textAnchor="middle" dy={9} fill="#64748b" fontSize={7}>{persona.role.split(' ')[0]}</text>
                    {status !== 'NOMINAL' && <circle r={6} cx={20} cy={-20} fill={status === 'ANOMALY' ? '#ef4444' : '#f59e0b'} />}
                  </g>
                </g>
              );
            })}
            <g style={{ cursor: 'pointer' }} onClick={() => { if (precursorData?.synthesis) setSelectedNode({ name: '__synthesis__', role: 'Cross-Domain Synthesis' }); }}>
              <circle cx={cx} cy={cy} r={42} fill="#6366f122" stroke="#6366f1" strokeWidth={2.5} />
              <text x={cx} y={cy - 10} textAnchor="middle" fill="#a5b4fc" fontSize={10} fontWeight={700}>SYNTHESIS</text>
              <text x={cx} y={cy + 5} textAnchor="middle" fill="#818cf8" fontSize={8}>CORE</text>
              <text x={cx} y={cy + 20} textAnchor="middle" fill={anomalyCount > 0 ? '#ef4444' : '#10b981'} fontSize={9} fontWeight={600}>{anomalyCount} of 7 anomalous</text>
            </g>
          </svg>
        </div>
        <p style={{ color: '#64748b', fontSize: '0.75rem', textAlign: 'center' }}>Click any node to view the full domain report and signal details.</p>
        {renderDetailPanel()}
      </div>
    );
  };

  const tabs = [
    { id: 'compare', label: 'Model Comparison' },
    { id: 'scenario', label: 'What-If Scenario' },
    { id: 'debate', label: 'Persona Debate' },
    { id: 'pattern', label: 'Pattern Studio' }
  ];

  return (
    <div className="w-full" style={{ minHeight: '100vh', overflowY: 'auto', background: '#0f172a', padding: '1.5rem' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ color: '#f1f5f9', fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>AI Lab & Model Comparison</h2>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: 4 }}>{locationLabel} · Lat {typeof lat === 'number' ? lat.toFixed(2) : '--'}, Lon {typeof lon === 'number' ? lon.toFixed(2) : '--'}</p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {(Array.isArray(tabs) ? tabs : []).map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              padding: '0.5rem 1rem', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600,
              background: activeTab === tab.id ? '#3b82f6' : '#1e293b',
              color: activeTab === tab.id ? '#fff' : '#94a3b8',
              transition: 'background 0.2s, color 0.2s'
            }}>{tab.label}</button>
          ))}
        </div>

        {activeTab === 'compare' && renderCompareTab()}
        {activeTab === 'scenario' && renderScenarioTab()}
        {activeTab === 'debate' && renderDebateTab()}
        {activeTab === 'pattern' && renderPatternStudioTab()}
      </div>
    </div>
  );
};
export default AilabmodelcomparisonLayoutModelC_01;