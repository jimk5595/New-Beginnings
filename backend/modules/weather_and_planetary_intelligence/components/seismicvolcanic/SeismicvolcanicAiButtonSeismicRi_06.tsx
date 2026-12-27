import React, { useCallback, useEffect, useState } from 'react';



const SeismicvolcanicAiButtonSeismicRi_06:  React.FC = () => {
  const [loading, setLoading] = React.useState(false);
  const [narrative, setNarrative] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [expanded, setExpanded] = React.useState(true);
  const [lastUpdated, setLastUpdated] = React.useState<string | null>(null);

  const fetchNarrative = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const timeout = setTimeout(() => {
      setLoading(false);
      setError('Seismic risk narrative timed out — retry.');
    }, 10000);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/seismic/narrative');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setNarrative(data.narrative || data.persona_analysis || 'No narrative available.');
      setLastUpdated(data.timestamp ? new Date(data.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (e: any) {
      setError(e?.message || 'Failed to generate seismic risk narrative.');
      setNarrative(null);
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchNarrative();
  }, [fetchNarrative]);

  return (
    <div className="mt-4 rounded-xl border border-purple-800/50 bg-gradient-to-br from-slate-900 via-purple-950/20 to-slate-900 overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setExpanded(p => !p)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-purple-900/20 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            {!narrative && !error && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75" />
            )}
            <span className={`relative inline-flex rounded-full h-3 w-3 ${loading ? 'bg-purple-400 animate-pulse' : error ? 'bg-red-500' : narrative ? 'bg-emerald-500' : 'bg-slate-500'}`} />
          </span>
          <h3 className="text-sm font-semibold text-purple-200 tracking-wide">
            Seismic Risk Narrative — 72-Hour Assessment
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {lastUpdated && (
            <span className="text-[10px] text-slate-500">Updated {lastUpdated}</span>
          )}
          <svg
            className={`w-4 h-4 text-purple-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* Body */}
      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* Action Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={fetchNarrative}
              disabled={loading}
              className={`
                flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold
                transition-all duration-200 shadow-lg
                ${loading
                  ? 'bg-purple-900/40 text-purple-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-900/40 hover:shadow-purple-800/60 active:scale-[0.97]'
                }
              `}
            >
              {loading ? (
                <>
                  <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Analyzing Seismic Patterns…
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  {narrative ? 'Refresh Risk Analysis' : 'Generate Seismic Risk Narrative'}
                </>
              )}
            </button>
            <span className="text-[10px] text-slate-500 italic">
              Qwen 14B · Cross-domain precursor synthesis
            </span>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-950/40 border border-red-800/50">
              <svg className="w-4 h-4 text-red-400 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="flex-1">
                <p className="text-xs text-red-300">{error}</p>
                <button
                  onClick={fetchNarrative}
                  className="mt-1 text-[10px] text-red-400 underline hover:text-red-300"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && !narrative && (
            <div className="space-y-2 animate-pulse">
              <div className="h-3 bg-purple-900/30 rounded w-full" />
              <div className="h-3 bg-purple-900/30 rounded w-11/12" />
              <div className="h-3 bg-purple-900/30 rounded w-4/5" />
              <div className="h-3 bg-purple-900/30 rounded w-3/4" />
            </div>
          )}

          {/* Narrative Content */}
          {narrative && !loading && (
            <div className="space-y-3">
              {/* Parsed sections */}
              {(() => {
                const sections: { label: string; content: string; color: string }[] = [];
                const sectionRegex = /\[([A-Z0-9\s]+)\]\s*([\s\S]*?)(?=\[[A-Z0-9\s]+\]|$)/g;
                let match;
                while ((match = sectionRegex.exec(narrative)) !== null) {
                  const label = match[1].trim();
                  const content = match[2].trim();
                  let color = 'text-slate-300';
                  if (/risk|assessment/i.test(label)) color = 'text-orange-300';
                  else if (/outlook|72/i.test(label)) color = 'text-cyan-300';
                  else if (/confidence/i.test(label)) color = 'text-emerald-300';
                  else if (/watch|zone/i.test(label)) color = 'text-yellow-300';
                  else if (/convergent|signal/i.test(label)) color = 'text-purple-300';
                  sections.push({ label, content, color });
                }

                if (sections.length === 0) {
                  return (
                    <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{narrative}</p>
                    </div>
                  );
                }

                return sections?.map((sec, i) => (
                  <div key={i} className="rounded-lg border border-slate-700/40 bg-slate-800/30 overflow-hidden">
                    <div className="px-3 py-1.5 bg-slate-800/60 border-b border-slate-700/40">
                      <span className={`text-[10px] font-bold uppercase tracking-widest ${sec.color}`}>
                        {sec.label}
                      </span>
                    </div>
                    <div className="px-3 py-2">
                      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{sec.content}</p>
                    </div>
                  </div>
                ));
              })()}

              {/* Footer metadata */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/50">
                <span className="text-[10px] text-slate-600">
                  Source: USGS M2.5+ 7-Day Feed · NOAA SWPC · Open-Meteo Marine · GDACS
                </span>
                <button
                  onClick={() => { setNarrative(null); setLastUpdated(null); }}
                  className="text-[10px] text-slate-600 hover:text-slate-400 transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Empty state */}
          {!narrative && !loading && !error && (
            <div className="text-center py-4">
              <p className="text-xs text-slate-500">
                Click above to generate a cross-domain seismic risk assessment using real-time USGS, NOAA, and oceanic telemetry.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default SeismicvolcanicAiButtonSeismicRi_06;