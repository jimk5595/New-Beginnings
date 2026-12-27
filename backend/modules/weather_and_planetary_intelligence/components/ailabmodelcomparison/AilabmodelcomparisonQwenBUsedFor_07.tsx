import React, { useCallback, useEffect, useState } from 'react';



const AilabmodelcomparisonQwenBUsedFor_07:  React.FC = () => {
  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [coordsResolved, setCoordsResolved] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [comparisonPoints, setComparisonPoints] = useState<ComparisonPoint[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<string>('compare');
  const [whatIfOffset, setWhatIfOffset] = useState<number>(0);
  const [selectedNode, setSelectedNode] = useState<PersonaNode | null>(null);
  const [trustSynthesis, setTrustSynthesis] = useState<string | null>(null);
  const [trustLoading, setTrustLoading] = useState<boolean>(false);
  const [geoWarning, setGeoWarning] = useState<string | null>(null);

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
    { name: 'Bonnie Kensington', role: 'Astronomy' }
  ];

  const anomalyKeywords = ['anomaly', 'anomalous', 'elevated', 'unusual', 'significant', 'warning', 'heightened'];

  const getPersonaStatus = (report: string): { status: string; hits: string[] } => {
    const lower = (report || '').toLowerCase();
    const hits = anomalyKeywords?.filter(k => lower.includes(k));
    return {
      status: hits.length >= 2 ? 'ANOMALY' : hits.length === 1 ? 'ELEVATED' : 'NOMINAL',
      hits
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
        const points = Array.isArray(data.comparison_points) ? data.comparison_points : [];
        setComparisonPoints(points);
      } else {
        setError('Model telemetry returned an error');
        setComparisonPoints([]);
      }
    } catch {
      setError('Failed to load model comparison data');
      setComparisonPoints([]);
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  }, []);

  const fetchPrecursor = React.useCallback(async () => {
    try {
      if (res.ok) {
        setPrecursorData(data);
      }
    } catch {
      // Precursor unavailable — degrade gracefully
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoWarning('Location access denied — using global model baseline');
      setCoordsResolved(true);
      fetchModels(40.7128, -74.0060);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLon = pos.coords.longitude;
        setLat(userLat);
        setLon(userLon);
        setCoordsResolved(true);
        fetchModels(userLat, userLon);
      },
      () => {
        setGeoWarning('Location access denied — using global model baseline');
        setCoordsResolved(true);
        fetchModels(40.7128, -74.0060);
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

  const handleTrustSynthesis = async () => {
    setTrustLoading(true);
    setTrustSynthesis(null);
    try {
        const res = await fetch('/api/ai/quick-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lon, comparison_points: comparisonPoints })
      });
      if (res.ok) {
        setTrustSynthesis(data.analysis || 'No synthesis available');
      } else {
        setTrustSynthesis('Synthesis service temporarily unavailable');
      }
    } catch {
      setTrustSynthesis('Synthesis request failed');
    } finally {
      setTrustLoading(false);
    }
  };

  const scenarioData = comparisonPoints?.map((d, idx) => ({
    hour_label: d.hour_label,
    gfs_base: typeof d.gfs_temp === 'number' ? d.gfs_temp : null,
    ecmwf_base: typeof d.ecmwf_temp === 'number' ? d.ecmwf_temp : null,
    gfs_scenario: typeof d.gfs_temp === 'number' ? +(d.gfs_temp + whatIfOffset * 1.0).toFixed(1) : null,
    ecmwf_scenario: typeof d.ecmwf_temp === 'number'
      ? +(d.ecmwf_temp + whatIfOffset * (1.0 + 0.15 * Math.abs(whatIfOffset / 15)) * (1 + idx * 0.02)).toFixed(1)
      : null
  }));

  const anomalyCount = domainPersonas?.filter(p => {
    const report = precursorData?.domain_reports?.[p.name] || '';
    return getPersonaStatus(report).status === 'ANOMALY';
  }).length;

  const cacheAge = precursorData?.timestamp
    ? Math.round((Date.now() - new Date(precursorData.timestamp).getTime()) / 60000)
    : null;

  const renderDetailPanel = () => {
    if (!selectedNode) return null;
    const { status, hits } = getPersonaStatus(report);
    const badgeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#22c55e';
    return ReactDOM.createPortal(
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setSelectedNode(null)}>
        <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-lg w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-bold text-white">{selectedNode.name}</h3>
              <p className="text-sm text-gray-400">{selectedNode.role} Specialist</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-1 rounded text-xs font-bold" style={{ backgroundColor: badgeColor, color: '#fff' }}>{status}</span>
              <button onClick={() => setSelectedNode(null)} className="text-gray-400 hover:text-white text-xl leading-none">&times;</button>
            </div>
          </div>
          <p className="text-gray-300 text-sm leading-relaxed mb-4 whitespace-pre-wrap">{report}</p>
          {hits.length > 0 && (
            <div className="mt-2">
              <p className="text-xs text-gray-500 mb-1">Detected anomaly keywords:</p>
              <div className="flex flex-wrap gap-1">
                {(Array.isArray(hits) ? hits : []).map((kw: string) => (
                  <span key={kw} className="px-2 py-0.5 bg-red-900/40 text-red-300 rounded text-xs">{kw}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>,
      document.body
    );
  };

  const tabs = [
    { id: 'compare', label: 'Model Comparison' },
    { id: 'scenario', label: 'Scenario Builder' },
    { id: 'debate', label: 'Persona Debate' },
    { id: 'pattern', label: 'Pattern Studio' }
  ];

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-gray-950 text-white">
      {renderDetailPanel()}

      {/* Header */}
      <div className="sticky top-0 z-30 bg-gray-950/95 backdrop-blur border-b border-gray-800 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">AI Lab & Model Comparison</h1>
            <p className="text-xs text-gray-500 mt-0.5">Multi-model ensemble analysis · Qwen 14B synthesis engine</p>
          </div>
          {cacheAge !== null && (
            <span className="text-xs text-gray-500">Last updated: {cacheAge} min ago</span>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mt-3">
          {(Array.isArray(tabs) ? tabs : []).map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Geo Warning Banner */}
      {geoWarning && (
        <div className="mx-6 mt-4 px-4 py-2 bg-yellow-900/30 border border-yellow-700/50 rounded-lg text-yellow-300 text-sm">
          ⚠️ {geoWarning}
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="mx-6 mt-4 px-4 py-3 bg-red-900/30 border border-red-700/50 rounded-lg flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button
            onClick={() => fetchModels(lat, lon)}
            className="px-3 py-1 bg-red-700 hover:bg-red-600 rounded text-xs font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-gray-400 text-sm">Loading intelligence models...</p>
        </div>
      )}

      {/* ═══════════ MODEL COMPARISON TAB ═══════════ */}
      {!loading && activeTab === 'compare' && (
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Ensemble Forecast Divergence</h2>
            <button
              onClick={handleTrustSynthesis}
              disabled={trustLoading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg text-sm font-medium"
            >
              {trustLoading ? 'Analyzing...' : 'Which Model Should I Trust?'}
            </button>
          </div>

          {/* Chart */}
          {Array.isArray(comparisonPoints) && comparisonPoints.length > 0 ? (
            <div style={{ width: '100%', height: 400 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={comparisonPoints} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="hour_label" stroke="#9ca3af" fontSize={11} />
                  <YAxis stroke="#9ca3af" fontSize={11} unit="°F" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
                    labelStyle={{ color: '#d1d5db' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="gfs_temp" name="GFS" stroke="#3b82f6" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="ecmwf_temp" name="ECMWF" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="icon_temp" name="ICON" stroke="#10b981" strokeWidth={2} dot={false} connectNulls={false} />
                  <Line type="monotone" dataKey="hrrr_temp" name="HRRR" stroke="#a855f7" strokeWidth={2} dot={false} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ height: 400 }} className="flex items-center justify-center bg-gray-900 rounded-xl border border-gray-800">
              <p className="text-gray-500">Awaiting model telemetry</p>
            </div>
          )}

          {/* Model Stats Row */}
          {Array.isArray(comparisonPoints) && comparisonPoints.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'GFS (NOAA)', color: '#3b82f6', key: 'gfs_temp' },
                { label: 'ECMWF', color: '#f59e0b', key: 'ecmwf_temp' },
                { label: 'ICON (DWD)', color: '#10b981', key: 'icon_temp' },
                { label: 'HRRR', color: '#a855f7', key: 'hrrr_temp' }
              ].map(m => {
                const vals = comparisonPoints
                  .map((p: any) => p[m.key])
                  .filter((v: any) => typeof v === 'number');
                const avg = vals.length > 0 ? (vals?.reduce((a: number, b: number) => a + b, 0) / vals.length) : null;
                const spread = vals.length > 1 ? Math.max(...vals) - Math.min(...vals) : 0;
                return (
                  <div key={m.label} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: m.color }} />
                      <span className="text-sm font-medium text-gray-300">{m.label}</span>
                    </div>
                    <p className="text-2xl font-bold" style={{ color: m.color }}>
                      {typeof avg === 'number' ? `${avg.toFixed(1)}°F` : '--'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Spread: {typeof spread === 'number' ? spread.toFixed(1) : '--'}°F</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Trust Synthesis Panel */}
          {trustSynthesis && (
            <div className="bg-gray-900 border border-indigo-800/50 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-indigo-300 mb-2">AI Model Trust Analysis (Qwen 14B)</h3>
              <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">{trustSynthesis}</p>
            </div>
          )}
        </div>
      )}

      {/* ═══════════ SCENARIO BUILDER TAB ═══════════ */}
      {!loading && activeTab === 'scenario' && (
        <div className="p-6 space-y-6">
          <h2 className="text-lg font-semibold">What-If Scenario Builder</h2>
          <p className="text-sm text-gray-400">Adjust the temperature offset to see how GFS and ECMWF diverge under forced anomalies. ECMWF responds more aggressively at longer lead times.</p>

          <div className="flex items-center gap-4">
            <label className="text-sm text-gray-300 font-medium">Temperature Offset:</label>
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={whatIfOffset}
              onChange={e => setWhatIfOffset(Number(e.target.value))}
              className="flex-1 max-w-md accent-blue-500"
            />
            <span className="text-lg font-mono font-bold text-blue-400 w-16 text-right">
              {whatIfOffset > 0 ? '+' : ''}{whatIfOffset.toFixed(1)}°F
            </span>
          </div>

          {Array.isArray(scenarioData) && scenarioData.length > 0 ? (
            <div style={{ width: '100%', height: 400 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={scenarioData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="hour_label" stroke="#9ca3af" fontSize={11} />
                  <YAxis stroke="#9ca3af" fontSize={11} unit="°F" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
                    labelStyle={{ color: '#d1d5db' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="gfs_base" name="GFS Baseline" stroke="#3b82f6" strokeWidth={1} strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="ecmwf_base" name="ECMWF Baseline" stroke="#f59e0b" strokeWidth={1} strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="gfs_scenario" name="GFS Scenario" stroke="#3b82f6" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="ecmwf_scenario" name="ECMWF Scenario" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ height: 400 }} className="flex items-center justify-center bg-gray-900 rounded-xl border border-gray-800">
              <p className="text-gray-500">Awaiting model data for scenario generation</p>
            </div>
          )}

          {/* Divergence summary */}
          {whatIfOffset !== 0 && Array.isArray(scenarioData) && scenarioData.length > 0 && (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Divergence Summary</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                At {whatIfOffset > 0 ? '+' : ''}{whatIfOffset.toFixed(1)}°F offset, GFS applies a linear response factor of 1.0× while ECMWF uses{' '}
                {(1.0 + 0.15 * Math.abs(whatIfOffset / 15)).toFixed(2)}× with time-growing divergence (+2% per forecast hour).
                The final-hour ECMWF scenario diverges{' '}
                {(() => {
                  const last = scenarioData[scenarioData.length - 1];
                  if (last && typeof last.gfs_scenario === 'number' && typeof last.ecmwf_scenario === 'number') {
                    return `${Math.abs(last.ecmwf_scenario - last.gfs_scenario).toFixed(1)}°F`;
                  }
                  return '--';
                })()}{' '}
                from GFS.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ═══════════ PERSONA DEBATE TAB ═══════════ */}
      {!loading && activeTab === 'debate' && (
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Cross-Domain Persona Debate</h2>
            <button
              onClick={fetchPrecursor}
              className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs font-medium text-gray-300"
            >
              Refresh Analysis
            </button>
          </div>

          {!precursorData ? (
            <div className="py-16 text-center text-gray-500">Awaiting domain data...</div>
          ) : (
            <>
              {/* Domain Report Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(Array.isArray(domainPersonas) ? domainPersonas : []).map(persona => {
                  const { status } = getPersonaStatus(report);
                  const borderColor = status === 'ANOMALY' ? 'border-red-700' : status === 'ELEVATED' ? 'border-yellow-700' : 'border-gray-800';
                  return (
                    <div
                      key={persona.name}
                      className={`bg-gray-900 border ${borderColor} rounded-xl p-4 cursor-pointer hover:border-blue-600 transition-colors`}
                      onClick={() => setSelectedNode(persona)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">{persona.name}</h3>
                          <p className="text-xs text-gray-500">{persona.role}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                          status === 'ANOMALY' ? 'bg-red-900/50 text-red-300' :
                          status === 'ELEVATED' ? 'bg-yellow-900/50 text-yellow-300' :
                          'bg-green-900/50 text-green-300'
                        }`}>{status}</span>
                      </div>
                      <p className="text-xs text-gray-400 leading-relaxed line-clamp-4">{report}</p>
                    </div>
                  );
                })}
              </div>

              {/* Synthesis Panel */}
              {precursorData.synthesis && (
                <div className="bg-gray-900 border border-indigo-800/40 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-indigo-300 mb-3">
                    Dr. Lena Vance — Cross-Domain Synthesis
                  </h3>
                  <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">{precursorData.synthesis}</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ═══════════ PATTERN STUDIO TAB ═══════════ */}
      {!loading && activeTab === 'pattern' && (
        <div className="p-6 space-y-6">
          <h2 className="text-lg font-semibold">Convergence Topology</h2>
          <p className="text-sm text-gray-400">
            {anomalyCount} of 7 domains showing anomalies
            {cacheAge !== null && ` · Last analysis: ${cacheAge} min ago`}
          </p>

          <div style={{ minHeight: '500px', overflow: 'visible' }} className="relative flex items-center justify-center">
            <svg viewBox="0 0 500 500" className="w-full max-w-lg" style={{ overflow: 'visible' }}>
              {/* Connection lines from each persona to center */}
              {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona, i) => {
                const angle = (i / domainPersonas.length) * 2 * Math.PI;
                const r = 165;
                const nx = 250 + Math.cos(angle - Math.PI / 2) * r;
                const ny = 250 + Math.sin(angle - Math.PI / 2) * r;
                const { status, hits } = getPersonaStatus(report);
                const strokeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#475569';
                const strokeWidth = status === 'ANOMALY' ? 4 : status === 'ELEVATED' ? 2.5 : 1;
                return (
                  <line
                    key={`line-${persona.name}`}
                    x1={250} y1={250} x2={nx} y2={ny}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    opacity={0.7}
                  />
                );
              })}

              {/* Satellite persona nodes */}
              {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona, i) => {
                const { status } = getPersonaStatus(report);
                const fillColor = status === 'ANOMALY' ? '#450a0a' : status === 'ELEVATED' ? '#451a03' : '#1e293b';
                const strokeCol = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#3b82f6';
                return (
                  <g
                    key={persona.name}
                    transform={`translate(${nx}, ${ny})`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedNode(persona)}
                  >
                    <circle r={28} fill={fillColor} stroke={strokeCol} strokeWidth={2} />
                    <text textAnchor="middle" dy={-4} fill="#e2e8f0" fontSize={8} fontWeight="bold">
                      {persona.name.split(' ').slice(-1)[0]}
                    </text>
                    <text textAnchor="middle" dy={8} fill="#94a3b8" fontSize={7}>
                      {persona.role}
                    </text>
                    <text textAnchor="middle" dy={18} fill={strokeCol} fontSize={7} fontWeight="bold">
                      {status}
                    </text>
                  </g>
                );
              })}

              {/* Synthesis Core */}
              <g
                transform="translate(250, 250)"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  if (precursorData?.synthesis) {
                    setSelectedNode({ name: '__synthesis__', role: 'Synthesis Core' });
                  }
                }}
              >
                <circle r={40} fill="#1e1b4b" stroke="#6366f1" strokeWidth={3} />
                <text textAnchor="middle" dy={-8} fill="#a5b4fc" fontSize={9} fontWeight="bold">SYNTHESIS</text>
                <text textAnchor="middle" dy={4} fill="#c7d2fe" fontSize={8}>CORE</text>
                <text textAnchor="middle" dy={16} fill="#818cf8" fontSize={7}>
                  {anomalyCount}/7 anomalous
                </text>
              </g>
            </svg>
          </div>

          {/* Synthesis detail panel override */}
          {selectedNode?.name === '__synthesis__' && (
            <div className="bg-gray-900 border border-indigo-700/50 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-indigo-300">Synthesis Core — Full Analysis</h3>
                <button onClick={() => setSelectedNode(null)} className="text-gray-400 hover:text-white text-lg">&times;</button>
              </div>
              <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
                {precursorData?.synthesis || 'No synthesis available.'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default AilabmodelcomparisonQwenBUsedFor_07;