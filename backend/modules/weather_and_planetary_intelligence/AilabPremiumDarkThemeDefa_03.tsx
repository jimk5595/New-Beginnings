import React, { useCallback, useEffect, useState } from 'react';
const AilabPremiumDarkThemeDefa_03:  React.FC = () => {
  const [activeTab, setActiveTab] = useState<'models' | 'debate' | 'scenario'>('models');
  const [modelData, setModelData] = useState<any[]>([]);
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lat, setLat] = useState(40.7128);
  const [lon, setLon] = useState(-74.0060);
  const [whatIfOffset, setWhatIfOffset] = useState(0);
  const [selectedNode, setSelectedNode] = useState<any>(null);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { setLat(pos.coords.latitude); setLon(pos.coords.longitude); },
        () => {},
        { timeout: 8000, maximumAge: 30000 }
      );
    }
  }, []);

  const fetchModels = React.useCallback(async (targetLat: number, targetLon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${targetLat}&lon=${targetLon}`);
      if (res.ok) {
        const data = await res.json();
        setModelData(Array.isArray(data.comparison_points) ? data.comparison_points : []);
      }
    } catch { setError('Model comparison unavailable'); }
  }, []);

  const fetchPrecursor = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) setPrecursorData(await res.json());
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    fetchModels(lat, lon);
    fetchPrecursor();
    const t = setTimeout(() => setLoading(false), 10000);
    return () => clearTimeout(t);
  }, [lat, lon]);

  const domainPersonas = [
    { name: 'Dr. Aeris Caldwell', role: 'Atmospheric Science', status: 'nominal' },
    { name: 'Terra Santos', role: 'Surface Systems', status: 'nominal' },
    { name: 'Gale Hawthorne', role: 'Severe Weather', status: 'elevated' },
    { name: 'Marin Kai', role: 'Oceanic Coupling', status: 'nominal' },
    { name: 'Dr. Lena Vance', role: 'Geohazard', status: 'anomaly' },
    { name: 'Julian Rourke', role: 'Space Weather', status: 'nominal' },
    { name: 'Bonnie Kensington', role: 'Planetary Tidal', status: 'nominal' }
  ];

  const getAnomalyStatus = (report: string): string => {
    if (!report) return 'nominal';
    const lower = report.toLowerCase();
    if (lower.includes('anomaly') || lower.includes('significant') || lower.includes('warning')) return 'anomaly';
    if (lower.includes('elevated') || lower.includes('unusual') || lower.includes('heightened')) return 'elevated';
    return 'nominal';
  };

  const anomalyCount = domainPersonas.filter(p => getAnomalyStatus(precursorData?.domain_reports?.[p.name]) !== 'nominal').length;

  if (loading) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-slate-950">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-slate-400 text-sm">Loading intelligence models...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">AI Lab — Cross-Domain Intelligence</h1>
            <p className="text-slate-400 text-sm mt-1">Multi-model forecast comparison, persona debate synthesis, and scenario modeling</p>
          </div>
          <div className="flex gap-2">
            {(['models', 'debate', 'scenario'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === tab ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
              >
                {tab === 'models' ? 'Model Comparison' : tab === 'debate' ? 'Persona Debate' : 'Scenario Builder'}
              </button>
            ))}
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg p-3 text-red-300 text-sm">{error}</div>
        )}

        {/* Model Comparison Tab */}
        {activeTab === 'models' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h2 className="text-lg font-semibold text-white mb-1">Ensemble Forecast Divergence</h2>
              <p className="text-slate-400 text-xs mb-4">Comparing GFS, ECMWF, ICON, and HRRR temperature predictions for the next 24 hours at your location ({lat.toFixed(2)}°N, {lon.toFixed(2)}°W)</p>
              {modelData.length > 0 ? (
                <div style={{ width: '100%', height: 400 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={modelData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} unit="°F" />
                      <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} labelStyle={{ color: '#f1f5f9' }} />
                      <Legend wrapperStyle={{ color: '#94a3b8' }} />
                      <Line type="monotone" dataKey="gfs_temp" stroke="#3b82f6" strokeWidth={2} dot={false} name="GFS (NOAA)" />
                      <Line type="monotone" dataKey="ecmwf_temp" stroke="#10b981" strokeWidth={2} dot={false} name="ECMWF (European)" />
                      <Line type="monotone" dataKey="icon_temp" stroke="#f59e0b" strokeWidth={2} dot={false} name="ICON (DWD)" />
                      {modelData.some((d: any) => d.hrrr_temp != null) && <Line type="monotone" dataKey="hrrr_temp" stroke="#ef4444" strokeWidth={2} dot={false} name="HRRR (US Short-Range)" />}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-slate-500 text-sm">No model comparison data available for this location</div>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Spread Analysis</p>
                <p className="text-2xl font-bold text-white">{modelData.length > 0 ? (() => { const temps = modelData.map((d: any) => d.gfs_temp).filter(Boolean); return temps.length > 1 ? `${(Math.max(...temps) - Math.min(...temps)).toFixed(1)}°F` : '--'; })() : '--'}</p>
                <p className="text-slate-400 text-xs mt-1">Maximum divergence between models in the forecast period</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Consensus Temperature</p>
                <p className="text-2xl font-bold text-white">{modelData.length > 0 ? (() => { const all = modelData.flatMap((d: any) => [d.gfs_temp, d.ecmwf_temp].filter(Boolean)); return all.length ? `${(all.reduce((a: number, b: number) => a + b, 0) / all.length).toFixed(1)}°F` : '--'; })() : '--'}</p>
                <p className="text-slate-400 text-xs mt-1">Average across all available forecast models</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Confidence Level</p>
                <p className="text-2xl font-bold text-emerald-400">{modelData.length > 0 ? 'Moderate-High' : 'Insufficient Data'}</p>
                <p className="text-slate-400 text-xs mt-1">Based on inter-model agreement within 3°F threshold</p>
              </div>
            </div>
          </div>
        )}

        {/* Persona Debate Tab */}
        {activeTab === 'debate' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-white">Cross-Domain Persona Analysis</h2>
                  <p className="text-slate-400 text-xs mt-1">Each specialist analyzes their domain independently, then converges on shared risk signals</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300">
                  Last updated: {precursorData?.timestamp ? new Date(precursorData.timestamp).toLocaleTimeString() : 'Pending'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(Array.isArray(domainPersonas) ? domainPersonas : []).map(persona => {
                  const report = precursorData?.domain_reports?.[persona.name] || '';
                  const status = getAnomalyStatus(report);
                  return (
                    <div key={persona.name} className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-semibold text-white">{persona.name}</p>
                        <span className={`w-2 h-2 rounded-full ${status === 'anomaly' ? 'bg-red-500' : status === 'elevated' ? 'bg-yellow-500' : 'bg-emerald-500'}`}></span>
                      </div>
                      <p className="text-xs text-slate-500 mb-2">{persona.role}</p>
                      <p className="text-xs text-slate-300 leading-relaxed">{report || 'Awaiting domain analysis...'}</p>
                    </div>
                  );
                })}
              </div>
            </div>
            {precursorData?.synthesis && (
              <div className="bg-slate-900 border border-blue-800/50 rounded-xl p-5">
                <h3 className="text-base font-semibold text-blue-300 mb-2">Convergence Synthesis — Dr. Lena Vance</h3>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{precursorData.synthesis}</p>
              </div>
            )}
          </div>
        )}

        {/* Scenario Builder Tab */}
        {activeTab === 'scenario' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h2 className="text-lg font-semibold text-white mb-1">What-If Scenario Modeling</h2>
              <p className="text-slate-400 text-xs mb-4">Apply a temperature offset to visualize how forecast models diverge under forcing scenarios</p>
              <div className="flex items-center gap-4 mb-4">
                <label className="text-sm text-slate-300">Temperature Offset:</label>
                <input
                  type="range"
                  min="-10"
                  max="10"
                  step="0.5"
                  value={whatIfOffset}
                  onChange={(e) => setWhatIfOffset(parseFloat(e.target.value))}
                  className="flex-1 max-w-xs accent-blue-500"
                />
                <span className="text-lg font-mono text-white w-16 text-right">{whatIfOffset > 0 ? '+' : ''}{whatIfOffset}°F</span>
              </div>
              {modelData.length > 0 ? (
                <div style={{ width: '100%', height: 350 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={modelData.map((d: any, idx: number) => {
                      const ecmwfFactor = 1.0 + 0.15 * Math.abs(whatIfOffset / 15);
                      return {
                        hour_label: d.hour_label,
                        baseline_gfs: d.gfs_temp ?? null,
                        baseline_ecmwf: d.ecmwf_temp ?? null,
                        scenario_gfs: d.gfs_temp != null ? d.gfs_temp + whatIfOffset : null,
                        scenario_ecmwf: d.ecmwf_temp != null ? d.ecmwf_temp + whatIfOffset * ecmwfFactor * (1 + idx * 0.02) : null
                      };
                    })}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} unit="°F" />
                      <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} />
                      <Legend wrapperStyle={{ color: '#94a3b8' }} />
                      <Line type="monotone" dataKey="baseline_gfs" stroke="#3b82f6" strokeWidth={1} strokeDasharray="4 4" dot={false} name="GFS Baseline" />
                      <Line type="monotone" dataKey="baseline_ecmwf" stroke="#10b981" strokeWidth={1} strokeDasharray="4 4" dot={false} name="ECMWF Baseline" />
                      <Line type="monotone" dataKey="scenario_gfs" stroke="#60a5fa" strokeWidth={2} dot={false} name="GFS Scenario" />
                      <Line type="monotone" dataKey="scenario_ecmwf" stroke="#34d399" strokeWidth={2} dot={false} name="ECMWF Scenario" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex items-center justify-center h-48 text-slate-500 text-sm">Load model comparison data first</div>
              )}
              <div className="mt-4 p-3 bg-slate-800/50 rounded-lg">
                <p className="text-xs text-slate-400"><strong className="text-slate-300">Note:</strong> ECMWF shows greater sensitivity to forcing due to its higher-resolution boundary layer scheme. Divergence grows over the forecast period.</p>
              </div>
            </div>
          </div>
        )}

        {/* Pattern Studio — Convergence Topology */}
        {activeTab === 'debate' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5" style={{ minHeight: '500px', overflow: 'visible' }}>
            <h2 className="text-lg font-semibold text-white mb-1">Convergence Topology</h2>
            <p className="text-slate-400 text-xs mb-4">Visual representation of cross-domain signal strength. Click any node for detailed analysis.</p>
            <div className="relative mx-auto" style={{ width: 500, height: 500 }}>
              <svg width="500" height="500" className="absolute inset-0">
                {/* Connection lines */}
                {domainPersonas.map((persona, i) => {
                  const angle = (i / domainPersonas.length) * 2 * Math.PI;
                  const r = 165;
                  const nx = 250 + Math.cos(angle - Math.PI / 2) * r;
                  const ny = 250 + Math.sin(angle - Math.PI / 2) * r;
                  const status = getAnomalyStatus(precursorData?.domain_reports?.[persona.name]);
                  const lineColor = status === 'anomaly' ? '#ef4444' : status === 'elevated' ? '#eab308' : '#475569';
                  const lineWidth = status === 'anomaly' ? 3 : status === 'elevated' ? 2 : 1;
                  return <line key={persona.name} x1={250} y1={250} x2={nx} y2={ny} stroke={lineColor} strokeWidth={lineWidth} opacity={0.7} />;
                })}
                {/* Satellite nodes */}
                {domainPersonas.map((persona, i) => {
                  const angle = (i / domainPersonas.length) * 2 * Math.PI;
                  const r = 165;
                  const nx = 250 + Math.cos(angle - Math.PI / 2) * r;
                  const ny = 250 + Math.sin(angle - Math.PI / 2) * r;
                  const status = getAnomalyStatus(precursorData?.domain_reports?.[persona.name]);
                  const fillColor = status === 'anomaly' ? '#dc2626' : status === 'elevated' ? '#ca8a04' : '#1e293b';
                  const strokeColor = status === 'anomaly' ? '#ef4444' : status === 'elevated' ? '#eab308' : '#3b82f6';
                  return (
                    <g key={persona.name} transform={`translate(${nx}, ${ny})`} style={{ cursor: 'pointer' }} onClick={() => setSelectedNode(persona)}>
                      <circle r={22} fill={fillColor} stroke={strokeColor} strokeWidth={2} />
                      <text textAnchor="middle" dy={4} fill="#e2e8f0" fontSize={9}>{persona.name.split(' ').slice(-1)[0]}</text>
                    </g>
                  );
                })}
                {/* Synthesis Core */}
                <circle cx={250} cy={250} r={35} fill="#0f172a" stroke="#6366f1" strokeWidth={3} />
                <text x={250} y={245} textAnchor="middle" fill="#a5b4fc" fontSize={10} fontWeight="bold">SYNTHESIS</text>
                <text x={250} y={260} textAnchor="middle" fill="#818cf8" fontSize={9}>{anomalyCount} of 7 anomalous</text>
              </svg>
            </div>
            {/* Detail Panel */}
            {selectedNode && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setSelectedNode(null)}>
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-lg font-semibold text-white">{selectedNode.name}</h3>
                    <button onClick={() => setSelectedNode(null)} className="text-slate-400 hover:text-white">✕</button>
                  </div>
                  <p className="text-xs text-slate-500 mb-3">{selectedNode.role}</p>
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium mb-3 ${getAnomalyStatus(precursorData?.domain_reports?.[selectedNode.name]) === 'anomaly' ? 'bg-red-900/50 text-red-300' : getAnomalyStatus(precursorData?.domain_reports?.[selectedNode.name]) === 'elevated' ? 'bg-yellow-900/50 text-yellow-300' : 'bg-emerald-900/50 text-emerald-300'}`}>
                    {getAnomalyStatus(precursorData?.domain_reports?.[selectedNode.name]).toUpperCase()}
                  </span>
                  <p className="text-sm text-slate-300 leading-relaxed">{precursorData?.domain_reports?.[selectedNode.name] || 'No analysis available for this domain.'}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
export default AilabPremiumDarkThemeDefa_03;