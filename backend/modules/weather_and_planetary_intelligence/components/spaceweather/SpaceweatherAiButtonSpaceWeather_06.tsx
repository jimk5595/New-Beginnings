import React, { useCallback, useEffect, useState } from 'react';



const SpaceweatherAiButtonSpaceWeather_06:  React.FC = () => {
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalysis = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current', { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`Backend returned ${res.status}`);
      const data = await res.json();
      const kpIndex = typeof data.kp_index === 'number' ? data.kp_index : 0;
      const solarWindSpeed = typeof data.solar_wind_speed === 'number' ? data.solar_wind_speed : 0;
      const bz = typeof data.imf_bz === 'number' ? data.imf_bz : 0;
      const plasmaDensity = typeof data.plasma_density === 'number' ? data.plasma_density : 0;
      const radioFlux = typeof data.radio_flux_sfu === 'number' ? data.radio_flux_sfu : 0;
      const flares = data.solar_flares_24h || { X: 0, M: 0, C: 0 };
      const auroraLat = typeof data.aurora_oval_lat === 'number' ? data.aurora_oval_lat : 66.5;

      const promptData = `CURRENT SPACE WEATHER TELEMETRY:\nKp Index: ${kpIndex}\nSolar Wind Speed: ${solarWindSpeed} km/s\nIMF Bz: ${bz} nT\nPlasma Density: ${plasmaDensity} p/cm³\nRadio Flux (10.7cm): ${radioFlux} sfu\nSolar Flares 24h — X-class: ${flares.X}, M-class: ${flares.M}, C-class: ${flares.C}\nAurora Oval Southernmost Latitude: ${auroraLat}°\n\nExplain in plain English what these readings mean for Earth systems today. Cover: geomagnetic storm risk, aurora visibility potential, satellite/GPS impact, power grid vulnerability, HF radio propagation effects, and any actionable advice for people on the ground. Keep it accessible to a non-scientist but technically accurate.`;

      const aiRes = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: promptData, model: 'qwen-14b', persona_name: 'Julian Rourke' }),
      });
      if (!aiRes.ok) throw new Error(`AI service returned ${aiRes.status}`);
      const aiData = await aiRes.json();
      const text = aiData.response || aiData.text || aiData.message || '';
      const cleaned = text
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/\*(.*?)\*/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/`([^`]*)`/g, '$1')
        .trim();
      setAnalysis(cleaned || 'Analysis complete — no narrative available.');
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setError('Request timed out after 10 seconds. Please retry.');
      } else {
        setError(err.message || 'Failed to generate space weather analysis.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    return () => {};
  }, []);

  return (
    <div className="w-full">
      <button
        onClick={fetchAnalysis}
        disabled={loading}
        className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all duration-200 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? (
          <>
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            Analyzing Space Weather…
          </>
        ) : (
          <>
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
            Space Weather Impact Analysis
          </>
        )}
      </button>

      {error && (
        <div className="mt-3 p-4 rounded-xl bg-red-900/30 border border-red-700/50">
          <p className="text-red-300 text-sm font-medium">{error}</p>
          <button
            onClick={fetchAnalysis}
            className="mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-800/50 text-red-200 hover:bg-red-700/50 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {analysis && !loading && (
        <div className="mt-4 p-5 rounded-xl bg-slate-800/60 border border-indigo-700/40 backdrop-blur-sm">
          <div className="flex items-center gap-2 mb-3">
            <svg className="h-5 w-5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
            <span className="text-indigo-300 text-xs font-bold uppercase tracking-wider">
              Julian Rourke — Geospace Intelligence Briefing
            </span>
          </div>
          <p className="text-slate-200 text-sm leading-relaxed whitespace-pre-wrap">
            {analysis}
          </p>
          <div className="mt-3 pt-3 border-t border-slate-700/50 flex items-center justify-between">
            <span className="text-slate-500 text-xs">
              Generated via Qwen 14B · Real-time NOAA SWPC telemetry
            </span>
            <button
              onClick={fetchAnalysis}
              className="text-indigo-400 text-xs font-medium hover:text-indigo-300 transition-colors"
            >
              Refresh
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
export default SpaceweatherAiButtonSpaceWeather_06;