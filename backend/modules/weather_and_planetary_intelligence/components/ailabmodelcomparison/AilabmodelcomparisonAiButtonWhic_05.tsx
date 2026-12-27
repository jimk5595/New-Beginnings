import React, { useEffect, useState } from 'react';



const AilabmodelcomparisonAiButtonWhic_05:  React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [comparisonPoints, setComparisonPoints] = useState<any[]>([]);

  useEffect(() => {
    const fetchPoints = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/ailab/models?lat=40.7128&lon=-74.006');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.comparison_points)) {
            setComparisonPoints(data.comparison_points);
          }
        }
      } catch {}
    };
    fetchPoints();
  }, []);

  const handleTrustAnalysis = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      setError('Model trust analysis timed out — retry');
    }, 10000);
    try {
      const dataBlock = Array.isArray(comparisonPoints) && comparisonPoints.length > 0
        ? comparisonPoints?.map((p: any) => `${p.hour_label}: GFS=${typeof p.gfs_temp === 'number' ? p.gfs_temp.toFixed(1) : '--'}°F, ECMWF=${typeof p.ecmwf_temp === 'number' ? p.ecmwf_temp.toFixed(1) : '--'}°F, ICON=${typeof p.icon_temp === 'number' ? p.icon_temp.toFixed(1) : '--'}°F, HRRR=${typeof p.hrrr_temp === 'number' ? p.hrrr_temp.toFixed(1) : '--'}°F`).join('\n')
        : 'No model comparison data available.';
      const temps = comparisonPoints?.filter((p: any) => typeof p.gfs_temp === 'number').map((p: any) => ({ gfs: p.gfs_temp, ecmwf: p.ecmwf_temp, icon: p.icon_temp })).filter((t: any) => t.gfs != null);
      let spreadInfo = '';
      if (temps.length > 0) {
        const spreads = temps?.map((t: any) => {
          const vals = [t.gfs, t.ecmwf, t.icon].filter((v: any) => v != null);
          return vals.length > 1 ? Math.max(...vals) - Math.min(...vals) : 0;
        });
        const avgSpread = spreads?.reduce((a: number, b: number) => a + b, 0) / spreads.length;
        spreadInfo = `Average inter-model spread: ${avgSpread.toFixed(1)}°F across ${temps.length} hours.`;
      }
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `You are a meteorological model reliability analyst. Given the following multi-model forecast comparison data for the next 24 hours:\n\n${dataBlock}\n\n${spreadInfo}\n\nAnalyze which forecasting model is most reliable for current conditions. Consider: inter-model agreement, regional model strengths (HRRR for CONUS short-range, ECMWF for medium-range skill, GFS for global coverage), and typical bias patterns. Provide a clear recommendation with reasoning in 3-5 sentences. If spread is high (>5°F average), flag low confidence. If models agree closely (<2°F), recommend the highest-resolution model available.`
        })
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        setresponse === 'string' ? data.response : typeof data.message === 'string' ? data.message : JSON.stringify(data));
      } else {
        setError('AI analysis service returned an error.');
      }
    } catch (e: any) {
      clearTimeout(timeoutId);
      setError(e?.message || 'Failed to reach AI analysis service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 w-full">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-lg bg-blue-600/20 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Which Model Should I Trust?</h3>
          <p className="text-xs text-slate-400">AI-powered reliability analysis of current forecast models</p>
        </div>
      </div>
      {Array.isArray(comparisonPoints) && comparisonPoints.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          <span className="px-2 py-1 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">GFS</span>
          <span className="px-2 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">ECMWF</span>
          <span className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">ICON</span>
          {comparisonPoints?.some((p: any) => typeof p.hrrr_temp === 'number') && (
            <span className="px-2 py-1 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">HRRR</span>
          )}
          <span className="ml-auto text-slate-500">{comparisonPoints.length} hours loaded</span>
        </div>
      )}
      <button
        onClick={handleTrustAnalysis}
        disabled={loading}
        className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium transition-colors ${loading ? 'bg-slate-700 text-slate-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
            Analyzing model reliability...
          </span>
        ) : 'Run Model Trust Analysis'}
      </button>
      {error && (
        <div className="mt-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20 flex items-start gap-2">
          <span className="text-red-400 text-sm mt-0.5">⚠</span>
          <div className="flex-1">
            <p className="text-sm text-red-300">{error}</p>
            <button onClick={handleTrustAnalysis} className="mt-1 text-xs text-red-400 underline hover:text-red-300">Retry</button>
          </div>
        </div>
      )}
      {result && (
        <div className="mt-4 p-4 rounded-lg bg-slate-900/60 border border-slate-600">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-xs font-medium text-green-400 uppercase tracking-wide">AI Recommendation</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">{result}</p>
        </div>
      )}
    </div>
  );
};
export default AilabmodelcomparisonAiButtonWhic_05;