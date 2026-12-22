import React, { useEffect, useState } from 'react';
const SkymapQwenBUsedForQuick_04:  React.FC = () => {
  const [aiOutput, setAiOutput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [starData, setStarData] = useState<any[]>([]);
  const [planetData, setPlanetData] = useState<any[]>([]);
  const [selectedBody, setSelectedBody] = useState<string>('');

  useEffect(() => {
    const fetchStars = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/stars');
        if (res.ok) {
          const data = await res.json();
          setStarData(Array.isArray(data.stars) ? data.stars : []);
        }
      } catch {}
    };
    const fetchPlanets = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/planets');
        if (res.ok) {
          const data = await res.json();
          setPlanetData(Array.isArray(data.planets) ? data.planets : []);
        }
      } catch {}
    };
    fetchStars();
    fetchPlanets();
  }, []);

  const runQuickAnalysis = async () => {
    setLoading(true);
    setAiOutput('Analyzing...');
    try {
      const target = selectedBody || 'the current sky';
      const prompt = `You are a quick-analysis assistant. Given these celestial observations:\n\nStars catalogued: ${starData.length}\nPlanets visible: ${planetData.map(p => p.name).join(', ') || 'none'}\n${selectedBody ? `Selected body: ${selectedBody}` : ''}\n\nProvide a concise 2-3 sentence summary of what is notable in the current sky configuration.`;
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, model: 'qwen7b', max_tokens: 512 })
      });
      if (res.ok) {
        const data = await res.json();
        setAiOutput(data.response || data.text || 'No analysis returned.');
      } else {
        setAiOutput('Analysis service unavailable.');
      }
    } catch {
      setAiOutput('Connection error during analysis.');
    } finally {
      setLoading(false);
    }
  };

  const getConstellationLabel = (ra: number, dec: number): string => {
    if (ra >= 5 && ra <= 6.5 && dec >= -10 && dec <= 10) return 'Orion';
    if (ra >= 11 && ra <= 14 && dec >= 49 && dec <= 62) return 'Ursa Major';
    if (ra >= 0 && ra <= 2 && dec >= 56 && dec <= 64) return 'Cassiopeia';
    return '';
  };

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-900 rounded-xl">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-100">Sky Map — Quick Analysis</h3>
        <span className="text-xs px-2 py-1 rounded bg-indigo-900 text-indigo-300 font-mono">Qwen 7B · Quick Mode</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-slate-800 rounded-lg p-3">
          <p className="text-xs text-slate-400 mb-1">Catalogued Stars</p>
          <p className="text-2xl font-bold text-cyan-300">{starData.length}</p>
        </div>
        <div className="bg-slate-800 rounded-lg p-3">
          <p className="text-xs text-slate-400 mb-1">Visible Planets</p>
          <p className="text-2xl font-bold text-amber-300">{planetData.length}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(Array.isArray(planetData) ? planetData : []).map((p: any) => (
          <button
            key={p.name}
            onClick={() => setSelectedBody(p.name === selectedBody ? '' : p.name)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              selectedBody === p.name
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {starData.length > 0 && (
        <div className="bg-slate-800 rounded-lg p-3 max-h-48 overflow-y-auto">
          <p className="text-xs text-slate-400 mb-2 font-medium">Notable Stars</p>
          {(Array.isArray(starData) ? starData.slice(0, 20) : []).map((s: any, i: number) => {
            const label = getConstellationLabel(s.ra / 15, s.dec);
            return (
              <div key={i} className="flex justify-between text-xs text-slate-300 py-1 border-b border-slate-700 last:border-0">
                <span>RA {typeof s.ra === 'number' ? s.ra.toFixed(2) : '--'}° · Dec {typeof s.dec === 'number' ? s.dec.toFixed(2) : '--'}°</span>
                <span className="text-slate-500">mag {typeof s.mag === 'number' ? s.mag.toFixed(1) : '--'}{label ? ` · ${label}` : ''}</span>
              </div>
            );
          })}
        </div>
      )}

      <button
        onClick={runQuickAnalysis}
        disabled={loading}
        className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm disabled:opacity-50 transition-colors"
      >
        {loading ? 'Analyzing…' : '⚡ Quick Sky Summary (Qwen 7B)'}
      </button>

      {aiOutput && (
        <div className="bg-slate-800 border border-indigo-800 rounded-lg p-3">
          <p className="text-xs text-indigo-400 font-medium mb-1">AI Quick Analysis</p>
          <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{aiOutput}</p>
        </div>
      )}
    </div>
  );
};
export default SkymapQwenBUsedForQuick_04;