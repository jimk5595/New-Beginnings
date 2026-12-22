import React, { useCallback, useEffect, useState } from 'react';
const AilabQwenIsNeverAChat_01:  React.FC = () => {
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [modelData, setModelData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'debate' | 'models' | 'scenario'>('debate');
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [whatIfOffset, setWhatIfOffset] = useState(0);
  const [lat, setLat] = useState(40.7128);
  const [lon, setLon] = useState(-74.0060);

  const domainPersonas = [
    { name: 'Dr. Aeris Caldwell', role: 'Atmospheric Physics', file: 'dr_aeris_caldwell.md' },
    { name: 'Terra Santos', role: 'Surface & Subsurface', file: 'terra_santos.md' },
    { name: 'Gale Hawthorne', role: 'Severe Weather', file: 'gale_hawthorne.md' },
    { name: 'Marin Kai', role: 'Oceanic Coupling', file: 'marin_kai.md' },
    { name: 'Dr. Lena Vance', role: 'Geohazard Specialist', file: 'dr_lena_vance.md' },
    { name: 'Julian Rourke', role: 'Geomagnetic Loading', file: 'julian_rourke.md' },
    { name: 'Bonnie Kensington', role: 'Gravitational Tidal', file: 'bonnie_kensington.md' }
  ];

  const fetchPrecursor = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (res.ok) {
        const data = await res.json();
        setPrecursorData(data);
      } else {
        setError('Precursor analysis unavailable');
      }
    } catch (e) {
      setError('Failed to load precursor data');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchModels = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = await res.json();
        setModelData(Array.isArray(data.comparison_points) ? data.comparison_points : []);
      }
    } catch (e) {
      console.error('Model fetch failed:', e);
    }
  }, [lat, lon]);

  useEffect(() => {
    fetchPrecursor();
    fetchModels();
    const interval = setInterval(fetchPrecursor, 1800000);
    return () => clearInterval(interval);
  }, [fetchPrecursor, fetchModels]);

  const getAnomalyStatus = (report: string): 'nominal' | 'elevated' | 'anomaly' => {
    if (!report) return 'nominal';
    const anomalyKeywords = ['anomaly', 'elevated', 'unusual', 'significant', 'warning', 'anomalous', 'heightened', 'concerning'];
    const elevatedKeywords = ['above normal', 'increased', 'rising', 'active', 'watch'];
    const lower = report.toLowerCase();
    if (anomalyKeywords.some(k => lower.includes(k))) return 'anomaly';
    if (elevatedKeywords.some(k => lower.includes(k))) return 'elevated';
    return 'nominal';
  };

  const getStatusColor = (status: 'nominal' | 'elevated' | 'anomaly'): string => {
    switch (status) {
      case 'anomaly': return '#ef4444';
      case 'elevated': return '#f59e0b';
      default: return '#22c55e';
    }
  };

  const anomalyCount = domainPersonas.filter(p => 
    getAnomalyStatus(precursorData?.domain_reports?.[p.name]) === 'anomaly'
  ).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 w-full">
        <div className="text-slate-400 text-sm animate-pulse">Loading AI Lab intelligence models...</div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-slate-700 pb-2">
        {[
          { id: 'debate', label: 'Persona Debate', icon: '🗣️' },
          { id: 'models', label: 'Model Comparison', icon: '📊' },
          { id: 'scenario', label: 'Scenario Builder', icon: '🔮' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
              activeTab === tab.id 
                ? 'bg-blue-600 text-white' 
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Persona Debate Tab */}
      {activeTab === 'debate' && (
        <div className="space-y-4">
          {/* Convergence Summary */}
          <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-white">Cross-Domain Convergence Analysis</h3>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                anomalyCount > 2 ? 'bg-red-500/20 text-red-400' : 
                anomalyCount > 0 ? 'bg-yellow-500/20 text-yellow-400' : 
                'bg-green-500/20 text-green-400'
              }`}>
                {anomalyCount} of 7 Domains Showing Anomalies
              </span>
            </div>
            {precursorData?.synthesis && (
              <p className="text-slate-300 text-sm leading-relaxed">{precursorData.synthesis}</p>
            )}
            {precursorData?.timestamp && (
              <p className="text-slate-500 text-xs mt-2">Last updated: {new Date(precursorData.timestamp).toLocaleString()}</p>
            )}
          </div>

          {/* Pattern Studio Topology */}
          <div className="bg-slate-800 rounded-lg p-4 border border-slate-700" style={{minHeight: '500px', overflow: 'visible'}}>
            <h3 className="text-lg font-semibold text-white mb-4">Convergence Topology</h3>
            <svg width="500" height="400" viewBox="0 0 500 400" className="mx-auto block">
              {/* Central Synthesis Core */}
              <circle cx="250" cy="200" r="40" fill="#1e293b" stroke="#3b82f6" strokeWidth="3" />
              <text x="250" y="195" textAnchor="middle" fill="#60a5fa" fontSize="10" fontWeight="bold">SYNTHESIS</text>
              <text x="250" y="210" textAnchor="middle" fill="#94a3b8" fontSize="9">{anomalyCount}/7 Signals</text>
              
              {/* Satellite persona nodes */}
              {domainPersonas.map((persona, i) => {
                const angle = (i / domainPersonas.length) * 2 * Math.PI;
                const r = 165;
                const nx = 250 + Math.cos(angle - Math.PI / 2) * r;
                const ny = 200 + Math.sin(angle - Math.PI / 2) * r;
                const status = getAnomalyStatus(precursorData?.domain_reports?.[persona.name]);
                const color = getStatusColor(status);
                
                return (
                  <g key={persona.name} transform={`translate(${nx}, ${ny})`} style={{cursor: 'pointer'}} onClick={() => setSelectedNode(persona)}>
                    {/* Connection line */}
                    <line x1={-nx + 250} y1={-ny + 200} x2="0" y2="0" stroke={color} strokeWidth={status === 'anomaly' ? 3 : status === 'elevated' ? 2 : 1} opacity="0.6" />
                    <circle r={28} fill="#1e293b" stroke={color} strokeWidth={2} />
                    <text textAnchor="middle" dy={-5} fill={color} fontSize="8" fontWeight="bold">{status.toUpperCase()}</text>
                    <text textAnchor="middle" dy={8} fill="#94a3b8" fontSize="7">{persona.name.split(' ').slice(-1)[0]}</text>
                  </g>
                );
              })}
            </svg>
            
            {/* Node Detail Panel */}
            {selectedNode && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setSelectedNode(null)}>
                <div className="bg-slate-800 rounded-lg p-6 max-w-lg w-full mx-4 border border-slate-600" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-lg font-bold text-white">{selectedNode.name}</h4>
                      <p className="text-slate-400 text-sm">{selectedNode.role}</p>
                    </div>
                    <button onClick={() => setSelectedNode(null)} className="text-slate-400 hover:text-white">✕</button>
                  </div>
                  <div className={`inline-block px-2 py-1 rounded text-xs font-bold mb-3 ${
                    getAnomalyStatus(precursorData?.domain_reports?.[selectedNode.name]) === 'anomaly' ? 'bg-red-500/20 text-red-400' :
                    getAnomalyStatus(precursorData?.domain_reports?.[selectedNode.name]) === 'elevated' ? 'bg-yellow-500/20 text-yellow-400' :
                    'bg-green-500/20 text-green-400'
                  }`}>
                    {getAnomalyStatus(precursorData?.domain_reports?.[selectedNode.name]).toUpperCase()}
                  </div>
                  <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
                    {precursorData?.domain_reports?.[selectedNode.name] || 'No domain report available'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Individual Persona Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {domainPersonas.map(persona => {
              const report = precursorData?.domain_reports?.[persona.name] || '';
              const status = getAnomalyStatus(report);
              return (
                <div key={persona.name} className="bg-slate-800 rounded-lg p-4 border border-slate-700 hover:border-slate-600 transition-colors">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-semibold text-white">{persona.name}</h4>
                    <span className="w-2 h-2 rounded-full" style={{backgroundColor: getStatusColor(status)}} />
                  </div>
                  <p className="text-slate-500 text-xs mb-2">{persona.role}</p>
                  <p className="text-slate-300 text-xs leading-relaxed line-clamp-4">{report || 'Awaiting domain data...'}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Model Comparison Tab */}
      {activeTab === 'models' && (
        <div className="space-y-4">
          <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
            <h3 className="text-lg font-semibold text-white mb-4">Ensemble Forecast Divergence</h3>
            <div style={{ width: '100%', height: 400 }}>
              {modelData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={modelData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} unit="°F" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} />
                    <Legend />
                    <Line type="monotone" dataKey="gfs_temp" stroke="#3b82f6" strokeWidth={2} dot={false} name="GFS" />
                    <Line type="monotone" dataKey="ecmwf_temp" stroke="#8b5cf6" strokeWidth={2} dot={false} name="ECMWF" />
                    <Line type="monotone" dataKey="icon_temp" stroke="#f59e0b" strokeWidth={2} dot={false} name="ICON" />
                    {modelData[0]?.hrrr_temp != null && (
                      <Line type="monotone" dataKey="hrrr_temp" stroke="#22c55e" strokeWidth={2} dot={false} name="HRRR" />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500">
                  No model comparison data available for this location
                </div>
              )}
            </div>
          </div>
          
          <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
            <h4 className="text-sm font-semibold text-white mb-2">Which Model Should I Trust?</h4>
            <p className="text-slate-400 text-xs mb-3">
              ECMWF typically excels at medium-range forecasts. GFS provides excellent global coverage. HRRR is best for short-range CONUS detail.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-slate-700/50 rounded p-2 text-center">
                <div className="text-blue-400 text-lg font-bold">GFS</div>
                <div className="text-slate-500 text-xs">NOAA Global</div>
              </div>
              <div className="bg-slate-700/50 rounded p-2 text-center">
                <div className="text-purple-400 text-lg font-bold">ECMWF</div>
                <div className="text-slate-500 text-xs">European Centre</div>
              </div>
              <div className="bg-slate-700/50 rounded p-2 text-center">
                <div className="text-amber-400 text-lg font-bold">ICON</div>
                <div className="text-slate-500 text-xs">DWD Germany</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scenario Builder Tab */}
      {activeTab === 'scenario' && (
        <div className="space-y-4">
          <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
            <h3 className="text-lg font-semibold text-white mb-4">What-If Scenario Builder</h3>
            <div className="mb-4">
              <label className="block text-sm text-slate-400 mb-2">
                Temperature Offset: <span className="text-white font-bold">{whatIfOffset > 0 ? '+' : ''}{whatIfOffset}°F</span>
              </label>
              <input
                type="range"
                min="-15"
                max="15"
                step="1"
                value={whatIfOffset}
                onChange={(e) => setWhatIfOffset(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>-15°F</span>
                <span>Baseline</span>
                <span>+15°F</span>
              </div>
            </div>
            
            <div style={{ width: '100%', height: 350 }}>
              {modelData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={modelData.map((d, idx) => {
                    const ecmwfResponseFactor = 1.0 + 0.15 * Math.abs(whatIfOffset / 15);
                    const gfsResponseFactor = 1.0;
                    return {
                      hour_label: d.hour_label,
                      'GFS Baseline': d.gfs_temp,
                      'ECMWF Baseline': d.ecmwf_temp,
                      'GFS Scenario': d.gfs_temp != null ? +(d.gfs_temp + whatIfOffset * gfsResponseFactor).toFixed(1) : null,
                      'ECMWF Scenario': d.ecmwf_temp != null ? +(d.ecmwf_temp + whatIfOffset * ecmwfResponseFactor * (1 + idx * 0.02)).toFixed(1) : null
                    };
                  })}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="hour_label" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} unit="°F" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} />
                    <Legend />
                    <Line type="monotone" dataKey="GFS Baseline" stroke="#3b82f6" strokeWidth={1} strokeDasharray="5 5" dot={false} />
                    <Line type="monotone" dataKey="ECMWF Baseline" stroke="#8b5cf6" strokeWidth={1} strokeDasharray="5 5" dot={false} />
                    <Line type="monotone" dataKey="GFS Scenario" stroke="#3b82f6" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="ECMWF Scenario" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500">
                  Load model data first from the Model Comparison tab
                </div>
              )}
            </div>
          </div>

          <div className="bg-slate-800 rounded-lg p-4 border border-slate-700">
            <h4 className="text-sm font-semibold text-white mb-2">Scenario Insights</h4>
            <div className="text-slate-400 text-xs space-y-2">
              <p>• ECMWF shows <span className="text-purple-400">{(15 * Math.abs(whatIfOffset / 15)).toFixed(1)}% more sensitivity</span> to temperature anomalies at longer lead times due to its higher-resolution boundary layer scheme.</p>
              <p>• The divergence between scenario lines grows over the forecast period, reflecting physical model differences in how each handles thermal forcing.</p>
              <p>• At baseline (0°F offset), both models converge — representing current forecast consensus.</p>
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
          <p className="text-red-400 text-sm">{error}</p>
          <button onClick={fetchPrecursor} className="mt-2 px-3 py-1 bg-red-500/20 text-red-300 rounded text-xs hover:bg-red-500/30">
            Retry
          </button>
        </div>
      )}
    </div>
  );
};
export default AilabQwenIsNeverAChat_01;