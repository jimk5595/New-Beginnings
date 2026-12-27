import React, { useCallback, useEffect, useRef, useState } from 'react';



const AilabmodelcomparisonLayoutWhatIf_03:  React.FC = () => {
  const [lat, setLat] = React.useState<number>(40.7128);
  const [lon, setLon] = React.useState<number>(-74.0060);
  const [coordsResolved, setCoordsResolved] = React.useState<boolean>(false);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [comparisonPoints, setComparisonPoints] = React.useState<ComparisonPoint[]>([]);
  const [whatIfOffset, setWhatIfOffset] = React.useState<number>(0);
  const [moistureAnomaly, setMoistureAnomaly] = React.useState<number>(0);
  const [windShearFactor, setWindShearFactor] = React.useState<number>(0);
  const [activeTab, setActiveTab] = React.useState<string>('scenario');
  const [precursorData, setPrecursorData] = React.useState<any>(null);
  const [selectedNode, setSelectedNode] = React.useState<PersonaNode | null>(null);
  const [locationLabel, setLocationLabel] = React.useState<string>('New York, NY');
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const fetchModels = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setLoading(false);
      setError('Model comparison timed out — retry');
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${targetLat}&lon=${targetLon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const pts = Array.isArray(data.comparison_points) ? data.comparison_points : [];
      setComparisonPoints(pts);
      if (data.location) setLocationLabel(data.location);
    } catch (e: any) {
      setError(e.message || 'Failed to load model data');
      setComparisonPoints([]);
    } finally {
      setLoading(false);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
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
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        setCoordsResolved(true);
      },
      () => {
        setError('Location access denied — using global model baseline');
        setCoordsResolved(true);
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

  const handleSearch = async () => {
    try {
      if (res.ok) {
        if (Array.isArray(data) && data.length > 0) {
          setLat(data[0].lat);
          setLon(data[0].lon);
        }
      }
    } catch {}
  };

  const getScenarioData = (): ComparisonPoint[] => {
    const ecmwfResponseFactor = 1.0 + 0.15 * Math.abs(whatIfOffset / 15);
    const gfsResponseFactor = 1.0;
    return (Array.isArray(comparisonPoints) ? comparisonPoints : []).map((d, idx) => ({
      ...d,
      gfs_scenario: d.gfs_temp !== null ? +(d.gfs_temp + whatIfOffset * gfsResponseFactor).toFixed(2) : null,
      ecmwf_scenario: d.ecmwf_temp !== null ? +(d.ecmwf_temp + whatIfOffset * ecmwfResponseFactor * (1 + idx * 0.02)).toFixed(2) : null,
      moisture_adjusted: d.gfs_temp !== null ? +(d.gfs_temp + moistureAnomaly * 0.3).toFixed(2) : null,
      wind_shear_adjusted: d.ecmwf_temp !== null ? +(d.ecmwf_temp + windShearFactor * 0.15 * (idx + 1)).toFixed(2) : null
    }));
  };

  const scenarioData = getScenarioData();

  const getNodeStatus = (personaName: string): { status: string; color: string; hits: string[] } => {
    const report = precursorData?.domain_reports?.[personaName] || '';
    const kws = ['anomaly', 'anomalous', 'elevated', 'unusual', 'significant', 'warning', 'heightened'];
    const hits = kws?.filter(k => report.toLowerCase().includes(k));
    if (hits.length >= 2) return { status: 'ANOMALY', color: '#ef4444', hits };
    if (hits.length === 1) return { status: 'ELEVATED', color: '#f59e0b', hits };
    return { status: 'NOMINAL', color: '#10b981', hits };
  };

  const anomalyCount = domainPersonas?.filter(p => getNodeStatus(p.name).status === 'ANOMALY').length;
  const elevatedCount = domainPersonas?.filter(p => getNodeStatus(p.name).status === 'ELEVATED').length;

  const lastUpdated = precursorData?.timestamp
    ? `${Math.round((Date.now() - new Date(precursorData.timestamp).getTime()) / 60000)} minutes ago`
    : 'Pending';

  return (
    <div className="flex flex-col w-full min-h-screen bg-slate-950 text-slate-100 overflow-y-auto">
      {/* Header */}
      <div className="w-full px-6 py-4 border-b border-slate-800 bg-slate-900/80">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
              What-If Scenario Builder
            </h2>
            <p className="text-xs text-slate-400 mt-1">Explore how temperature, moisture, and wind shear anomalies reshape forecast divergence</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
              className="bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-sm text-slate-200 w-48 focus:outline-none focus:border-blue-500"
              placeholder="Search location..."
            />
            <button onClick={handleSearch} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded text-sm font-medium transition-colors">Go</button>
          </div>
        </div>
        {error && (
          <div className="mt-2 px-3 py-2 bg-amber-900/40 border border-amber-700/50 rounded text-amber-300 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => fetchModels(lat, lon)} className="text-amber-200 underline ml-2 hover:text-white">Retry</button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-6 pt-3 border-b border-slate-800">
        {[
          { id: 'scenario', label: 'Scenario Builder' },
          { id: 'debate', label: 'Persona Debate' },
          { id: 'topology', label: 'Pattern Studio' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium rounded-t transition-colors ${activeTab === tab.id ? 'bg-slate-800 text-blue-400 border-b-2 border-blue-500' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent mb-3"></div>
            <p className="text-slate-400 text-sm">Loading intelligence models...</p>
          </div>
        )}

        {!loading && activeTab === 'scenario' && (
          <div className="space-y-6">
            {/* Parameter Controls */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Temperature Anomaly (°F)</label>
                <input
                  type="range"
                  min="-20"
                  max="20"
                  step="0.5"
                  value={whatIfOffset}
                  onChange={(e) => setWhatIfOffset(parseFloat(e.target.value))}
                  className="w-full accent-blue-500"
                />
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-slate-500">-20°F</span>
                  <span className="text-lg font-bold text-blue-400">{whatIfOffset > 0 ? '+' : ''}{typeof whatIfOffset === 'number' ? whatIfOffset.toFixed(1) : '--'}°F</span>
                  <span className="text-xs text-slate-500">+20°F</span>
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Moisture Anomaly (%)</label>
                <input
                  type="range"
                  min="-50"
                  max="50"
                  step="1"
                  value={moistureAnomaly}
                  onChange={(e) => setMoistureAnomaly(parseInt(e.target.value))}
                  className="w-full accent-emerald-500"
                />
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-slate-500">-50%</span>
                  <span className="text-lg font-bold text-emerald-400">{typeof moistureAnomaly === 'number' ? moistureAnomaly : '--'}%</span>
                  <span className="text-xs text-slate-500">+50%</span>
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Wind Shear Factor</label>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={windShearFactor}
                  onChange={(e) => setWindShearFactor(parseFloat(e.target.value))}
                  className="w-full accent-purple-500"
                />
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-slate-500">Calm</span>
                  <span className="text-lg font-bold text-purple-400">{typeof windShearFactor === 'number' ? windShearFactor.toFixed(1) : '--'}</span>
                  <span className="text-xs text-slate-500">Extreme</span>
                </div>
              </div>
            </div>

            {/* Reset button */}
            {(whatIfOffset !== 0 || moistureAnomaly !== 0 || windShearFactor !== 0) && (
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setWhatIfOffset(0); setMoistureAnomaly(0); setWindShearFactor(0); }}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded text-sm transition-colors"
                >
                  Reset to Baseline
                </button>
                <span className="text-xs text-slate-500">
                  Active scenario: Temp {whatIfOffset > 0 ? '+' : ''}{whatIfOffset.toFixed(1)}°F · Moisture {moistureAnomaly > 0 ? '+' : ''}{moistureAnomaly}% · Shear {windShearFactor.toFixed(1)}x
                </span>
              </div>
            )}

            {/* Scenario Divergence Chart */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Scenario Forecast Divergence — GFS vs ECMWF Response</h3>
              {Array.isArray(scenarioData) && scenarioData.length > 0 ? (
                <div style={{ width: '100%', height: 400 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={scenarioData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="hour_label" tick={{ fill: '#94a3b8', fontSize: 11 }} interval={2} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} unit="°F" />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8, color: '#e2e8f0' }}
                        labelStyle={{ color: '#94a3b8' }}
                      />
                      <Legend wrapperStyle={{ color: '#94a3b8', fontSize: 12 }} />
                      <Line type="monotone" dataKey="gfs_temp" name="GFS Baseline" stroke="#3b82f6" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="ecmwf_temp" name="ECMWF Baseline" stroke="#f59e0b" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="gfs_scenario" name="GFS Scenario" stroke="#3b82f6" strokeWidth={2.5} strokeDasharray="6 3" dot={false} />
                      <Line type="monotone" dataKey="ecmwf_scenario" name="ECMWF Scenario" stroke="#f59e0b" strokeWidth={2.5} strokeDasharray="6 3" dot={false} />
                      <Line type="monotone" dataKey="moisture_adjusted" name="Moisture Adjusted" stroke="#10b981" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                      <Line type="monotone" dataKey="wind_shear_adjusted" name="Wind Shear Adjusted" stroke="#a855f7" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ height: 400 }} className="flex items-center justify-center text-slate-500 text-sm">
                  Awaiting model telemetry — adjust parameters or retry connection
                </div>
              )}
            </div>

            {/* Model Spread Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(() => {
                const latest = scenarioData[scenarioData.length - 1];
                if (!latest) return null;
                const gfsBase = typeof latest.gfs_temp === 'number' ? latest.gfs_temp : null;
                const ecmwfBase = typeof latest.ecmwf_temp === 'number' ? latest.ecmwf_temp : null;
                const spread = gfsBase !== null && ecmwfBase !== null ? Math.abs(gfsBase - ecmwfBase) : null;
                const gfsScen = typeof latest.gfs_scenario === 'number' ? latest.gfs_scenario : null;
                const ecmwfScen = typeof latest.ecmwf_scenario === 'number' ? latest.ecmwf_scenario : null;
                const scenSpread = gfsScen !== null && ecmwfScen !== null ? Math.abs(gfsScen - ecmwfScen) : null;
                return (
                  <>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 text-center">
                      <p className="text-xs text-slate-500 uppercase">Baseline Spread</p>
                      <p className="text-xl font-bold text-amber-400 mt-1">{spread !== null ? spread.toFixed(1) + '°F' : '--'}</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 text-center">
                      <p className="text-xs text-slate-500 uppercase">Scenario Spread</p>
                      <p className="text-xl font-bold text-red-400 mt-1">{scenSpread !== null ? scenSpread.toFixed(1) + '°F' : '--'}</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 text-center">
                      <p className="text-xs text-slate-500 uppercase">Divergence Delta</p>
                      <p className="text-xl font-bold text-purple-400 mt-1">{scenSpread !== null && spread !== null ? (scenSpread - spread).toFixed(1) + '°F' : '--'}</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 text-center">
                      <p className="text-xs text-slate-500 uppercase">Confidence Impact</p>
                      <p className="text-xl font-bold text-blue-400 mt-1">
                        {scenSpread !== null && spread !== null ? (scenSpread > spread ? 'Reduced' : scenSpread < spread ? 'Improved' : 'Neutral') : '--'}
                      </p>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Interpretation Panel */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-2">Scenario Interpretation</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {whatIfOffset === 0 && moistureAnomaly === 0 && windShearFactor === 0
                  ? 'Adjust the sliders above to explore how temperature anomalies, moisture changes, and wind shear would affect forecast model divergence. The ECMWF model responds more aggressively at longer lead times due to its higher-resolution boundary layer scheme.'
                  : `Current scenario applies a ${whatIfOffset > 0 ? '+' : ''}${whatIfOffset.toFixed(1)}°F temperature offset with ${moistureAnomaly > 0 ? '+' : ''}${moistureAnomaly}% moisture anomaly and ${windShearFactor.toFixed(1)}x wind shear factor. ECMWF shows ${(100 * (1.0 + 0.15 * Math.abs(whatIfOffset / 15))).toFixed(0)}% response amplification relative to GFS, with divergence growing across the forecast horizon. ${Math.abs(whatIfOffset) > 10 ? 'Large anomalies may push models beyond their training envelopes, reducing confidence in long-range projections.' : 'Moderate perturbations remain within typical model uncertainty bounds.'}`
                }
              </p>
            </div>
          </div>
        )}

        {!loading && activeTab === 'debate' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-300">Cross-Domain Persona Analysis</h3>
              <span className="text-xs text-slate-500">Last updated: {lastUpdated}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(Array.isArray(domainPersonas) ? domainPersonas : []).map(persona => {
                const nodeStatus = getNodeStatus(persona.name);
                return (
                  <div key={persona.name} className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-white">{persona.name}</p>
                        <p className="text-xs text-slate-500">{persona.role}</p>
                      </div>
                      <span
                        className="text-xs font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: nodeStatus.color + '20', color: nodeStatus.color }}
                      >
                        {nodeStatus.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-4">
                      {report || 'Awaiting domain analysis...'}
                    </p>
                    {nodeStatus.hits.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {(Array.isArray(nodeStatus.hits) ? nodeStatus.hits : []).map((kw: string) => (
                          <span key={kw} className="text-[10px] bg-red-900/30 text-red-400 px-1.5 py-0.5 rounded">{kw}</span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {precursorData?.synthesis && (
              <div className="bg-slate-900 border border-blue-800/40 rounded-lg p-4 mt-4">
                <h4 className="text-sm font-semibold text-blue-400 mb-2">Synthesis — Dr. Lena Vance</h4>
                <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{precursorData.synthesis}</p>
              </div>
            )}
          </div>
        )}

        {!loading && activeTab === 'topology' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-300">Convergence Topology</h3>
              <span className="text-xs text-slate-500">{anomalyCount} of 7 domains showing anomalies · {elevatedCount} elevated</span>
            </div>
            <div style={{ minHeight: '500px', overflow: 'visible' }} className="relative flex items-center justify-center">
              <svg width="500" height="500" viewBox="0 0 500 500" className="mx-auto">
                {/* Synthesis Core */}
                <circle cx="250" cy="250" r="40" fill="#1e293b" stroke="#3b82f6" strokeWidth="3" />
                <text x="250" y="245" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold">SYNTHESIS</text>
                <text x="250" y="260" textAnchor="middle" fill="#64748b" fontSize="9">CORE</text>
                <text x="250" y="275" textAnchor="middle" fill={anomalyCount > 0 ? '#ef4444' : '#10b981'} fontSize="9">
                  {anomalyCount} of 7 anomalous
                </text>

                {/* Satellite nodes and connectors */}
                {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona, i) => {
                  const angle = (i / domainPersonas.length) * 2 * Math.PI;
                  const r = 165;
                  const nx = 250 + Math.cos(angle - Math.PI / 2) * r;
                  const ny = 250 + Math.sin(angle - Math.PI / 2) * r;
                  const ns = getNodeStatus(persona.name);
                  const strokeWidth = ns.status === 'ANOMALY' ? 4 : ns.status === 'ELEVATED' ? 2.5 : 1;
                  const strokeColor = ns.status === 'ANOMALY' ? '#ef4444' : ns.status === 'ELEVATED' ? '#f59e0b' : '#475569';
                  return (
                    <g key={persona.name}>
                      <line x1="250" y1="250" x2={nx} y2={ny} stroke={strokeColor} strokeWidth={strokeWidth} opacity={0.6} />
                      <g transform={`translate(${nx}, ${ny})`} style={{ cursor: 'pointer' }} onClick={() => setSelectedNode(persona)}>
                        <circle r="28" fill="#1e293b" stroke={ns.color} strokeWidth="2" />
                        <text textAnchor="middle" dy="-4" fill="#e2e8f0" fontSize="8" fontWeight="bold">
                          {persona.name.split(' ').slice(-1)[0]}
                        </text>
                        <text textAnchor="middle" dy="8" fill={ns.color} fontSize="7">
                          {ns.status}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Detail panel via portal-like overlay */}
            {selectedNode && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setSelectedNode(null)}>
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-base font-bold text-white">{selectedNode.name}</h4>
                      <p className="text-xs text-slate-400">{selectedNode.role}</p>
                    </div>
                    <button onClick={() => setSelectedNode(null)} className="text-slate-400 hover:text-white text-xl leading-none">&times;</button>
                  </div>
                  {(() => {
                    return (
                      <>
                        <div className="mb-3">
                          <span
                            className="text-xs font-bold px-2 py-1 rounded-full"
                            style={{ backgroundColor: ns.color + '20', color: ns.color }}
                          >
                            {ns.status}
                          </span>
                          {ns.hits.length > 0 && (
                            <span className="ml-2 text-xs text-slate-500">Signals: {ns.hits?.join(', ')}</span>
                          )}
                        </div>
                        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{report}</p>
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Synthesis detail on core click */}
            {precursorData?.synthesis && (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-blue-400 mb-2">Full Convergence Synthesis</h4>
                <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{precursorData.synthesis}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
export default AilabmodelcomparisonLayoutWhatIf_03;