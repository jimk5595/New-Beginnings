import React, { useEffect, useState } from 'react';
const GlobalmapQwenBUsedForQuick_04:  React.FC = () => {
  const [modelData, setModelData] = useState<any[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [aiOutput, setAiOutput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  useEffect(() => {
    const fetchModels = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/ailab/models?lat=40.7128&lon=-74.0060');
        if (res.ok) {
          const data = await res.json();
          const points = Array.isArray(data.comparison_points) ? data.comparison_points : [];
          setModelData(points);
          if (points.length > 0 && !selectedModel) {
            setSelectedModel('gfs_temp');
          }
          setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
        }
      } catch {
        setModelData([]);
      } finally {
        setLoading(false);
      }
    };
    fetchModels();
    const interval = setInterval(fetchModels, 300000);
    return () => clearInterval(interval);
  }, []);

  const runQuickAnalysis = async () => {
    setAnalyzing(true);
    setAiOutput('');
    try {
      const modelLabel = selectedModel.replace('_temp', '').toUpperCase();
      const latestPoint = modelData.length > 0 ? modelData[modelData.length - 1] : null;
      const prompt = `Quick summary of ${modelLabel} forecast model data. Latest reading: ${latestPoint ? JSON.stringify(latestPoint) : 'no data'}. Provide a concise 2-sentence analysis.`;
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, model: 'qwen-7b', context: 'quick_summary' })
      });
      if (res.ok) {
        const data = await res.json();
        setAiOutput(data.response || data.text || 'Analysis complete.');
      } else {
        setAiOutput('Quick analysis unavailable — service temporarily offline.');
      }
    } catch {
      setAiOutput('Quick analysis failed — network error.');
    } finally {
      setAnalyzing(false);
    }
  };

  const getChartData = (): any[] => {
    if (!Array.isArray(modelData) || modelData.length === 0) return [];
    return modelData.map((point: any) => ({
      hour: point.hour_label || point.hour || '',
      gfs: typeof point.gfs_temp === 'number' ? point.gfs_temp : null,
      ecmwf: typeof point.ecmwf_temp === 'number' ? point.ecmwf_temp : null,
      icon: typeof point.icon_temp === 'number' ? point.icon_temp : null,
      hrrr: typeof point.hrrr_temp === 'number' ? point.hrrr_temp : null
    }));
  };

  const chartData = getChartData();
  const modelKeys = ['gfs_temp', 'ecmwf_temp', 'icon_temp', 'hrrr_temp'];
  const modelLabels: Record<string, string> = {
    gfs_temp: 'GFS (NOAA)',
    ecmwf_temp: 'ECMWF',
    icon_temp: 'ICON (DWD)',
    hrrr_temp: 'HRRR'
  };
  const modelColors: Record<string, string> = {
    gfs_temp: '#f97316',
    ecmwf_temp: '#3b82f6',
    icon_temp: '#8b5cf6',
    hrrr_temp: '#10b981'
  };

  const availableModels = modelKeys.filter(k => chartData.some(d => d[k.replace('_temp', '')] !== null));

  return (
    <div className="w-full bg-slate-900 rounded-xl border border-slate-700 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
          <h3 className="text-lg font-semibold text-white">Model Comparison — Quick Analysis</h3>
        </div>
        <span className="text-xs text-slate-400">Updated: {lastUpdated || '--'}</span>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-4">
          <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
          Loading model data...
        </div>
      )}

      {!loading && chartData.length === 0 && (
        <div className="text-slate-500 text-sm py-4">No model comparison data available for current location.</div>
      )}

      {!loading && chartData.length > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {availableModels.map(key => {
              const latestVal = chartData[chartData.length - 1]?.[key.replace('_temp', '')];
              const firstVal = chartData[0]?.[key.replace('_temp', '')];
              const trend = typeof latestVal === 'number' && typeof firstVal === 'number' ? latestVal - firstVal : 0;
              return (
                <button
                  key={key}
                  onClick={() => setSelectedModel(key)}
                  className={`p-3 rounded-lg border text-left transition-colors ${selectedModel === key ? 'border-cyan-500 bg-cyan-950/40' : 'border-slate-600 bg-slate-800 hover:border-slate-500'}`}
                >
                  <div className="text-xs text-slate-400 mb-1">{modelLabels[key] || key}</div>
                  <div className="text-xl font-bold" style={{ color: modelColors[key] }}>
                    {typeof latestVal === 'number' ? `${latestVal.toFixed(1)}°F` : 'N/A'}
                  </div>
                  <div className={`text-xs mt-1 ${trend >= 0 ? 'text-red-400' : 'text-blue-400'}`}>
                    {trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}° trend
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-slate-800 rounded-lg p-4" style={{ height: 280 }}>
            <svg width="100%" height="100%" viewBox={`0 0 ${Math.max(chartData.length * 40, 400)} 250`} preserveAspectRatio="xMidYMid meet">
              {chartData.length > 1 && availableModels.map(key => {
                const field = key.replace('_temp', '');
                const vals = chartData.map(d => (typeof d[field] === 'number' ? d[field] as number : null)).filter(v => v !== null) as number[];
                if (vals.length < 2) return null;
                const minV = Math.min(...vals) - 2;
                const maxV = Math.max(...vals) + 2;
                const range = maxV - minV || 1;
                const w = Math.max(chartData.length * 40, 400) - 60;
                const h = 200;
                const points = chartData.map((d, i) => {
                  const x = 40 + (i / (chartData.length - 1)) * w;
                  const y = 20 + h - ((d[field] !== null ? (d[field] as number) - minV : minV) / range) * h;
                  return `${x},${y}`;
                }).join(' ');
                return (
                  <g key={key}>
                    <polyline points={points} fill="none" stroke={modelColors[key]} strokeWidth={2} />
                    {chartData.map((d, i) => {
                      if (d[field] === null) return null;
                      const x = 40 + (i / (chartData.length - 1)) * w;
                      const y = 20 + h - (((d[field] as number) - minV) / range) * h;
                      return <circle key={i} cx={x} cy={y} r={3} fill={modelColors[key]} />;
                    })}
                  </g>
                );
              })}
              {chartData.map((d, i) => {
                const w = Math.max(chartData.length * 40, 400) - 60;
                const x = 40 + (i / Math.max(chartData.length - 1, 1)) * w;
                return (
                  <text key={i} x={x} y={245} textAnchor="middle" fill="#94a3b8" fontSize={10}>
                    {d.hour}
                  </text>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap gap-2">
            {availableModels.map(key => (
              <div key={key} className="flex items-center gap-1 text-xs text-slate-300">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: modelColors[key] }} />
                {modelLabels[key]}
              </div>
            ))}
          </div>

          <div className="border-t border-slate-700 pt-4 space-y-3">
            <div className="flex items-center gap-3">
              <button
                onClick={runQuickAnalysis}
                disabled={analyzing}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-600 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
              >
                {analyzing ? (
                  <>
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                    Analyzing...
                  </>
                ) : (
                  <>⚡ Quick Summary (Qwen 7B)</>
                )}
              </button>
              <span className="text-xs text-slate-500">
                {selectedModel ? `Focused on: ${modelLabels[selectedModel] || selectedModel}` : 'Select a model above'}
              </span>
            </div>

            {aiOutput && (
              <div className="bg-slate-800/80 border border-cyan-800/50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wide">AI Analysis</span>
                  <span className="text-xs text-slate-500">Qwen 7B — Quick Model</span>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{aiOutput}</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
export default GlobalmapQwenBUsedForQuick_04;