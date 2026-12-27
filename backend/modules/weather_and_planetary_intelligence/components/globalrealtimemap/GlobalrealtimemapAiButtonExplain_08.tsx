import React, { useState } from 'react';



const GlobalrealtimemapAiButtonExplain_08:  React.FC = () => {
  const [narrative, setNarrative] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const generateExplanation = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (!res.ok) throw new Error('Hazard data unavailable');
      const data = await res.json();

      const quakeCount = Array.isArray(data?.earthquakes) ? data.earthquakes.length : 0;
      const volcanoCount = Array.isArray(data?.volcanoes) ? data.volcanoes?.filter((v: any) => v.alert_level !== 'normal' && v.alert_level !== 'background').length : 0;
      const stormCount = Array.isArray(data?.storms) ? data.storms.length : 0;
      const fireCount = Array.isArray(data?.fires) ? data.fires.length : 0;
      const floodCount = Array.isArray(data?.floods) ? data.floods.length : 0;

      const prompt = `You are a global hazard analyst. Based on the following real-time Earth observation data, write a concise narrative (3-5 sentences) explaining everything currently significant on the global map. Be specific with numbers and regions.\n\nCurrent Active Hazards:\n- Earthquakes (M2.5+, 7-day): ${quakeCount}\n- Active Volcanic Alerts: ${volcanoCount}\n- Tropical Storms: ${stormCount}\n- Wildfire Hotspots (VIIRS): ${fireCount}\n- Flood Events (GDACS): ${floodCount}\n${data?.persona_analysis ? `\nAnalyst Context: ${data.persona_analysis}` : ''}\n\nWrite a clear, authoritative summary of what's happening on Earth right now.`;

      const llmRes = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, model: 'qwen-14b' })
      });

      if (llmRes.ok) {
        const llmData = await llmRes.json();
        setNarrative(llmData.response || llmData.text || llmData.message || 'Analysis complete but no narrative returned.');
      } else {
        throw new Error('LLM service unavailable');
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to generate explanation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ marginTop: '1rem' }}>
      <button
        onClick={generateExplanation}
        disabled={loading}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.6rem 1.2rem',
          borderRadius: '8px',
          border: '1px solid #6366f1',
          background: loading ? '#334155' : '#4f46e5',
          color: '#fff',
          cursor: loading ? 'not-allowed' : 'pointer',
          fontSize: '0.875rem',
          fontWeight: 600,
          transition: 'background 0.2s'
        }}
      >
        {loading ? 'Generating…' : '🧠 Explain This Map'}
      </button>

      {error && (
        <div style={{ marginTop: '0.5rem', padding: '0.5rem 0.75rem', background: '#7f1d1d', borderRadius: '6px', color: '#fca5a5', fontSize: '0.8rem' }}>
          {error} — <button onClick={generateExplanation} style={{ background: 'none', border: 'none', color: '#fca5a5', textDecoration: 'underline', cursor: 'pointer' }}>Retry</button>
        </div>
      )}

      {narrative && (
        <div style={{ marginTop: '0.75rem', padding: '1rem', background: '#1e293b', borderRadius: '8px', border: '1px solid #334155' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>AI Narrative Summary</span>
            <button
              onClick={() => setExpanded(p => !p)}
              style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', fontSize: '0.75rem' }}
            >
              {expanded ? 'Collapse' : 'Expand'}
            </button>
          </div>
          <p style={{
            color: '#e2e8f0',
            fontSize: '0.875rem',
            lineHeight: 1.6,
            margin: 0,
            overflow: expanded ? 'visible' : 'hidden',
            display: expanded ? 'block' : '-webkit-box',
            WebkitLineClamp: expanded ? undefined : 4,
            WebkitBoxOrient: 'vertical' as any
          }}>
            {narrative}
          </p>
        </div>
      )}
    </div>
  );
};
export default GlobalrealtimemapAiButtonExplain_08;