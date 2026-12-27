import React, { useCallback, useEffect, useState } from 'react';



const AilabmodelcomparisonLayoutPatter_04:  React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('compare');
  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [coordsResolved, setCoordsResolved] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [comparisonPoints, setComparisonPoints] = useState<ComparisonPoint[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [whatIfOffset, setWhatIfOffset] = useState<number>(0);
  const [selectedNode, setSelectedNode] = useState<PersonaNode | null>(null);
  const [scenarioData, setScenarioData] = useState<ScenarioPoint[]>([]);
  const [llmSynthesis, setLlmSynthesis] = useState<string | null>(null);
  const [synthesisLoading, setSynthesisLoading] = useState<boolean>(false);

  interface ComparisonPoint {
    hour_label: string;
    gfs_temp: number | null;
    ecmwf_temp: number | null;
    icon_temp: number | null;
    hrrr_temp: number | null;
  }

  interface ScenarioPoint {
    hour_label: string;
    gfs_base: number | null;
    ecmwf_base: number | null;
    gfs_scenario: number | null;
    ecmwf_scenario: number | null;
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

  const fetchModels = React.useCallback(async (fetchLat: number, fetchLon: number) => {
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      setLoading(false);
      setError('Model comparison timed out — retry');
    }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${fetchLat}&lon=${fetchLon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const points = Array.isArray(data.comparison_points) ? data.comparison_points : [];
      setComparisonPoints(points);
    } catch (e: any) {
      setError(e?.message || 'Failed to load model data');
    } finally {
      clearTimeout(timer);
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

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        setCoordsResolved(true);
      },
      () => {
        setCoordsResolved(true);
        setError('Location access denied — using global model baseline');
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

  useEffect(() => {
    if (Array.isArray(comparisonPoints) && comparisonPoints.length > 0 && whatIfOffset !== 0) {
      const ecmwfResponseFactor = 1.0 + 0.15 * Math.abs(whatIfOffset / 15);
      const gfsResponseFactor = 1.0;
      const scenario = comparisonPoints?.map((d, idx) => ({
        hour_label: d.hour_label,
        gfs_base: typeof d.gfs_temp === 'number' ? d.gfs_temp : null,
        ecmwf_base: typeof d.ecmwf_temp === 'number' ? d.ecmwf_temp : null,
        gfs_scenario: typeof d.gfs_temp === 'number' ? +(d.gfs_temp + whatIfOffset * gfsResponseFactor).toFixed(1) : null,
        ecmwf_scenario: typeof d.ecmwf_temp === 'number' ? +(d.ecmwf_temp + whatIfOffset * ecmwfResponseFactor * (1 + idx * 0.02)).toFixed(1) : null
      }));
      setScenarioData(scenario);
    } else if (whatIfOffset === 0) {
      setScenarioData([]);
    }
  }, [comparisonPoints, whatIfOffset]);

  const requestSynthesis = async () => {
    setSynthesisLoading(true);
    try {
      if (res.ok) {
        setLlmSynthesis(data.synthesis || '');
      }
    } catch {}
    setSynthesisLoading(false);
  };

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
    const badgeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#10b981';
    return ReactDOM.createPortal(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60" onClick={() => setSelectedNode(null)}>
        <div className="bg-slate-800 border border-slate-600 rounded-xl p-6 max-w-lg w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-bold text-white">{selectedNode.name}</h3>
              <p className="text-sm text-slate-400">{selectedNode.role} Specialist</p>
            </div>
            <button onClick={() => setSelectedNode(null)} className="text-slate-400 hover:text-white text-xl font-bold">×</button>
          </div>
          <span className="inline-block px-3 py-1 rounded-full text-xs font-bold mb-3" style={{ backgroundColor: badgeColor, color: '#fff' }}>{status}</span>
          {hits.length > 0 && (
            <p className="text-xs text-slate-400 mb-3">Detected keywords: {hits.join(', ')}</p>
          )}
          <div className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">{report}</div>
        </div>
      </div>,
      document.body
    );
  };

  const renderCompareTab = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-white">Ensemble Forecast Divergence</h3>
        <button onClick={requestSynthesis} disabled={synthesisLoading} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium text-white disabled:opacity-50">
          {synthesisLoading ? 'Analyzing...' : 'Which Model Should I Trust?'}
        </button>
      </div>
      {error && (
        <div className="bg-yellow-900/40 border border-yellow-700 rounded-lg p-3 text-sm text-yellow-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => fetchModels(lat, lon)} className="ml-3 px-3 py-1 bg-yellow-700 rounded text-white text-xs">Retry</button>
        </div>
      )}
      {loading ? (
        <div style={{ height: 400 }} className="flex items-center justify-center text-slate-400">Loading intelligence models...</div>
      ) : Array.isArray(comparisonPoints) && comparisonPoints.length > 0 ? (
        <div style={{ width: '100%', height: 400 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={comparisonPoints}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="hour_label" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} label={{ value: '°F', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8, color: '#e2e8f0' }} />
              <Legend />
              <Line type="monotone" dataKey="gfs_temp" name="GFS" stroke="#3b82f6" strokeWidth={2} dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="ecmwf_temp" name="ECMWF" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="icon_temp" name="ICON" stroke="#10b981" strokeWidth={2} dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="hrrr_temp" name="HRRR" stroke="#a855f7" strokeWidth={2} dot={false} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ height: 400 }} className="flex items-center justify-center text-slate-500">Awaiting model telemetry</div>
      )}
      {llmSynthesis && (
        <div className="bg-slate-800/60 border border-slate-700 rounded-lg p-4 mt-4">
          <h4 className="text-sm font-semibold text-blue-400 mb-2">LLM Synthesis</h4>
          <p className="text-sm text-slate-300 whitespace-pre-wrap">{llmSynthesis}</p>
        </div>
      )}
    </div>
  );

  const renderScenarioTab = () => (
    <div className="space-y-6">
      <h3 className="text-xl font-bold text-white">What-If Scenario Builder</h3>
      <div className="flex items-center gap-4">
        <label className="text-sm text-slate-400">Temperature Offset:</label>
        <input type="range" min={-15} max={15} step={0.5} value={whatIfOffset} onChange={e => setWhatIfOffset(parseFloat(e.target.value))} className="w-64 accent-blue-500" />
        <span className="text-lg font-mono text-white">{whatIfOffset > 0 ? '+' : ''}{whatIfOffset.toFixed(1)}°F</span>
      </div>
      {Array.isArray(comparisonPoints) && comparisonPoints.length > 0 ? (
        <div style={{ width: '100%', height: 400 }}>
          <ResponsiveContainer width="100%" height="100%">
            <RechartsBarChart data={scenarioData.length > 0 ? scenarioData : comparisonPoints?.map(d => ({
              hour_label: d.hour_label,
              gfs_scenario: typeof d.gfs_temp === 'number' ? d.gfs_temp : null,
              ecmwf_scenario: typeof d.ecmwf_temp === 'number' ? d.ecmwf_temp : null
            }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="hour_label" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8, color: '#e2e8f0' }} />
              <Legend />
              <Bar dataKey="gfs_scenario" name="GFS Scenario" fill="#3b82f6" radius={[2, 2, 0, 0]} />
              <Bar dataKey="ecmwf_scenario" name="ECMWF Scenario" fill="#f59e0b" radius={[2, 2, 0, 0]} />
            </RechartsBarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ height: 400 }} className="flex items-center justify-center text-slate-500">Awaiting base model data for scenario generation</div>
      )}
      <p className="text-xs text-slate-500">ECMWF responds with a higher boundary-layer sensitivity factor that grows across the forecast horizon, producing visible divergence from GFS at larger offsets.</p>
    </div>
  );

  const renderDebateTab = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-white">Persona Debate — Cross-Domain Analysis</h3>
        <span className="text-xs text-slate-500">Last updated: {lastUpdated}</span>
      </div>
      {!precursorData ? (
        <div className="text-slate-400 py-8 text-center">Running 7-persona convergence pipeline...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(Array.isArray(domainPersonas) ? domainPersonas : []).map(persona => {
            const { status } = getPersonaStatus(report);
            const borderColor = status === 'ANOMALY' ? 'border-red-500' : status === 'ELEVATED' ? 'border-yellow-500' : 'border-slate-700';
            return (
              <div key={persona.name} className={`bg-slate-800/60 border ${borderColor} rounded-lg p-4 cursor-pointer hover:border-blue-500 transition-colors`} onClick={() => setSelectedNode(persona)}>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-bold text-white">{persona.name}</h4>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${status === 'ANOMALY' ? 'bg-red-500/20 text-red-400' : status === 'ELEVATED' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{status}</span>
                </div>
                <p className="text-xs text-slate-400 mb-2">{persona.role}</p>
                <p className="text-sm text-slate-300 line-clamp-3">{report}</p>
              </div>
            );
          })}
        </div>
      )}
      {precursorData?.synthesis && (
        <div className="bg-slate-800/80 border border-indigo-700 rounded-lg p-5 mt-4">
          <h4 className="text-base font-bold text-indigo-400 mb-3">Cross-Domain Synthesis — Dr. Lena Vance</h4>
          <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{precursorData.synthesis}</p>
        </div>
      )}
    </div>
  );

  const renderPatternStudioTab = () => {
    const r = 165;
    const cx = 250;
    const cy = 250;
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-white">Convergence Topology — Pattern Studio</h3>
          <span className="text-xs text-slate-500">{anomalyCount} of 7 domains showing anomalies</span>
        </div>
        <div style={{ minHeight: '500px', overflow: 'visible' }} className="relative flex items-center justify-center">
          <svg width="500" height="500" viewBox="0 0 500 500" className="mx-auto">
            {/* Synthesis Core */}
            <circle cx={cx} cy={cy} r={40} fill="#1e293b" stroke="#6366f1" strokeWidth={3} style={{ cursor: 'pointer' }} onClick={() => {
              if (precursorData?.synthesis) {
                setSelectedNode({ name: 'SYNTHESIS CORE', role: 'Cross-Domain Convergence' });
              }
            }} />
            <text x={cx} y={cy - 8} textAnchor="middle" fill="#a5b4fc" fontSize={10} fontWeight="bold">SYNTHESIS</text>
            <text x={cx} y={cy + 6} textAnchor="middle" fill="#a5b4fc" fontSize={10} fontWeight="bold">CORE</text>
            <text x={cx} y={cy + 20} textAnchor="middle" fill="#94a3b8" fontSize={9}>{anomalyCount}/7 anomalous</text>

            {/* Satellite nodes */}
            {(Array.isArray(domainPersonas) ? domainPersonas : []).map((persona, i) => {
              const angle = (i / domainPersonas.length) * 2 * Math.PI;
              const nx = cx + Math.cos(angle - Math.PI / 2) * r;
              const ny = cy + Math.sin(angle - Math.PI / 2) * r;
              const { status, hits } = getPersonaStatus(report);
              const strokeColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#3b82f6';
              const lineWidth = status === 'ANOMALY' ? 4 : status === 'ELEVATED' ? 2.5 : 1;
              const lineColor = status === 'ANOMALY' ? '#ef4444' : status === 'ELEVATED' ? '#f59e0b' : '#475569';
              return (
                <g key={persona.name}>
                  {/* Connector line */}
                  <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={lineColor} strokeWidth={lineWidth} opacity={0.7} />
                  {/* Node */}
                  <g transform={`translate(${nx}, ${ny})`} style={{ cursor: 'pointer' }} onClick={() => setSelectedNode(persona)}>
                    <circle r={28} fill="#1e293b" stroke={strokeColor} strokeWidth={2} />
                    <text textAnchor="middle" dy={-4} fill="#e2e8f0" fontSize={9} fontWeight="bold">{persona.name.split(' ').slice(-1)[0]}</text>
                    <text textAnchor="middle" dy={10} fill="#94a3b8" fontSize={7}>{persona.role}</text>
                    {status !== 'NOMINAL' && (
                      <circle r={6} cx={20} cy={-20} fill={status === 'ANOMALY' ? '#ef4444' : '#f59e0b'} />
                    )}
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
        <p className="text-xs text-slate-500 text-center">Click any node to view its domain report and signal analysis. Line thickness indicates signal strength.</p>
      </div>
    );
  };

  const tabs = [
    { id: 'compare', label: 'Model Comparison' },
    { id: 'scenario', label: 'Scenario Builder' },
    { id: 'debate', label: 'Persona Debate' },
    { id: 'pattern', label: 'Pattern Studio' }
  ];

  return (
    <div className="min-h-screen w-full bg-slate-900 overflow-y-auto">
      <div className="max-w-6xl mx-auto px-6 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-white mb-1">AI Lab & Model Comparison</h2>
          <p className="text-sm text-slate-400">Transparent multi-model ensemble analysis with cross-domain persona synthesis</p>
        </div>

        <div className="flex gap-2 mb-8 border-b border-slate-700 pb-3">
          {(Array.isArray(tabs) ? tabs : []).map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'compare' && renderCompareTab()}
        {activeTab === 'scenario' && renderScenarioTab()}
        {activeTab === 'debate' && renderDebateTab()}
        {activeTab === 'pattern' && renderPatternStudioTab()}
      </div>
      {renderDetailPanel()}
    </div>
  );
};
export default AilabmodelcomparisonLayoutPatter_04;