import React, { useCallback, useEffect, useState } from 'react';
const AilabQwenBUsedForQuick_04:  React.FC = () => {
  const [models, setModels] = React.useState<any[]>([]);
  const [selectedModel, setSelectedModel] = React.useState<string>('qwen-7b');
  const [prompt, setPrompt] = React.useState<string>('');
  const [response, setResponse] = React.useState<string>('');
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  const [history, setHistory] = React.useState<Array<{model: string; prompt: string; response: string; timestamp: string}>>([]);
  const [lat, setLat] = React.useState<number>(40.7128);
  const [lon, setLon] = React.useState<number>(-74.0060);

  const availableModels = [
    { id: 'qwen-7b', name: 'Qwen 7B', description: 'Quick explanations, simple summaries, single data source analysis', tier: 'speed' },
    { id: 'qwen-14b', name: 'Qwen 14B', description: 'Complex pattern analysis, multi-source synthesis, risk narratives', tier: 'complex' }
  ];

  const fetchLocationData = React.useCallback(async (targetLat: number, targetLon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ailab/models?lat=${targetLat}&lon=${targetLon}`);
      if (res.ok) {
        const data = await res.json();
        setModels(Array.isArray(data.comparison_points) ? data.comparison_points : []);
      }
    } catch (e) {
      console.error('Failed to fetch model data:', e);
    }
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      fetchLocationData(40.7128, -74.0060);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const newLat = pos.coords.latitude;
        const newLon = pos.coords.longitude;
        setLat(newLat);
        setLon(newLon);
        fetchLocationData(newLat, newLon);
      },
      () => {
        fetchLocationData(40.7128, -74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchLocationData]);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setResponse('');
    
    try {
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          message: prompt,
          context: {
            lat,
            lon,
            models_data: models.slice(0, 5)
          }
        })
      });
      
      if (res.ok) {
        const data = await res.json();
        const text = data.response || data.text || '';
        setResponse(text);
        setHistory(prev => [{
          model: selectedModel,
          prompt,
          response: text,
          timestamp: new Date().toLocaleTimeString()
        }, ...prev].slice(0, 10));
      } else {
        setError('AI service temporarily unavailable');
      }
    } catch (e) {
      setError('Failed to connect to AI service');
    } finally {
      setLoading(false);
    }
  };

  const getModelBadgeColor = (tier: string) => {
    return tier === 'speed' ? 'bg-blue-500/20 text-blue-300 border-blue-500/30' : 'bg-purple-500/20 text-purple-300 border-purple-500/30';
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 p-4">
      <div className="flex items-center gap-3 mb-2">
        <Beaker size={24} className="text-indigo-400" />
        <h2 className="text-xl font-bold text-white">AI Model Analysis</h2>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {availableModels.map((model) => (
          <button
            key={model.id}
            onClick={() => setSelectedModel(model.id)}
            className={`p-3 rounded-lg border transition-all ${
              selectedModel === model.id
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-700 bg-slate-800/50 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-semibold text-white">{model.name}</span>
              <span className={`text-xs px-2 py-0.5 rounded border ${getModelBadgeColor(model.tier)}`}>
                {model.tier === 'speed' ? 'Quick' : 'Complex'}
              </span>
            </div>
            <p className="text-xs text-slate-400">{model.description}</p>
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleGenerate()}
          placeholder="Ask about weather patterns, model divergence, or risk assessment..."
          className="flex-1 px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />
        <button
          onClick={handleGenerate}
          disabled={loading || !prompt.trim()}
          className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
        >
          {loading ? 'Analyzing...' : 'Generate'}
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {(response || loading) && (
        <div className="flex-1 min-h-[200px] p-4 bg-slate-800/50 border border-slate-700 rounded-lg overflow-y-auto">
          <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-700">
            <Sparkles size={16} className="text-indigo-400" />
            <span className="text-sm font-medium text-slate-300">
              {selectedModel === 'qwen-7b' ? 'Qwen 7B — Quick Analysis' : 'Qwen 14B — Deep Analysis'}
            </span>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 text-slate-400">
              <Loader2 size={16} className="animate-spin" />
              <span className="text-sm">Processing with {selectedModel === 'qwen-7b' ? 'Qwen 7B' : 'Qwen 14B'}...</span>
            </div>
          ) : (
            <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{response}</div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-2">
          <h3 className="text-sm font-medium text-slate-400 mb-2">Recent Analyses</h3>
          <div className="space-y-2 max-h-[150px] overflow-y-auto">
            {history.map((item, idx) => (
              <div key={idx} className="p-2 bg-slate-800/30 border border-slate-700/50 rounded text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-indigo-400 font-medium">{item.model === 'qwen-7b' ? 'Qwen 7B' : 'Qwen 14B'}</span>
                  <span className="text-slate-500">{item.timestamp}</span>
                </div>
                <p className="text-slate-300 truncate">{item.prompt}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {models.length > 0 && (
        <div className="mt-2 p-3 bg-slate-800/30 border border-slate-700/50 rounded-lg">
          <div className="flex items-center gap-2 mb-2">
            <BarChart2 size={14} className="text-emerald-400" />
            <span className="text-xs font-medium text-slate-400">Live Model Data Available ({models.length} points)</span>
          </div>
          <p className="text-xs text-slate-500">
            Current location: {lat.toFixed(2)}°N, {Math.abs(lon).toFixed(2)}°{lon >= 0 ? 'E' : 'W'} — 
            AI analysis will use real-time forecast model comparisons as context.
          </p>
        </div>
      )}
    </div>
  );
};
export default AilabQwenBUsedForQuick_04;