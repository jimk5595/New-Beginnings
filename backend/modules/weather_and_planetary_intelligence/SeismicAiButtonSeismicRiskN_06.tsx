import React, { useEffect, useState } from 'react';
const SeismicAiButtonSeismicRiskN_06:  React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [narrative, setNarrative] = useState<string | null>(null);
  const [riskScore, setRiskScore] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const fetchRiskNarrative = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/precursor/analysis');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const synthesis = data?.synthesis || '';
      const seismicReport = data?.domain_reports?.['Dr. Lena Vance'] || '';
      const combined = synthesis + (seismicReport ? '\n\n' + seismicReport : '');
      setNarrative(combined || 'No analysis available.');
      const scoreMatch = combined.match(/risk\s*(?:score)?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*\/?\s*10/i);
      setRiskScore(scoreMatch ? parseFloat(scoreMatch[1]) : null);
      setLastUpdated(data?.timestamp ? new Date(data.timestamp).toLocaleString() : new Date().toLocaleString());
      setExpanded(true);
    } catch (e: any) {
      setError(e?.message || 'Failed to generate risk narrative.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRiskNarrative();
  }, []);

  const getRiskColor = (score: number | null): string => {
    if (score === null) return '#94a3b8';
    if (score >= 7) return '#ef4444';
    if (score >= 4) return '#f59e0b';
    return '#22c55e';
  };

  const getRiskLabel = (score: number | null): string => {
    if (score === null) return 'Unknown';
    if (score >= 7) return 'HIGH';
    if (score >= 4) return 'ELEVATED';
    return 'LOW';
  };

  return (
    <div className="w-full rounded-xl border border-slate-700 bg-slate-800/60 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Activity size={18} className="text-orange-400" />
          <h3 className="text-sm font-semibold text-slate-200">Seismic Risk Narrative — 72h Outlook</h3>
        </div>
        <button
          onClick={fetchRiskNarrative}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-orange-600 hover:bg-orange-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
        >
          {loading ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              Analyzing...
            </>
          ) : (
            <>
              <RefreshCw size={14} />
              Generate Risk Narrative
            </>
          )}
        </button>
      </div>

      {riskScore !== null && (
        <div className="flex items-center gap-3 mb-3">
          <div
            className="flex items-center justify-center w-14 h-14 rounded-full border-2 text-lg font-bold"
            style={{ borderColor: getRiskColor(riskScore), color: getRiskColor(riskScore) }}
          >
            {riskScore.toFixed(1)}
          </div>
          <div>
            <span
              className="text-xs font-bold px-2 py-0.5 rounded"
              style={{ backgroundColor: getRiskColor(riskScore) + '22', color: getRiskColor(riskScore) }}
            >
              {getRiskLabel(riskScore)} RISK
            </span>
            {lastUpdated && (
              <p className="text-[10px] text-slate-500 mt-1">Last updated: {lastUpdated}</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="mb-3 p-3 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-xs">
          {error}
        </div>
      )}

      {loading && !narrative && (
        <div className="flex items-center gap-2 text-slate-400 text-xs py-4">
          <Loader2 size={14} className="animate-spin" />
          Qwen 14B analyzing cross-domain seismic patterns...
        </div>
      )}

      {narrative && expanded && (
        <div className="mt-2">
          <div className="prose prose-invert prose-sm max-h-64 overflow-y-auto text-slate-300 text-xs leading-relaxed whitespace-pre-wrap break-words">
            {narrative.replace(/\*\*(.*?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/\*(.*?)\*/g, '$1')}
          </div>
          <button
            onClick={() => setExpanded(false)}
            className="mt-2 text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
          >
            Collapse
          </button>
        </div>
      )}

      {!narrative && !loading && !error && (
        <p className="text-xs text-slate-500 py-2">
          Click "Generate Risk Narrative" to run the 7-persona cross-domain precursor analysis.
        </p>
      )}
    </div>
  );
};
export default SeismicAiButtonSeismicRiskN_06;