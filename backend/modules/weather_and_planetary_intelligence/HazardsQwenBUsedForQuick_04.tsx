import React, { useCallback, useEffect, useState } from 'react';
const HazardsQwenBUsedForQuick_04:  React.FC = () => {
  const [hazardData, setHazardData] = useState<any>(null);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHazards = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setHazardData(data);
      setLoading(false);
    } catch (e: any) {
      setError(e.message || 'Failed to load hazard data');
      setLoading(false);
    }
  }, []);

  const generateQuickSummary = React.useCallback(async () => {
    if (!hazardData) return;
    setAiLoading(true);
    try {
      const prompt = `Summarize current global hazards briefly. Earthquakes: ${hazardData?.earthquake_count ?? 0}, Storms: ${hazardData?.storm_count ?? 0}, Floods: ${hazardData?.flood_count ?? 0}, Wildfires: ${hazardData?.wildfire_count ?? 0}. Provide a concise 2-3 sentence overview.`;
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, model: 'qwen7b', persona_name: 'Quick Summary' })
      });
      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.response || data.text || 'No summary available');
      } else {
        setAiSummary('Analysis unavailable — service temporarily offline.');
      }
    } catch {
      setAiSummary('Analysis unavailable — connection error.');
    } finally {
      setAiLoading(false);
    }
  }, [hazardData]);

  useEffect(() => {
    fetchHazards();
    const interval = setInterval(fetchHazards, 300000);
    return () => clearInterval(interval);
  }, [fetchHazards]);

  useEffect(() => {
    if (hazardData && !aiSummary) {
      generateQuickSummary();
    }
  }, [hazardData]);

  const earthquakes = Array.isArray(hazardData?.earthquakes) ? hazardData.earthquakes : [];
  const storms = Array.isArray(hazardData?.storms) ? hazardData.storms : [];
  const floods = Array.isArray(hazardData?.floods) ? hazardData.floods : [];
  const wildfires = Array.isArray(hazardData?.wildfires) ? hazardData.wildfires : [];

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 w-full">
        <div className="text-slate-400 text-sm animate-pulse">Loading hazard intelligence...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 w-full">
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-4 text-red-300 text-sm">
          <span className="font-semibold">Error:</span> {error}
          <button onClick={fetchHazards} className="ml-3 px-3 py-1 bg-red-700 text-white rounded text-xs hover:bg-red-600">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-4 space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
          Global Hazard Monitor
        </h3>
        <span className="text-xs text-slate-500">Auto-refreshes every 5 min</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-slate-800/60 border border-slate-700 rounded-lg p-3">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Earthquakes (7d)</div>
          <div className="text-2xl font-bold text-orange-400 mt-1">{hazardData?.earthquake_count ?? earthquakes.length}</div>
          <div className="text-xs text-slate-500 mt-1">M2.5+ events</div>
        </div>
        <div className="bg-slate-800/60 border border-slate-700 rounded-lg p-3">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Active Storms</div>
          <div className="text-2xl font-bold text-cyan-400 mt-1">{hazardData?.storm_count ?? storms.length}</div>
          <div className="text-xs text-slate-500 mt-1">Tropical systems</div>
        </div>
        <div className="bg-slate-800/60 border border-slate-700 rounded-lg p-3">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Flood Events</div>
          <div className="text-2xl font-bold text-blue-400 mt-1">{hazardData?.flood_count ?? floods.length}</div>
          <div className="text-xs text-slate-500 mt-1">GDACS tracked</div>
        </div>
        <div className="bg-slate-800/60 border border-slate-700 rounded-lg p-3">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Wildfires</div>
          <div className="text-2xl font-bold text-red-400 mt-1">{hazardData?.wildfire_count ?? wildfires.length}</div>
          <div className="text-xs text-slate-500 mt-1">FIRMS detected</div>
        </div>
      </div>

      {earthquakes.length > 0 && (
        <div className="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
          <h4 className="text-sm font-semibold text-slate-200 mb-2">Recent Significant Earthquakes</h4>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {earthquakes.slice(0, 10).map((eq: any, i: number) => (
              <div key={i} className="flex items-center justify-between text-sm py-1 border-b border-slate-700/50">
                <span className="text-slate-300 truncate flex-1 mr-2">{eq.place || 'Unknown location'}</span>
                <span className={`font-mono font-bold ${eq.magnitude >= 5 ? 'text-red-400' : eq.magnitude >= 4 ? 'text-orange-400' : 'text-yellow-400'}`}>
                  M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : '--'}
                </span>
                <span className="text-xs text-slate-500 ml-2 whitespace-nowrap">{eq.time_str || ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {storms.length > 0 && (
        <div className="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
          <h4 className="text-sm font-semibold text-slate-200 mb-2">Active Tropical Systems</h4>
          <div className="space-y-2">
            {storms.slice(0, 6).map((storm: any, i: number) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></div>
                <span className="text-slate-300 font-medium">{storm.name || 'Unnamed System'}</span>
                <span className="text-slate-500">{storm.category || 'Tropical'}</span>
                {storm.wind_speed && <span className="text-cyan-300 text-xs">{storm.wind_speed} mph</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {floods.length > 0 && (
        <div className="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
          <h4 className="text-sm font-semibold text-slate-200 mb-2">Active Flood Warnings</h4>
          <div className="space-y-2">
            {floods.slice(0, 6).map((flood: any, i: number) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <div className="w-2 h-2 rounded-full bg-blue-400"></div>
                <span className="text-slate-300">{flood.name || 'Flood Event'}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-blue-900/40 text-blue-300">{flood.severity || 'Moderate'}</span>
                <span className="text-xs text-slate-500">{flood.date || ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-slate-900/60 border border-indigo-800/50 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-indigo-300 flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-5a4 4 0 00-4 4v1a4 4 0 004 4 4 4 0 004-4v-1a4 4 0 00-4-4z" /></svg>
            AI Quick Summary (Qwen 7B)
          </h4>
          <button
            onClick={generateQuickSummary}
            disabled={aiLoading || !hazardData}
            className="px-3 py-1.5 text-xs font-medium rounded bg-indigo-700 text-white hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {aiLoading ? 'Analyzing...' : 'Refresh Summary'}
          </button>
        </div>
        {aiSummary ? (
          <p className="text-sm text-slate-300 leading-relaxed">{aiSummary}</p>
        ) : (
          <p className="text-sm text-slate-500 italic">
            {aiLoading ? 'Generating quick hazard overview...' : 'Click "Refresh Summary" for an AI-generated brief.'}
          </p>
        )}
        <div className="mt-2 text-xs text-slate-600">
          Model: Qwen 7B • Fast single-source analysis • Updates with live data
        </div>
      </div>

      <div className="text-xs text-slate-600 text-right">
        Last updated: {hazardData?.timestamp ? new Date(hazardData.timestamp).toLocaleTimeString() : 'N/A'} • Sources: USGS, GDACS, NHC, FIRMS
      </div>
    </div>
  );
};
export default HazardsQwenBUsedForQuick_04;