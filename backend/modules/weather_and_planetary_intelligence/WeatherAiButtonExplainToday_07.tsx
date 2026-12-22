import React, { useState } from 'react';
const WeatherAiButtonExplainToday_07:  React.FC = () => {
  const [explanation, setExplanation] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<boolean>(false);

  const fetchExplanation = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!navigator.geolocation) {
        throw new Error("Geolocation not supported");
      }
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000, maximumAge: 30000 });
      });
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;

      const currentRes = await fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${lat}&lon=${lon}`);
      const dailyRes = await fetch(`/api/weather_and_planetary_intelligence/weather/daily?lat=${lat}&lon=${lon}`);
      const hourlyRes = await fetch(`/api/weather_and_planetary_intelligence/weather/hourly?lat=${lat}&lon=${lon}`);

      const currentData = currentRes.ok ? await currentRes.json() : {};
      const dailyData = dailyRes.ok ? await dailyRes.json() : {};
      const hourlyData = hourlyRes.ok ? await hourlyRes.json() : {};

      const promptContext = `CURRENT CONDITIONS:\n${JSON.stringify(currentData)}\n\nTODAY'S DAILY FORECAST:\n${JSON.stringify(Array.isArray(dailyData?.items) ? dailyData.items.slice(0, 1) : [])}\n\nNEXT 24 HOURS HOURLY:\n${JSON.stringify(Array.isArray(hourlyData?.items) ? hourlyData.items.slice(0, 24) : [])}`;

      const llmRes = await fetch("/api/chat/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "qwen-7b",
          messages: [
            { role: "system", content: "You are a friendly weather analyst. Given raw forecast data, produce a plain English summary of today's weather in 3-5 sentences. Be conversational, mention temperature range, precipitation chances, wind, and any notable conditions. No jargon." },
            { role: "user", content: promptContext }
          ],
          max_tokens: 512
        })
      });

      if (!llmRes.ok) throw new Error("AI service unavailable");
      const llmData = await llmRes.json();
      const text = llmData?.choices?.[0]?.message?.content || llmData?.response || llmData?.text || "";
      setExplanation(text.trim());
      setExpanded(true);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to generate explanation";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ width: "100%", marginBottom: "1rem" }}>
      <button
        onClick={fetchExplanation}
        disabled={loading}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.625rem 1.25rem",
          borderRadius: "0.5rem",
          border: "1px solid rgba(99,102,241,0.4)",
          background: loading ? "rgba(99,102,241,0.1)" : "linear-gradient(135deg, rgba(99,102,241,0.15), rgba(168,85,247,0.15))",
          color: "#a5b4fc",
          fontSize: "0.875rem",
          fontWeight: 600,
          cursor: loading ? "wait" : "pointer",
          transition: "all 0.2s ease",
          width: "100%",
          justifyContent: "center"
        }}
      >
        {loading ? (
          <>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: "spin 1s linear infinite" }}>
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            Analyzing Today&apos;s Forecast...
          </>
        ) : (
          <>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z" />
              <path d="M9 21h6M10 17v4M14 17v4" />
            </svg>
            ✨ Explain Today with AI
          </>
        )}
      </button>

      {error && (
        <div style={{ marginTop: "0.5rem", padding: "0.5rem 0.75rem", borderRadius: "0.375rem", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5", fontSize: "0.8rem" }}>
          {error}
        </div>
      )}

      {expanded && explanation && (
        <div style={{
          marginTop: "0.75rem",
          padding: "1rem",
          borderRadius: "0.625rem",
          background: "linear-gradient(135deg, rgba(99,102,241,0.08), rgba(168,85,247,0.06))",
          border: "1px solid rgba(99,102,241,0.25)",
          position: "relative"
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#818cf8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              AI Weather Summary
            </span>
            <button
              onClick={() => setExpanded(false)}
              style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: "1rem", lineHeight: 1, padding: "0.25rem" }}
            >
              ✕
            </button>
          </div>
          <p style={{ margin: 0, fontSize: "0.875rem", lineHeight: 1.7, color: "#d1d5db", whiteSpace: "pre-wrap" }}>
            {explanation}
          </p>
          <div style={{ marginTop: "0.75rem", paddingTop: "0.5rem", borderTop: "1px solid rgba(99,102,241,0.15)", display: "flex", alignItems: "center", gap: "0.375rem" }}>
            <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#818cf8" }} />
            <span style={{ fontSize: "0.7rem", color: "#6b7280" }}>Powered by Qwen 7B • Plain English Analysis</span>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};
export default WeatherAiButtonExplainToday_07;