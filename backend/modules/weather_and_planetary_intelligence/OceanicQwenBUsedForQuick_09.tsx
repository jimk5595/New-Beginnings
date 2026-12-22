import React, { useCallback, useEffect, useRef, useState } from 'react';
const OceanicQwenBUsedForQuick_09:  React.FC = () => {
  const [oceanData, setOceanData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [aiSummary, setAiSummary] = React.useState<string>("");
  const [aiRiskNarrative, setAiRiskNarrative] = React.useState<string>("");
  const [aiLoading, setAiLoading] = React.useState(false);
  const [riskLoading, setRiskLoading] = React.useState(false);
  const [selectedRegion, setSelectedRegion] = React.useState("North Atlantic");
  const [mapRef, setMapRef] = React.useState<any>(null);
  const mapContainerRef = React.useRef<HTMLDivElement | null>(null);
  const markerLayerRef = React.useRef<any>(null);
  const sstLayerRef = React.useRef<any>(null);
  const currentArrowLayerRef = React.useRef<any>(null);

  const regions: Record<string, { lat: number; lon: number }> = {
    "North Atlantic": { lat: 40.0, lon: -40.0 },
    "South Pacific": { lat: -25.0, lon: -140.0 },
    "Indian Ocean": { lat: -20.0, lon: 75.0 },
    "Gulf Stream": { lat: 35.0, lon: -65.0 },
    "Equatorial Pacific": { lat: 0.0, lon: -150.0 },
    "North Pacific": { lat: 40.0, lon: 160.0 },
    "Mediterranean Sea": { lat: 35.0, lon: 18.0 },
    "Caribbean Sea": { lat: 15.0, lon: -75.0 }
  };

  const coords = regions[selectedRegion] || regions["North Atlantic"];

  const fetchData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = await res.json();
        setOceanData(data);
      }
    } catch (e) {
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData(coords.lat, coords.lon);
  }, [coords.lat, coords.lon, fetchData]);

  React.useEffect(() => {
    if (!mapContainerRef.current || mapRef) return;
    const L = (window as any).L;
    if (!L) return;
    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true
    }).setView([coords.lat, coords.lon], 4);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB',
      zIndex: 100
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    currentArrowLayerRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    setMapRef(map);
  }, []);

  React.useEffect(() => {
    if (!mapRef) return;
    const L = (window as any).L;
    if (!L) return;
    mapRef.setView([coords.lat, coords.lon], 4);
    setTimeout(() => mapRef.invalidateSize(), 100);
  }, [selectedRegion, mapRef]);

  React.useEffect(() => {
    if (!mapRef || !oceanData) return;
    const L = (window as any).L;
    if (!L) return;

    if (markerLayerRef.current) markerLayerRef.current.clearLayers();
    if (currentArrowLayerRef.current) currentArrowLayerRef.current.clearLayers();
    if (sstLayerRef.current) {
      mapRef.removeLayer(sstLayerRef.current);
      sstLayerRef.current = null;
    }

    if (oceanData.owm_api_key) {
      sstLayerRef.current = L.tileLayer(
        `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${oceanData.owm_api_key}`,
        { opacity: 0.65, zIndex: 200, attribution: '©OpenWeatherMap' }
      ).addTo(mapRef);
    }

    const vectors = Array.isArray(oceanData.current_vectors) ? oceanData.current_vectors : [];
    vectors.forEach((v: any) => {
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      const speed = typeof v.speed_kt === 'number' ? v.speed_kt : 0;
      const dir = typeof v.direction_deg === 'number' ? v.direction_deg : 0;
      const rad = (dir * Math.PI) / 180;
      const offset = Math.max(0.5, speed * 0.3);
      const endLat = v.lat + Math.cos(rad) * offset;
      const endLon = v.lon + Math.sin(rad) * offset;
      L.polyline([[v.lat, v.lon], [endLat, endLon]], {
        color: '#38bdf8',
        weight: 2 + speed * 0.5,
        opacity: 0.8
      }).bindPopup(`Current: ${speed.toFixed(1)} kt @ ${Math.round(dir)}°`).addTo(currentArrowLayerRef.current);
      L.circleMarker([v.lat, v.lon], {
        radius: 4,
        color: '#38bdf8',
        fillColor: '#0ea5e9',
        fillOpacity: 0.7
      }).bindPopup(`Speed: ${speed.toFixed(2)} kt<br>Direction: ${Math.round(dir)}°`).addTo(markerLayerRef.current);
    });
  }, [oceanData, mapRef]);

  const requestQuickSummary = async () => {
    setAiLoading(true);
    setAiSummary("");
    try {
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen-7b',
          messages: [
            { role: 'system', content: 'You are a marine conditions analyst. Provide a brief 2-3 sentence summary of current ocean conditions.' },
            { role: 'user', content: `Summarize current ocean conditions for ${selectedRegion}: SST=${oceanData?.sea_surface_temp ?? 'N/A'}°F, Wave Height=${oceanData?.wave_height ?? 'N/A'}m, Swell=${oceanData?.swell_height ?? 'N/A'}m from ${oceanData?.swell_direction_label ?? 'N/A'}, Current Speed=${oceanData?.current_speed ?? 'N/A'}kt.` }
          ]
        })
      });
      if (res.ok) {
        const d = await res.json();
        setAiSummary(d.response || d.text || "No summary available.");
      } else {
        setAiSummary("Quick summary unavailable — service temporarily offline.");
      }
    } catch {
      setAiSummary("Quick summary failed — check connection.");
    } finally {
      setAiLoading(false);
    }
  };

  const requestRiskNarrative = async () => {
    setRiskLoading(true);
    setAiRiskNarrative("");
    try {
      const res = await fetch('/api/chat/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen-14b',
          messages: [
            { role: 'system', content: 'You are Marin Kai, ocean intelligence specialist. Generate a detailed multi-source risk narrative analyzing ocean conditions, wave patterns, current dynamics, and maritime hazards.' },
            { role: 'user', content: `Generate a comprehensive marine risk assessment for ${selectedRegion} (${coords.lat}, ${coords.lon}). Data: SST=${oceanData?.sea_surface_temp ?? 'N/A'}°F, Waves=${oceanData?.wave_height ?? 'N/A'}m period=${oceanData?.wave_period ?? 'N/A'}s, Swell=${oceanData?.swell_height ?? 'N/A'}m @ ${oceanData?.swell_direction_label ?? 'N/A'}, Currents=${oceanData?.current_speed ?? 'N/A'}kt @ ${oceanData?.current_direction ?? 'N/A'}°. Include hazard analysis, navigation recommendations, and 72-hour outlook.` }
          ]
        })
      });
      if (res.ok) {
        const d = await res.json();
        setAiRiskNarrative(d.response || d.text || "Risk narrative unavailable.");
      } else {
        setAiRiskNarrative("Risk narrative unavailable — model busy.");
      }
    } catch {
      setAiRiskNarrative("Risk narrative generation failed.");
    } finally {
      setRiskLoading(false);
    }
  };

  const statCard = (label: string, value: string | number, unit: string, icon: React.ReactNode, color: string) => (
    <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50 flex flex-col gap-1">
      <div className="flex items-center gap-2 text-xs text-slate-400">{icon}<span>{label}</span></div>
      <div className="text-xl font-bold" style={{ color }}>{typeof value === 'number' ? value.toFixed(1) : value}<span className="text-sm font-normal text-slate-400 ml-1">{unit}</span></div>
    </div>
  );

  const dailyForecast = Array.isArray(oceanData?.daily_forecast) ? oceanData.daily_forecast : [];
  const currentVectors = Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : [];

  return (
    <div className="w-full min-h-screen bg-slate-900 text-white overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-bold text-cyan-400">Oceanic Intelligence</h2>
            <p className="text-sm text-slate-400 mt-1">Real-time marine conditions, currents, and AI-powered risk analysis</p>
          </div>
          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="bg-slate-800 border border-slate-600 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
          >
            {Object.keys(regions).map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        {loading && (
          <div className="flex items-center gap-3 text-slate-400 py-4">
            <div className="animate-spin h-5 w-5 border-2 border-cyan-400 border-t-transparent rounded-full"></div>
            <span>Loading oceanic telemetry...</span>
          </div>
        )}

        {!loading && oceanData && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {statCard("Sea Surface Temp", oceanData.sea_surface_temp ?? 0, "°F", <span className="text-orange-400">🌡</span>, "#fb923c")}
            {statCard("Wave Height", oceanData.wave_height ?? 0, "m", <span className="text-blue-400">🌊</span>, "#60a5fa")}
            {statCard("Wave Period", oceanData.wave_period ?? 0, "s", <span className="text-indigo-400">⏱</span>, "#818cf8")}
            {statCard("Swell Height", oceanData.swell_height ?? 0, "m", <span className="text-teal-400">📐</span>, "#2dd4bf")}
            {statCard("Swell Direction", oceanData.swell_direction_label ?? "--", "", <span className="text-purple-400">🧭</span>, "#a78bfa")}
            {statCard("Current Speed", oceanData.current_speed ?? 0, "kt", <span className="text-cyan-400">💨</span>, "#22d3ee")}
          </div>
        )}

        <div className="relative rounded-xl overflow-hidden border border-slate-700/50" style={{ height: '480px', width: '100%', maxHeight: '70vh' }}>
          <div ref={mapContainerRef} style={{ height: '100%', width: '100%' }} />
          {oceanData?.owm_api_key && (
            <div className="absolute bottom-3 left-3 bg-slate-900/90 rounded-lg px-3 py-2 text-xs z-[1000]" style={{ pointerEvents: 'none' }}>
              <div className="font-semibold text-slate-300 mb-1">SST Scale</div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-sm" style={{ background: '#3b82f6' }}></span>
                <span className="text-slate-400">Cold</span>
                <div className="w-20 h-2 rounded" style={{ background: 'linear-gradient(to right, #3b82f6, #22d3ee, #facc15, #ef4444)' }}></div>
                <span className="text-slate-400">Warm</span>
              </div>
            </div>
          )}
          {currentVectors.length > 0 && (
            <div className="absolute top-3 right-3 bg-slate-900/90 rounded-lg px-3 py-2 text-xs z-[1000]" style={{ pointerEvents: 'none' }}>
              <div className="text-cyan-400 font-semibold">Current Vectors: {currentVectors.length} points</div>
            </div>
          )}
        </div>

        {dailyForecast.length > 0 && (
          <div>
            <h3 className="text-lg font-semibold text-slate-200 mb-3">7-Day Marine Forecast</h3>
            <div className="flex flex-wrap gap-2">
              {dailyForecast.map((day: any, i: number) => (
                <div key={i} className="flex-1 bg-slate-800/60 rounded-lg p-3 border border-slate-700/50 min-w-[120px]" style={{ minWidth: '120px' }}>
                  <div className="text-xs text-slate-400 font-medium">{day.date || `Day ${i + 1}`}</div>
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex justify-between"><span className="text-slate-500">Wave</span><span className="text-blue-300">{typeof day.wave_height_ft === 'number' ? day.wave_height_ft.toFixed(1) : '--'} ft</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Period</span><span className="text-indigo-300">{typeof day.wave_period_s === 'number' ? day.wave_period_s.toFixed(0) : '--'} s</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Wind</span><span className="text-cyan-300">{typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph.toFixed(0) : '--'} mph</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Vis</span><span className="text-teal-300">{typeof day.visibility_mi === 'number' ? day.visibility_mi.toFixed(1) : '--'} mi</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-emerald-400">Quick Summary (Qwen 7B)</h3>
              <button
                onClick={requestQuickSummary}
                disabled={aiLoading || !oceanData}
                className="px-3 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {aiLoading ? "Analyzing..." : "Generate Quick Summary"}
              </button>
            </div>
            <div className="min-h-[80px] bg-slate-900/50 rounded-lg p-3 text-sm text-slate-300 leading-relaxed">
              {aiLoading && <span className="text-slate-500 italic">Generating quick analysis...</span>}
              {!aiLoading && aiSummary && <p>{aiSummary}</p>}
              {!aiLoading && !aiSummary && <span className="text-slate-600 italic">Click to generate a brief condition summary using Qwen 7B.</span>}
            </div>
          </div>

          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-violet-400">Risk Narrative (Qwen 14B)</h3>
              <button
                onClick={requestRiskNarrative}
                disabled={riskLoading || !oceanData}
                className="px-3 py-1.5 text-xs rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {riskLoading ? "Synthesizing..." : "Generate Risk Narrative"}
              </button>
            </div>
            <div className="min-h-[80px] max-h-[200px] overflow-y-auto bg-slate-900/50 rounded-lg p-3 text-sm text-slate-300 leading-relaxed">
              {riskLoading && <span className="text-slate-500 italic">Building multi-source risk assessment...</span>}
              {!riskLoading && aiRiskNarrative && <p>{aiRiskNarrative}</p>}
              {!riskLoading && !aiRiskNarrative && <span className="text-slate-600 italic">Click to generate a detailed risk narrative using Qwen 14B.</span>}
            </div>
          </div>
        </div>

        {oceanData?.persona_analysis && (
          <div className="bg-slate-800/30 rounded-xl border border-slate-700/40 p-4">
            <h3 className="text-sm font-semibold text-cyan-300 mb-2">Marin Kai — Domain Analysis</h3>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{oceanData.persona_analysis}</p>
          </div>
        )}

        {!loading && !oceanData && (
          <div className="text-center py-12 text-slate-500">
            <p>Unable to load oceanic data. Check backend connectivity.</p>
          </div>
        )}
      </div>
    </div>
  );
};
export default OceanicQwenBUsedForQuick_09;