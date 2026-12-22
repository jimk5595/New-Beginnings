import React, { useCallback, useState } from 'react';
const OceanicAiButtonOceanBriefin_05:  React.FC = () => {
  const [briefing, setBriefing] = React.useState<string>("");
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<string | null>(null);

  const fetchBriefing = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ocean/briefing');
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const data = await res.json();
      setBriefing(data.briefing || data.text || "");
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (e: any) {
      setError(e.message || "Failed to generate briefing");
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="bg-slate-800/60 border border-cyan-700/40 rounded-xl p-5 w-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Globe2 size={20} className="text-cyan-400" />
          <h3 className="text-lg font-semibold text-cyan-100">Ocean Briefing</h3>
        </div>
        <button
          onClick={fetchBriefing}
          disabled={loading}
          className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
        >
          {loading ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Beaker size={14} />
              Generate Briefing
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="mb-3 p-3 bg-red-900/30 border border-red-700/50 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {loading && !briefing && (
        <div className="space-y-3 animate-pulse">
          <div className="h-4 bg-slate-700 rounded w-full"></div>
          <div className="h-4 bg-slate-700 rounded w-4/5"></div>
          <div className="h-4 bg-slate-700 rounded w-3/5"></div>
        </div>
      )}

      {briefing && !loading && (
        <div className="prose prose-invert prose-sm max-w-none">
          <p className="text-slate-300 leading-relaxed whitespace-pre-wrap text-sm">
            {briefing}
          </p>
        </div>
      )}

      {!briefing && !loading && !error && (
        <p className="text-slate-500 text-sm italic">
          Click "Generate Briefing" to receive an AI-powered plain English summary of current ocean conditions, wave dynamics, and atmospheric impacts.
        </p>
      )}

      {lastUpdated && (
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <Timer size={12} />
          <span>Last generated: {lastUpdated}</span>
        </div>
      )}
    </div>
  );
};
export default OceanicAiButtonOceanBriefin_05;