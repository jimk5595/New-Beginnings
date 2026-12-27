import React, { useEffect, useState } from 'react';



const OceanicintelligenceAiButtonOcean_05:  React.FC = () => {
  const [briefing, setBriefing] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generateBriefing = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ocean/briefing');
      if (!res.ok) throw new Error('Briefing unavailable');
      const data = await res.json();
      setBriefing(data.briefing || 'No briefing available.');
    } catch (e: any) {
      setError(e.message || 'Failed to generate ocean briefing.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (loading) {
        setLoading(false);
        setError('Ocean briefing generation timed out — please retry.');
      }
    }, 15000);
    return () => clearTimeout(t);
  }, [loading]);

  return (
    <div className="w-full">
      <button
        onClick={generateBriefing}
        disabled={loading}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.75rem 1.5rem',
          background: loading ? '#334155' : '#0ea5e9',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          cursor: loading ? 'not-allowed' : 'pointer',
          fontSize: '0.95rem',
          fontWeight: 600,
          transition: 'background 0.2s',
          width: '100%',
          justifyContent: 'center'
        }}
      >
        {loading ? (
          <>
            <RefreshCw size={18} style={{ animation: 'spin 1s linear infinite' }} />
            Generating Ocean Briefing…
          </>
        ) : (
          <>
            <Waves size={18} />
            Ocean Briefing
          </>
        )}
      </button>

      {error && (
        <div style={{
          marginTop: '0.75rem',
          padding: '0.75rem 1rem',
          background: '#1e293b',
          border: '1px solid #ef4444',
          borderRadius: '6px',
          color: '#fca5a5',
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span>{error}</span>
          <button
            onClick={generateBriefing}
            style={{
              marginLeft: '0.75rem',
              padding: '0.25rem 0.75rem',
              background: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: 600
            }}
          >
            Retry
          </button>
        </div>
      )}

      {briefing && !loading && (
        <div style={{
          marginTop: '0.75rem',
          padding: '1rem 1.25rem',
          background: '#0f172a',
          border: '1px solid #334155',
          borderRadius: '8px',
          color: '#e2e8f0',
          fontSize: '0.9rem',
          lineHeight: 1.7,
          whiteSpace: 'pre-wrap',
          maxHeight: '400px',
          overflowY: 'auto'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.75rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #1e293b'
          }}>
            <Activity size={16} style={{ color: '#22d3ee' }} />
            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#22d3ee', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Marin Kai — Ocean Briefing
            </span>
          </div>
          {briefing}
        </div>
      )}

      {loading && !briefing && (
        <div style={{
          marginTop: '0.75rem',
          padding: '1.5rem',
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: '8px',
          textAlign: 'center',
          color: '#94a3b8',
          fontSize: '0.85rem'
        }}>
          <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: '0.5rem', color: '#0ea5e9' }} />
          <div>Marin Kai is synthesizing multi-source marine intelligence…</div>
        </div>
      )}
    </div>
  );
};
export default OceanicintelligenceAiButtonOcean_05;