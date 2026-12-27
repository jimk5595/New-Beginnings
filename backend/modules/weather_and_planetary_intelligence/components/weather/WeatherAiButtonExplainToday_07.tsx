import React, { useEffect, useState } from 'react';



const WeatherAiButtonExplainToday_07:  React.FC = () => {
  const [explanation, setExplanation] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<boolean>(false);

  const fetchExplanation = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ai/explain-today');
      if (!res.ok) throw new Error(`Backend returned ${res.status}`);
      const data = await res.json();
      if (data.explanation && typeof data.explanation === 'string') {
        setExplanation(data.explanation);
      } else {
        setExplanation('Forecast summary is currently unavailable. Please try again shortly.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to generate explanation.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (loading) {
        setLoading(false);
        setError('Request timed out — please retry.');
      }
    }, 10000);
    return () => clearTimeout(timeout);
  }, [loading]);

  return (
    <div style={{ width: '100%', margin: '1rem 0' }}>
      <button
        onClick={fetchExplanation}
        disabled={loading}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.625rem 1.25rem',
          borderRadius: '0.5rem',
          border: '1px solid #3b82f6',
          backgroundColor: loading ? '#1e3a5f' : '#2563eb',
          color: '#ffffff',
          fontSize: '0.9rem',
          fontWeight: 600,
          cursor: loading ? 'not-allowed' : 'pointer',
          transition: 'background-color 0.2s ease',
          outline: 'none',
        }}
      >
        {loading ? (
          <>
            <span
              style={{
                display: 'inline-block',
                width: '14px',
                height: '14px',
                border: '2px solid rgba(255,255,255,0.3)',
                borderTopColor: '#ffffff',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
              }}
            />
            Generating…
          </>
        ) : (
          <>🧠 Explain Today</>
        )}
      </button>

      {error && (
        <div
          style={{
            marginTop: '0.75rem',
            padding: '0.75rem 1rem',
            borderRadius: '0.5rem',
            backgroundColor: '#451a1a',
            border: '1px solid #dc2626',
            color: '#fca5a5',
            fontSize: '0.85rem',
          }}
        >
          <strong>Error:</strong> {error}{' '}
          <button
            onClick={fetchExplanation}
            style={{
              marginLeft: '0.5rem',
              padding: '0.25rem 0.5rem',
              borderRadius: '0.25rem',
              border: '1px solid #fca5a5',
              backgroundColor: 'transparent',
              color: '#fca5a5',
              cursor: 'pointer',
              fontSize: '0.8rem',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {explanation && !loading && (
        <div
          style={{
            marginTop: '0.75rem',
            padding: '1rem',
            borderRadius: '0.5rem',
            backgroundColor: '#0f1729',
            border: '1px solid #1e3a5f',
            color: '#cbd5e1',
            fontSize: '0.9rem',
            lineHeight: 1.65,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: expanded ? '0.5rem' : 0,
            }}
          >
            <span style={{ fontWeight: 700, color: '#93c5fd', fontSize: '0.85rem' }}>
              AI Forecast Summary
            </span>
            <button
              onClick={() => setExpanded((p) => !p)}
              style={{
                background: 'none',
                border: 'none',
                color: '#60a5fa',
                cursor: 'pointer',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}
            >
              {expanded ? 'Collapse ▲' : 'Expand ▼'}
            </button>
          </div>
          {(expanded || explanation.length <= 300) ? (
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{explanation}</p>
          ) : (
            <p style={{ margin: 0 }}>
              {explanation.slice(0, 300)}…{' '}
              <span
                onClick={() => setExpanded(true)}
                style={{ color: '#60a5fa', cursor: 'pointer', fontWeight: 600 }}
              >
                Read more
              </span>
            </p>
          )}
        </div>
      )}

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
export default WeatherAiButtonExplainToday_07;