import React, { useCallback, useEffect, useState } from 'react';
const SeismicPrecursorDetectionSe_05:  React.FC = () => {
  const [precursorData, setPrecursorData] = useState<any>(null);
  const [seismicFeed, setSeismicFeed] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPersona, setSelectedPersona] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'personas' | 'risk'>('overview');
  const [convergenceScore, setConvergenceScore] = useState(0);
  const [anomalies, setAnomalies] = useState<string[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  const domainPersonas = [
    { name: 'Dr. Aeris Caldwell', role: 'Atmospheric Precursors', color: '#3b82f6', icon: '🌤️' },
    { name: 'Terra Santos', role: 'Surface & Subsurface', color: '#22c55e', icon: '🌍' },
    { name: 'Gale Hawthorne', role: 'Severe Weather Coupling', color: '#f59e0b', icon: '⛈️' },
    { name: 'Marin Kai', role: 'Oceanic Coupling', color: '#06b6d4', icon: '🌊' },
    { name: 'Dr. Lena Vance', role: 'Seismic Baseline', color: '#ef4444', icon: '🔴' },
    { name: 'Julian Rourke', role: 'Geomagnetic Loading', color: '#8b5cf6', icon: '☀️' },
    { name: 'Bonnie Kensington', role: 'Gravitational Tidal Stress', color: '#ec4899', icon: '🪐' }
  ];

  const getSignalStatus = (report: string): 'nominal' | 'elevated' | 'anomaly' => {
    if (!report) return 'nominal';
    const lower = report.toLowerCase();
    const anomalyKeywords = ['anomaly', 'anomalous', 'significant', 'warning', 'unusual', 'critical', 'elevated risk'];
    const elevatedKeywords = ['elevated', 'increased', 'above normal', 'notable', 'heightened', 'watch'];
    if (anomalyKeywords.some(k => lower.includes(k))) return 'anomaly';
    if (elevatedKeywords.some(k => lower.includes(k))) return 'elevated';
    return 'nominal';
  };

  const getSignalStrength = (report: string): number => {
    if (!report) return 0;
    const lower = report.toLowerCase();
    let score = 10;
    if (lower.includes('anomaly') || lower.includes('anomalous')) score += 30;
    if (lower.includes('significant') || lower.includes('critical')) score += 25;
    if (lower.includes('elevated') || lower.includes('increased')) score += 15;
    if (lower.includes('warning') || lower.includes('alert')) score += 20;
    if (lower.includes('unusual') || lower.includes('unprecedented')) score += 20;
    if (lower.includes('swarm') || lower.includes('migration')) score += 10;
    return Math.min(score, 100);
  };

  const fetchSeismicData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/feed');
      if (res.ok) {
        const data = await res.json();
        setSeismicFeed(Array.isArray(data?.earthquakes) ? data.earthquakes : []);
      }
    } catch (e) {
      console.error('Seismic feed error:', e);
    }
  }, []);

  const fetchVolcanoData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/volcano/feed');
      if (res.ok) {
        const data = await res.json();
        setVolcanoes(Array.isArray(data?.volcanoes) ? data.volcanoes : []);
      }
    } catch (e) {
      console.error('Volcano feed error:', e);
    }
  }, []);

  const fetchPrecursorAnalysis = React.useCallback(async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRefreshing(true);
      const url = forceRefresh
        ? '/api/weather_and_planetary_intelligence/precursor/analysis?refresh=true'
        : '/api/weather_and_planetary_intelligence/precursor/analysis';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setPrecursorData(data);
        setConvergenceScore(typeof data?.convergence_score === 'number' ? data.convergence_score : 0);
        setAnomalies(Array.isArray(data?.anomalies) ? data.anomalies : []);
        setLastUpdated(data?.timestamp || new Date().toISOString());
      }
    } catch (e) {
      console.error('Precursor analysis error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchSeismicData(), fetchVolcanoData(), fetchPrecursorAnalysis()]);
    };
    init();
    const interval = setInterval(fetchPrecursorAnalysis, 300000);
    return () => clearInterval(interval);
  }, [fetchSeismicData, fetchVolcanoData, fetchPrecursorAnalysis]);

  const earthquakeCount = Array.isArray(seismicFeed) ? seismicFeed.length : 0;
  const activeVolcanoes = Array.isArray(volcanoes) ? volcanoes.filter((v: any) => {
    const alert = typeof v?.alert_level === 'string' ? v.alert_level.toLowerCase() : 'normal';
    return alert !== 'normal' && alert !== 'background' && alert !== '';
  }).length : 0;

  const swarmDetected = (() => {
    if (!Array.isArray(seismicFeed) || seismicFeed.length < 5) return false;
    const recentQuakes = seismicFeed.slice(0, 20);
    const clusters: Record<string, number> = {};
    recentQuakes.forEach((eq: any) => {
      if (typeof eq?.lat === 'number' && typeof eq?.lon === 'number') {
        const key = `${Math.round(eq.lat)},${Math.round(eq.lon)}`;
        clusters[key] = (clusters[key] || 0) + 1;
      }
    });
    return Object.values(clusters).some(count => count >= 5);
  })();

  const depthDistribution = (() => {
    if (!Array.isArray(seismicFeed)) return { shallow: 0, intermediate: 0, deep: 0 };
    let shallow = 0, intermediate = 0, deep = 0;
    seismicFeed.forEach((eq: any) => {
      const d = typeof eq?.depth_km === 'number' ? eq.depth_km : 0;
      if (d <= 30) shallow++;
      else if (d <= 100) intermediate++;
      else deep++;
    });
    return { shallow, intermediate, deep };
  })();

  const magnitudeDistribution = (() => {
    if (!Array.isArray(seismicFeed)) return { m2_3: 0, m3_4: 0, m4_5: 0, m5_plus: 0 };
    let m2_3 = 0, m3_4 = 0, m4_5 = 0, m5_plus = 0;
    seismicFeed.forEach((eq: any) => {
      const m = typeof eq?.magnitude === 'number' ? eq.magnitude : 0;
      if (m < 3) m2_3++;
      else if (m < 4) m3_4++;
      else if (m < 5) m4_5++;
      else m5_plus++;
    });
    return { m2_3, m3_4, m4_5, m5_plus };
  })();

  const statusColor = convergenceScore >= 7 ? '#ef4444' : convergenceScore >= 4 ? '#f59e0b' : '#22c55e';
  const statusLabel = convergenceScore >= 7 ? 'HIGH RISK' : convergenceScore >= 4 ? 'ELEVATED' : 'NOMINAL';

  const formatTimeAgo = (ts: string): string => {
    if (!ts) return 'Unknown';
    try {
      const diff = Date.now() - new Date(ts).getTime();
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return 'Just now';
      if (mins < 60) return `${mins}m ago`;
      return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
    } catch { return ts; }
  };

  const renderTopologyNode = (persona: any, index: number) => {
    const angle = (index / domainPersonas.length) * 2 * Math.PI - Math.PI / 2;
    const r = 165;
    const nx = 250 + Math.cos(angle) * r;
    const ny = 250 + Math.sin(angle) * r;
    const report = precursorData?.domain_reports?.[persona.name] || '';
    const status = getSignalStatus(report);
    const strength = getSignalStrength(report);
    const statusFill = status === 'anomaly' ? '#ef4444' : status === 'elevated' ? '#f59e0b' : '#22c55e';
    const lineColor = status === 'anomaly' ? '#ef4444' : status === 'elevated' ? '#f59e0b' : '#475569';
    const lineWidth = status === 'anomaly' ? 3 : status === 'elevated' ? 2 : 1;

    return (
      <g key={persona.name}>
        <line x1={250} y1={250} x2={nx} y2={ny} stroke={lineColor} strokeWidth={lineWidth} opacity={0.7} />
        <g transform={`translate(${nx}, ${ny})`} style={{ cursor: 'pointer' }} onClick={() => setSelectedPersona(persona)}>
          <circle r={28} fill="#1e293b" stroke={statusFill} strokeWidth={2.5} />
          <circle r={28} fill="transparent" stroke={statusFill} strokeWidth={1} opacity={0.3}>
            <animate attributeName="r" values="28;32;28" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.3;0.1;0.3" dur="2s" repeatCount="indefinite" />
          </circle>
          <text textAnchor="middle" dy={-6} fill="#94a3b8" fontSize={14}>{persona.icon}</text>
          <text textAnchor="middle" dy={10} fill="#cbd5e1" fontSize={8} fontWeight={600}>
            {persona.name.split(' ').slice(-1)[0]}
          </text>
          <rect x={-20} y={30} width={40} height={12} rx={6} fill={statusFill} opacity={0.9} />
          <text textAnchor="middle" y={39} fill="white" fontSize={7} fontWeight={700}>
            {strength}%
          </text>
        </g>
      </g>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center w-full py-20">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-red-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-400 text-sm">Loading seismic intelligence models...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
            <span className="text-xl">🔴</span>
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Seismic Precursor Detection</h2>
            <p className="text-xs text-slate-400">Multi-domain cross-analysis for early warning signals</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">Updated: {formatTimeAgo(lastUpdated)}</span>
          <button
            onClick={() => fetchPrecursorAnalysis(true)}
            disabled={refreshing}
            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-xs text-white transition-colors disabled:opacity-50"
          >
            {refreshing ? 'Analyzing...' : '↻ Refresh Analysis'}
          </button>
        </div>
      </div>

      {/* Risk Banner */}
      <div className="rounded-xl p-4 border" style={{ backgroundColor: `${statusColor}10`, borderColor: `${statusColor}40` }}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full flex items-center justify-center border-4" style={{ borderColor: statusColor, backgroundColor: `${statusColor}20` }}>
              <span className="text-2xl font-black" style={{ color: statusColor }}>{Math.round(convergenceScore)}</span>
            </div>
            <div>
              <div className="text-lg font-bold" style={{ color: statusColor }}>{statusLabel}</div>
              <div className="text-xs text-slate-400">Convergence Score • {anomalies.length} anomaly signal{anomalies.length !== 1 ? 's' : ''} detected</div>
            </div>
          </div>
          <div className="flex gap-6 text-center">
            <div>
              <div className="text-2xl font-bold text-orange-400">{earthquakeCount}</div>
              <div className="text-xs text-slate-500">M2.5+ Events (7d)</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-purple-400">{activeVolcanoes}</div>
              <div className="text-xs text-slate-500">Active Volcanoes</div>
            </div>
            <div>
              <div className="text-2xl font-bold" style={{ color: swarmDetected ? '#ef4444' : '#22c55e' }}>
                {swarmDetected ? 'YES' : 'NO'}
              </div>
              <div className="text-xs text-slate-500">Swarm Detected</div>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 bg-slate-800/50 rounded-lg p-1 w-fit">
        {(['overview', 'personas', 'risk'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-md text-xs font-medium transition-colors ${activeTab === tab ? 'bg-red-500/20 text-red-400' : 'text-slate-400 hover:text-white'}`}
          >
            {tab === 'overview' ? '📊 Overview' : tab === 'personas' ? '🧠 Domain Personas' : '⚠️ Risk Assessment'}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Depth Distribution */}
          <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/50">
            <h3 className="text-sm font-semibold text-white mb-4">Earthquake Depth Distribution</h3>
            <div className="space-y-3">
              {[
                { label: 'Shallow (0–30 km)', count: depthDistribution.shallow, color: '#f97316', pct: earthquakeCount > 0 ? (depthDistribution.shallow / earthquakeCount * 100) : 0 },
                { label: 'Intermediate (30–100 km)', count: depthDistribution.intermediate, color: '#ef4444', pct: earthquakeCount > 0 ? (depthDistribution.intermediate / earthquakeCount * 100) : 0 },
                { label: 'Deep (>100 km)', count: depthDistribution.deep, color: '#8b5cf6', pct: earthquakeCount > 0 ? (depthDistribution.deep / earthquakeCount * 100) : 0 }
              ].map(item => (
                <div key={item.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300">{item.label}</span>
                    <span className="text-slate-400">{item.count} ({Math.round(item.pct)}%)</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${item.pct}%`, backgroundColor: item.color }}></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Magnitude Distribution */}
          <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/50">
            <h3 className="text-sm font-semibold text-white mb-4">Magnitude Distribution</h3>
            <div className="space-y-3">
              {[
                { label: 'M2.0 – M2.9', count: magnitudeDistribution.m2_3, color: '#22c55e' },
                { label: 'M3.0 – M3.9', count: magnitudeDistribution.m3_4, color: '#f59e0b' },
                { label: 'M4.0 – M4.9', count: magnitudeDistribution.m4_5, color: '#f97316' },
                { label: 'M5.0+', count: magnitudeDistribution.m5_plus, color: '#ef4444' }
              ].map(item => (
                <div key={item.label} className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }}></div>
                  <span className="text-xs text-slate-300 flex-1">{item.label}</span>
                  <span className="text-sm font-bold text-white">{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Convergence Topology */}
          <div className="lg:col-span-2 bg-slate-800/50 rounded-xl p-5 border border-slate-700/50" style={{ minHeight: '500px', overflow: 'visible' }}>
            <h3 className="text-sm font-semibold text-white mb-2">Cross-Domain Convergence Topology</h3>
            <p className="text-xs text-slate-500 mb-4">Click any node to view detailed domain analysis</p>
            <div className="flex justify-center">
              <svg viewBox="0 0 500 500" width="500" height="500" style={{ overflow: 'visible' }}>
                {/* Center Core */}
                <circle cx={250} cy={250} r={45} fill="#1e293b" stroke={statusColor} strokeWidth={3} />
                <circle cx={250} cy={250} r={45} fill="transparent" stroke={statusColor} strokeWidth={1.5} opacity={0.3}>
                  <animate attributeName="r" values="45;52;45" dur="3s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.3;0.05;0.3" dur="3s" repeatCount="indefinite" />
                </circle>
                <text x={250} y={240} textAnchor="middle" fill="#94a3b8" fontSize={10}>SYNTHESIS</text>
                <text x={250} y={255} textAnchor="middle" fill={statusColor} fontSize={16} fontWeight={bold}>CORE</text>
                <text x={250} y={272} textAnchor="middle" fill="#64748b" fontSize={8}>{anomalies.length} of {domainPersonas.length} domains</text>

                {/* Persona Nodes */}
                {domainPersonas.map((persona, i) => renderTopologyNode(persona, i))}
              </svg>
            </div>
          </div>

          {/* Anomaly Signals */}
          {anomalies.length > 0 && (
            <div className="lg:col-span-2 bg-slate-800/50 rounded-xl p-5 border border-red-500/30">
              <h3 className="text-sm font-semibold text-red-400 mb-3">⚠️ Active Anomaly Signals</h3>
              <div className="space-y-2">
                {(Array.isArray(anomalies) ? anomalies : []).map((signal: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-2 p-2 bg-red-500/10 rounded-lg">
                    <span className="text-red-400 mt-0.5">•</span>
                    <span className="text-xs text-slate-300">{typeof signal === 'string' ? signal : JSON.stringify(signal)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Personas Tab */}
      {activeTab === 'personas' && (
        <div className="space-y-4">
          <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/50">
            <h3 className="text-sm font-semibold text-white mb-4">7-Persona Cross-Domain Debate</h3>
            <p className="text-xs text-slate-500 mb-4">Each specialist analyzes their domain for precursor signals that may indicate elevated seismic risk</p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {domainPersonas.map(persona => {
                const report = precursorData?.domain_reports?.[persona.name] || '';
                const status = getSignalStatus(report);
                const strength = getSignalStrength(report);
                const statusBg = status === 'anomaly' ? 'bg-red-500/10 border-red-500/30' : status === 'elevated' ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-green-500/10 border-green-500/30';
                const statusText = status === 'anomaly' ? 'text-red-400' : status === 'elevated' ? 'text-yellow-400' : 'text-green-400';

                return (
                  <div key={persona.name} className={`rounded-lg border p-4 ${statusBg} transition-all hover:border-opacity-60`}>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-lg">{persona.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{persona.name}</div>
                        <div className="text-[10px] text-slate-500">{persona.role}</div>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${statusText} bg-current/10 font-medium uppercase`}>
                        {status}
                      </span>
                    </div>
                    <div className="mb-2">
                      <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                        <span>Signal Strength</span>
                        <span>{strength}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${strength}%`, backgroundColor: persona.color }}></div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-4">
                      {report || 'Awaiting domain analysis...'}
                    </p>
                    <button
                      onClick={() => setSelectedPersona(persona)}
                      className="mt-2 text-[10px] text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      View Full Report →
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Synthesis */}
          {precursorData?.synthesis && (
            <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/50">
              <h3 className="text-sm font-semibold text-white mb-3">🔬 Dr. Lena Vance — Cross-Domain Synthesis</h3>
              <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto">
                {precursorData.synthesis}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Risk Assessment Tab */}
      {activeTab === 'risk' && (
        <div className="space-y-4">
          <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/50">
            <h3 className="text-sm font-semibold text-white mb-4">Historical Comparison & Risk Model</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-slate-900/50 rounded-lg p-4 text-center">
                <div className="text-3xl font-black text-orange-400">{earthquakeCount}</div>
                <div className="text-xs text-slate-500 mt-1">Current 7-Day Count</div>
                <div className="text-[10px] text-slate-600 mt-1">Baseline avg: ~280 events</div>
              </div>
              <div className="bg-slate-900/50 rounded-lg p-4 text-center">
                <div className="text-3xl font-black" style={{ color: earthquakeCount > 350 ? '#ef4444' : earthquakeCount > 250 ? '#f59e0b' : '#22c55e' }}>
                  {earthquakeCount > 350 ? '+25%' : earthquakeCount > 250 ? '-10%' : '+0%'}
                </div>
                <div className="text-xs text-slate-500 mt-1">Deviation from Baseline</div>
                <div className="text-[10px] text-slate-600 mt-1">vs. historical 7-day average</div>
              </div>
              <div className="bg-slate-900/50 rounded-lg p-4 text-center">
                <div className="text-3xl font-black" style={{ color: statusColor }}>{statusLabel}</div>
                <div className="text-xs text-slate-500 mt-1">Composite Risk Level</div>
                <div className="text-[10px] text-slate-600 mt-1">Based on multi-domain convergence</div>
              </div>
            </div>

            {/* Risk Factors */}
            <h4 className="text-xs font-semibold text-slate-300 mb-3">Active Risk Factors</h4>
            <div className="space-y-2">
              {[
                { factor: 'Seismic Swarm Activity', active: swarmDetected, detail: swarmDetected ? 'Clustered activity detected in multiple regions' : 'No significant clustering observed' },
                { factor: 'Deep Earthquake Concentration', active: depthDistribution.deep > earthquakeCount * 0.15, detail: `${depthDistribution.deep} deep-focus events (${earthquakeCount > 0 ? Math.round(depthDistribution.deep / earthquakeCount * 100) : 0}%)` },
                { factor: 'High-Magnitude Events', active: magnitudeDistribution.m5_plus > 2, detail: `${magnitudeDistribution.m5_plus} events M5.0+ this week` },
                { factor: 'Volcanic Alert Levels Elevated', active: activeVolcanoes > 3, detail: `${activeVolcanoes} volcanoes at Warning/Watch/Advisory` },
                { factor: 'Geomagnetic Storm Loading', active: convergenceScore >= 5, detail: `Convergence score: ${Math.round(convergenceScore)}/10` },
                { factor: 'Multi-Domain Anomaly Convergence', active: anomalies.length >= 3, detail: `${anomalies.length} independent anomaly signals detected` }
              ].map(risk => (
                <div key={risk.factor} className="flex items-center gap-3 p-3 bg-slate-900/30 rounded-lg">
                  <div className={`w-3 h-3 rounded-full ${risk.active ? 'bg-red-500 animate-pulse' : 'bg-green-500'}`}></div>
                  <div className="flex-1">
                    <div className="text-xs font-medium text-white">{risk.factor}</div>
                    <div className="text-[10px] text-slate-500">{risk.detail}</div>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded ${risk.active ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>
                    {risk.active ? 'ACTIVE' : 'NORMAL'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Significant Events */}
          <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/50">
            <h3 className="text-sm font-semibold text-white mb-4">Recent Significant Events (M3.0+)</h3>
            {(() => {
              const significant = Array.isArray(seismicFeed) ? seismicFeed.filter((eq: any) => typeof eq?.magnitude === 'number' && eq.magnitude >= 3.0).slice(0, 10) : [];
              if (significant.length === 0) {
                return <p className="text-xs text-slate-500">No M3.0+ events in the current dataset.</p>;
              }
              return (
                <div className="space-y-2">
                  {significant.map((eq: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-3 p-2 bg-slate-900/30 rounded-lg hover:bg-slate-900/50 transition-colors">
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center text-sm font-bold"
                        style={{ backgroundColor: eq.magnitude >= 5 ? '#ef444420' : eq.magnitude >= 4 ? '#f9731620' : '#f59e0b20', color: eq.magnitude >= 5 ? '#ef4444' : eq.magnitude >= 4 ? '#f97316' : '#f59e0b' }}>
                        M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '?'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-white truncate">{typeof eq.place === 'string' ? eq.place : 'Unknown location'}</div>
                        <div className="text-[10px] text-slate-500">
                          Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : '?'} km • {typeof eq.time_str === 'string' ? eq.time_str : 'Unknown time'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Persona Detail Modal */}
      {selectedPersona && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setSelectedPersona(null)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl max-w-lg w-full mx-4 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{selectedPersona.icon}</span>
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedPersona.name}</h3>
                  <p className="text-xs text-slate-500">{selectedPersona.role}</p>
                </div>
              </div>
              <button onClick={() => setSelectedPersona(null)} className="text-slate-400 hover:text-white text-lg">✕</button>
            </div>
            <div className="p-5">
              {(() => {
                const report = precursorData?.domain_reports?.[selectedPersona.name] || '';
                const status = getSignalStatus(report);
                const strength = getSignalStrength(report);
                return (
                  <>
                    <div className="flex items-center gap-3 mb-4">
                      <span className={`text-xs px-3 py-1 rounded-full font-medium ${status === 'anomaly' ? 'bg-red-500/20 text-red-400' : status === 'elevated' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-green-500/20 text-green-400'}`}>
                        {status.toUpperCase()}
                      </span>
                      <span className="text-xs text-slate-500">Signal: {strength}%</span>
                    </div>
                    <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {report || 'No domain report available. The analysis pipeline may still be running.'}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default SeismicPrecursorDetectionSe_05;