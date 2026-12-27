import React, { useCallback, useEffect, useState } from 'react';



const AilabmodelcomparisonLayoutPerson_02:  React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('compare');
  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [coordsResolved, setCoordsResolved] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [comparisonPoints, setComparisonPoints] = useState<ComparisonPoint[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [precursorLoading, setPrecursorLoading] = useState<boolean>(true);
  const [whatIfOffset, setWhatIfOffset] = useState<number>(0);
  const [selectedNode, setSelectedNode] = useState<PersonaNode | null>(null);
  const [synthesisText, setSynthesisText] = useState<string>('');
  const [synthesisLoading, setSynthesisLoading] = useState<boolean>(false);

  interface ComparisonPoint {
    hour_label: string;
    gfs_temp: number | null;
    ecmwf_temp: number | null;
    icon_temp: number | null;
    hrrr_temp: number | null;
  }

  interface PersonaNode {
    name: string;
    role: string;
  }

  const domainPersonas: PersonaNode[] = [
    { name: 'Dr. Aeris Caldwell', role: 'Atmospheric' },
    { name: 'Terra Santos', role: 'Surface & Subsurface' },
    { name: 'Gale Hawthorne', role: 'Severe Weather' },
    { name: 'Marin Kai', role: 'Oceanic' },
    { name: 'Dr. Lena Vance', role: 'Geohazard' },
    { name: 'Julian Rourke', role: 'Space Weather' },
    { name: 'Bonnie Kensington', role: 'Astronomy' },
  ];

  const anomalyKeywords = ['anomaly', 'anomalous', 'elevated', 'unusual', 'significant', 'warning', 'heightened'];

  const getPersonaStatus = (report: string): { status: string; hits: string[] } => {
    const lower = (report || '').toLowerCase();
    const hits = anomalyKeywords?.filter(k => lower.includes(k));
    return {
      status: hits.length >= 2 ? 'ANOMALY' : hits.length === 1 ? 'ELEVATED' : 'NOMINAL',
      hits,
    };
  };

  const fetchModels = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setError('Model comparison timed out — retry');
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${targetLat}&lon=${targetLon}`);
      if (res.ok) {
        const data = await res.json();
        const pts = Array.isArray(data.comparison_points) ? data.comparison_points : [];
        setComparisonPoints(pts);
      } else {
        setError('Model telemetry returned an error');
      }
    } catch {
      setError('Failed to connect to model comparison service');
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  }, []);

  const fetchPrecursor = React.useCallback(async () => {
    setPrecursorLoading(true);
      setPrecursorLoading(false);
    }, 10000);
    try {
      if (res.ok) {
        setPrecursorData(data);
      }
    } catch {
      // silent fail — precursor is supplementary
    } finally {
      clearTimeout(timeoutId);
      setPrecursorLoading(false);
    }
  }, []);

  const generateSynthesis = React.useCallback(async () => {
    setSynthesisLoading(true);
    try {
      if (res.ok) {
        setSynthesisText(data.synthesis || '');
      }
    } catch {
      setSynthesisText('Synthesis unavailable');
    } finally {
      setSynthesisLoading(false);
    }
  }, []);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLat(latitude);
        setLon(longitude);
        setCoordsResolved(true);
      },
      () => {
        setCoordsResolved(true);
        setLat(40.7128);
        setLon(-74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    if (coordsResolved) {
      fetchModels(lat, lon);
      fetchPrecursor();
    }
  }, [lat, lon, coordsResolved, fetchModels, fetchPrecursor]);

  const scenarioData = comparisonPoints?.map((d, idx) => {
    const ecmwfResponseFactor = 1.0 + 0.15 * Math.abs(whatIfOffset / 15);
    const gfsResponseFactor = 1.0;
    return {
      hour_label: d.hour_label,
      'GFS Baseline': typeof d.gfs_temp === 'number' ? d.gfs_temp : null,
      'ECMWF Baseline': typeof d.ecmwf_temp === 'number' ? d.ecmwf_temp : null,
      'GFS Scenario': typeof d.gfs_temp === 'number' ? +(d.gfs_temp + whatIfOffset * gfsResponseFactor).toFixed(2) : null,
      'ECMWF Scenario': typeof d.ecmwf_temp === 'number' ? +(d.ecmwf_temp + whatIfOffset * ecmwfResponseFactor * (1 + idx * 0.02)).toFixed(2) : null,
    };
  });

  const anomalyCount = domainPersonas?.filter(p => {
    const report = precursorData?.domain_reports?.[p.name] || '';
    return getPersonaStatus(report).status === 'ANOMALY';
  }).length;

  const lastUpdated = precursorData?.timestamp
    ? `${Math.round((Date.now() - new Date(precursorData.timestamp).getTime()) / 60000)} minutes ago`
    : 'Pending';

  const renderDetailPanel = () => {
    if (!selectedNode) return null;
    const { status, hits } = getPersonaStatus(report);
    const badgeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#22c55e';
    return ReactDOM.createPortal(
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setSelectedNode(null)}>
        <div className="bg-slate-800 border border-slate-600 rounded-xl p-6 max-w-lg w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-bold text-white">{selectedNode.name}</h3>
              <p className="text-sm text-slate-400">{selectedNode.role} Specialist</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-1 rounded text-xs font-bold" style={{ backgroundColor: badgeColor, color: '#fff' }}>{status}</span>
              <button onClick={() => setSelectedNode(null)} className="text-slate-400 hover:text-white text-xl leading-none">×</button>
            </div>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{report}</p>
          {hits.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-700">
              <p className="text-xs text-slate-500 mb-1">Detected signal keywords:</p>
              <div className="flex flex-wrap gap-1">
                {(Array.isArray(hits) ? hits : []).map((k: string) => (
                  <span key={k} className="px-2 py-0.5 bg-red-900/40 text-red-300 rounded text-xs">{k}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>,
      document.body
    );
  };

  const renderSynthesisPanel = () => {
    if (!precursorData?.synthesis) return null;
    return (
      <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 mt-4">
        <h4 className="text-sm font-semibold text-blue-400 mb-2">Cross-Domain Synthesis — Dr. Lena Vance</h4>
        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{precursorData.synthesis}</p>
        <p className="text-xs text-slate-500 mt-3">Last updated: {lastUpdated}</p>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-slate-900 text-white p-6">
      {renderDetailPanel()}

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">AI Lab & Model Comparison</h1>
        <p className="text-sm text-slate-400 mt-1">Transparent AI analysis across multiple forecast models and domain specialists</p>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-4 flex items-center justify-between bg-red-900/30 border border-red-700 rounded-lg px-4 py-3">
          <span className="text-sm text-red-300">{error}</span>
          <button onClick={() => fetchModels(lat, lon)} className="text-xs bg-red-700 hover:bg-red-600 text-white px-3 py-1 rounded">Retry</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-800 rounded-lg p-1 w-fit">
        {[
          { id: 'compare', label: 'Model Comparison' },
          { id: 'scenario', label: 'Scenario Builder' },
          { id: 'debate', label: 'Persona Debate' },
          { id: 'topology', label: 'Pattern Studio' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* MODEL COMPARISON TAB */}
      {activeTab === 'compare' && (
        <div>
          {loading && (
            <div className="flex items-center gap-3 text-slate-400 mb-4">
              <div className="animate-spin h-5 w-5 border-2 border-blue-500 border-t-transparent rounded-full"></div>
              <span>Loading intelligence models...</span>
            </div>
          )}
          {!loading && Array.isArray(comparisonPoints) && comparisonPoints.length > 0 ? (
            <>
              <div className="bg-slate-800 rounded-xl p-5 border border-slate-700 mb-4">
                <h3 className="text-base font-semibold mb-1">Ensemble Forecast Divergence</h3>
                <p className="text-xs text-slate-500 mb-3">Temperature predictions from GFS, ECMWF, ICON, and HRRR models over the next 24 hours</p>
                <div style={{ width: '100%', height: 400 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={comparisonPoints} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="hour_label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} unit="°F" />
                      <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8 }} labelStyle={{ color: '#e2e8f0' }} />
                      <Legend wrapperStyle={{ color: '#94a3b8' }} />
                      <Line type="monotone" dataKey="gfs_temp" name="GFS" stroke="#3b82f6" strokeWidth={2} dot={false} connectNulls />
                      <Line type="monotone" dataKey="ecmwf_temp" name="ECMWF" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls />
                      <Line type="monotone" dataKey="icon_temp" name="ICON" stroke="#10b981" strokeWidth={2} dot={false} connectNulls />
                      <Line type="monotone" dataKey="hrrr_temp" name="HRRR" stroke="#a855f7" strokeWidth={2} dot={false} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="flex gap-4 flex-wrap">
                {comparisonPoints.slice(0, 4).map((pt, i) => {
                  const temps = [pt.gfs_temp, pt.ecmwf_temp, pt.icon_temp].filter(t => typeof t === 'number') as number[];
                  const spread = temps.length > 1 ? Math.max(...temps) - Math.min(...temps) : 0;
                  return (
                    <div key={i} className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 flex-1 min-w-[140px]">
                      <p className="text-xs text-slate-500">{pt.hour_label}</p>
                      <p className="text-lg font-bold text-white">{typeof pt.gfs_temp === 'number' ? pt.gfs_temp.toFixed(1) : '--'}°F</p>
                      <p className="text-xs text-slate-400">Spread: {spread.toFixed(1)}°F</p>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={generateSynthesis}
                disabled={synthesisLoading}
                className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm rounded-lg"
              >
                {synthesisLoading ? 'Analyzing...' : 'Which Model Should I Trust?'}
              </button>
              {synthesisText && (
                <div className="mt-3 bg-slate-800/60 border border-slate-700 rounded-xl p-4">
                  <p className="text-sm text-slate-300 whitespace-pre-wrap">{synthesisText}</p>
                </div>
              )}
            </>
          ) : !loading ? (
            <div style={{ height: 400 }} className="flex items-center justify-center bg-slate-800 rounded-xl border border-slate-700">
              <span className="text-slate-500">Awaiting model telemetry</span>
            </div>
          ) : null}
        </div>
      )}

      {/* SCENARIO BUILDER TAB */}
      {activeTab === 'scenario' && (
        <div>
          <div className="bg-slate-800 rounded-xl p-5 border border-slate-700 mb-4">
            <h3 className="text-base font-semibold mb-1">What-If Scenario Builder</h3>
            <p className="text-xs text-slate-500 mb-4">Apply a temperature offset to see how GFS and ECMWF diverge under different forcing scenarios</p>
            <div className="flex items-center gap-4 mb-4">
              <label className="text-sm text-slate-400">Temperature Offset:</label>
              <input
                type="range"
                min={-10}
                max={10}
                step={0.5}
                value={whatIfOffset}
                onChange={e => setWhatIfOffset(Number(e.target.value))}
                className="w-48 accent-blue-500"
              />
              <span className="text-sm font-mono text-blue-400">{whatIfOffset > 0 ? '+' : ''}{whatIfOffset.toFixed(1)}°F</span>
            </div>
            {Array.isArray(scenarioData) && scenarioData.length > 0 ? (
              <div style={{ width: '100%', height: 400 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={scenarioData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="hour_label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} unit="°F" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8 }} labelStyle={{ color: '#e2e8f0' }} />
                    <Legend wrapperStyle={{ color: '#94a3b8' }} />
                    <Line type="monotone" dataKey="GFS Baseline" stroke="#3b82f6" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                    <Line type="monotone" dataKey="ECMWF Baseline" stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                    <Line type="monotone" dataKey="GFS Scenario" stroke="#3b82f6" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="ECMWF Scenario" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div style={{ height: 400 }} className="flex items-center justify-center">
                <span className="text-slate-500">Load model comparison data first</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PERSONA DEBATE TAB */}
      {activeTab === 'debate' && (
        <div>
          {precursorLoading && (
            <div className="flex items-center gap-3 text-slate-400 mb-4">
              <div className="animate-spin h-5 w-5 border-2 border-blue-500 border-t-transparent rounded-full"></div>
              <span>Loading domain analyses...</span>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(Array.isArray(domainPersonas) ? domainPersonas : []).map(persona => {
              const { status } = getPersonaStatus(report);
              return (
                <div key={persona.name} className="bg-slate-800 border border-slate-700 rounded-xl p-4 cursor-pointer hover:border-slate-500 transition-colors" onClick={() => setSelectedNode(persona)}>
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h4 className="text-sm font-semibold text-white">{persona.name}</h4>
                      <p className="text-xs text-slate-500">{persona.role}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: badgeColor, color: '#fff' }}>{status}</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-4">{report}</p>
                </div>
              );
            })}
          </div>
          {renderSynthesisPanel()}
        </div>
      )}

      {/* PATTERN STUDIO TAB */}
      {activeTab === 'topology' && (
        <div>
          <div className="bg-slate-800 rounded-xl p-5 border border-slate-700">
            <h3 className="text-base font-semibold mb-1">Cross-Domain Convergence Topology</h3>
            <p className="text-xs text-slate-500 mb-4">{anomalyCount} of 7 domains showing anomalies · Last updated: {lastUpdated}</p>
            <div style={{ minHeight: '500px', overflow: 'visible', position: 'relative' }}>
              <svg viewBox="0 0 500 500" className="w-full h-full" style={{ maxHeight: 500 }}>
                {/* Central Synthesis Core */}
                <circle cx={250} cy={250} r={40} fill="#1e293b" stroke="#6366f1" strokeWidth={3} style={{ cursor: 'pointer' }} onClick={() => {
                  const coreNode = { name: 'Synthesis Core', role: 'Cross-Domain' };
                  setSelectedNode(coreNode);
                }} />
                <text x={250} y={245} textAnchor="middle" fill="#a5b4fc" fontSize={10} fontWeight="bold">SYNTHESIS</text>
                <text x={250} y={260} textAnchor="middle" fill="#818cf8" fontSize={9}>{anomalyCount}/7 Anomalies</text>

                {/* Satellite persona nodes */}
                {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona, i) => {
                  const angle = (i / domainPersonas.length) * 2 * Math.PI;
                  const r = 165;
                  const nx = 250 + Math.cos(angle - Math.PI / 2) * r;
                  const ny = 250 + Math.sin(angle - Math.PI / 2) * r;
                  const { status, hits } = getPersonaStatus(report);
                  const nodeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#3b82f6';
                  const lineWidth = status === 'ANOMALY' ? 4 : status === 'ELEVATED' ? 2.5 : 1;
                  const lineColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#475569';
                  return (
                    <g key={persona.name}>
                      {/* Connector line */}
                      <line x1={250} y1={250} x2={nx} y2={ny} stroke={lineColor} strokeWidth={lineWidth} opacity={0.7} />
                      {/* Node */}
                      <g transform={`translate(${nx}, ${ny})`} style={{ cursor: 'pointer' }} onClick={() => setSelectedNode(persona)}>
                        <circle r={28} fill="#1e293b" stroke={nodeColor} strokeWidth={2.5} />
                        <text textAnchor="middle" dy={-4} fill="#e2e8f0" fontSize={8} fontWeight="bold">{persona.name.split(' ').slice(-1)[0]}</text>
                        <text textAnchor="middle" dy={8} fill={nodeColor} fontSize={7}>{status}</text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
          {renderSynthesisPanel()}
        </div>
      )}
    </div>
  );
};
export default AilabmodelcomparisonLayoutPerson_02;