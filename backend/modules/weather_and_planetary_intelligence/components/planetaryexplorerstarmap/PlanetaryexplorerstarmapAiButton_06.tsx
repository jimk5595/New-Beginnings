import React, { useEffect, useState } from 'react';



const PlanetaryexplorerstarmapAiButton_06:  React.FC = () => {
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const fetchRecommendations = async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/tonight');
      if (!res.ok) throw new Error('Backend unavailable');
      const data = await res.json();
      if (Array.isArray(data.recommendations)) {
        setRecommendations(data.recommendations);
      } else if (typeof data.synthesis === 'string' && data.synthesis.length > 0) {
        setRecommendations([data.synthesis]);
      } else {
        setRecommendations([]);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to generate recommendations');
      setRecommendations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!navigator.geolocation) {
      fetchRecommendations(40.7128, -74.0060);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchRecommendations(pos.coords.latitude, pos.coords.longitude),
      () => fetchRecommendations(40.7128, -74.0060),
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    if (!loading && !error && recommendations.length === 0) {
      const t = setTimeout(() => {
        setError('Data acquisition timed out after 10 seconds');
      }, 10000);
      return () => clearTimeout(t);
    }
  }, [loading, error, recommendations.length]);

  return (
    <div className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold text-indigo-300 flex items-center gap-2">
          ✨ What Is Interesting Tonight
        </h3>
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded bg-slate-700/50"
        >
          {expanded ? 'Collapse' : 'Expand'}
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-slate-400 text-sm py-4">
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          Generating your personalized sky watching recommendations...
        </div>
      )}

      {error && !loading && (
        <div className="text-sm text-red-400 py-2">
          <p className="mb-2">{error}</p>
          <button
            onClick={() => fetchRecommendations(40.7128, -74.0060)}
            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs rounded"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && recommendations.length > 0 && (
        <ul className={`space-y-2 text-sm text-slate-300 ${expanded ? '' : 'max-h-48 overflow-y-auto'}`}>
          {(Array.isArray(recommendations) ? recommendations : []).map((rec, idx) => (
            <li key={idx} className="flex items-start gap-2 py-1">
              <span className="text-indigo-400 mt-0.5 shrink-0">•</span>
              <span>{rec}</span>
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && recommendations.length === 0 && (
        <p className="text-sm text-slate-500 py-2">No recommendations available at this time.</p>
      )}
    </div>
  );
};
export default PlanetaryexplorerstarmapAiButton_06;