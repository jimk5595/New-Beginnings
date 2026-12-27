import React, { useCallback, useEffect, useRef, useState } from 'react';



const OceanicintelligenceQwenBUsedForQ_07:  React.FC = () => {
  const OCEAN_REGIONS = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 }
  ];

  const [region, setRegion] = useState(OCEAN_REGIONS[0]);
  const [oceanData, setOceanData] = useState<any>(null);
  const [forecast, setForecast] = useState<any[]>([]);
  const [vectors, setVectors] = useState<any[]>([]);
  const [chartData, setChartData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSST, setShowSST] = useState(true);
  const [showCurrents, setShowCurrents] = useState(true);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);

  const mapRef = useRef<any>(null);
  const markerLayerRef = useRef<any>(null);
  const vectorLayerRef = useRef<any>(null);
  const sstLayerRef = useRef<any>(null);
  const coordsRef = useRef({ lat: 40.0, lon: -40.0 });

  const fetchOceanData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const url = `/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`;
      const res = await fetch(url);
      const data = res.ok ? await res.json() : {};
      setOceanData(data);
      
      if (data.daily_forecast && Array.isArray(data.daily_forecast)) {
        setForecast(data.daily_forecast);
      }
      
      if (data.current_vectors && Array.isArray(data.current_vectors)) {
        setVectors(data.current_vectors);
      }
      
      // Build chart data from forecast
      if (data.daily_forecast && Array.isArray(data.daily_forecast)) {
        const cd = data.daily_forecast?.map((d: any, idx: number) => ({
          day: d.date || `Day ${idx + 1}`,
          wave_height: typeof d.wave_height_ft === 'number' ? d.wave_height_ft : 0,
          wind_speed: typeof d.wind_speed_mph === 'number' ? d.wind_speed_mph : 0
        }));
        setChartData(cd);
      }
      
      if (!res.ok) {
        setError('Live marine data temporarily unavailable.');
      }
    } catch (e) {
      setError('Failed to fetch ocean data. Please retry.');
      setOceanData({});
    } finally {
      setLoading(false);
    }
  }, []);

  const generateAIAnalysis = async () => {
    setAiLoading(true);
    try {
        const res = await fetch('/api/ai/quick-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'ocean', data: oceanData })
      });
      if (res.ok) {
        const result = await res.json();
        setAiAnalysis(result.analysis || 'Analysis unavailable.');
      }
    } catch (e) {
      setAiAnalysis('AI analysis failed.');
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(false);
      setError('Marine telemetry timed out — retry or select another region.');
    }, 10000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!region) return;
    coordsRef.current = { lat: region.lat, lon: region.lon };
    fetchOceanData(region.lat, region.lon);
  }, [region, fetchOceanData]);

  useEffect(() => {
    if (mapRef.current && region) {
      mapRef.current.setView([region.lat, region.lon], 3);
      mapRef.current.invalidateSize();
    }
  }, [region]);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat, lon } = coordsRef.current;
    const m = L?.map(node, { minZoom: 2, maxZoom: 8, worldCopyJump: true }).setView([lat, lon], 3);
    m.setMaxBounds([[-85, -180], [85, 180]]);
    
    // Base layer
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      zIndex: 100,
      opacity: 1.0,
      attribution: '©CartoDB'
    }).addTo(m);
    
    markerLayerRef.current = L.layerGroup().addTo(m);
    vectorLayerRef.current = L.layerGroup().addTo(m);
    mapRef.current = m;
    setTimeout(() => m.invalidateSize(), 150);
  }, []);

  // Add SST layer when oceanData loads with API key
  useEffect(() => {
    if (!mapRef.current || !oceanData?.owm_api_key) return;
    const owmKey = oceanData.owm_api_key;
    sstLayerRef.current = L.tileLayer(
      'https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=' + owmKey,
      { opacity: 0.65, zIndex: 200 }
    );
    if (showSST) {
      sstLayerRef.current.addTo(mapRef.current);
    }
  }, [oceanData]);

  // Toggle SST visibility
  useEffect(() => {
    if (!mapRef.current || !sstLayerRef.current) return;
    if (showSST) {
      sstLayerRef.current.addTo(mapRef.current);
    } else {
      mapRef.current.removeLayer(sstLayerRef.current);
    }
  }, [showSST]);

  // Plot current vectors
  useEffect(() => {
    if (!mapRef.current || !vectorLayerRef.current) return;
    vectorLayerRef.current.clearLayers();
    
    const vecs = Array.isArray(oceanData?.current_vectors) ? oceanData.current_vectors : [];
    vecs?.forEach((v: any) => {
      if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
      const rad = ((v.direction_deg || 0) - 90) * Math.PI / 180;
      const len = 0.8 + (v.speed_kt || 0) * 1.2;
      const endLat = v.lat + Math.sin(-rad) * len * 0.6;
      const endLon = v.lon + Math.cos(rad) * len;
      
      const weight = Math.max(1, Math.min(4, (v.speed_kt || 1)));
      L.polyline([[v.lat, v.lon], [endLat, endLon]], {
        color: '#22d3ee',
        weight: weight,
        opacity: 0.8
      }).bindPopup(`${typeof v.speed_kt === 'number' ? v.speed_kt.toFixed(2) : '--'} kt @ ${Math.round(v.direction_deg || 0)}°`).addTo(vectorLayerRef.current);
    });
    
    if (!showCurrents) {
      mapRef.current.removeLayer(vectorLayerRef.current);
    } else {
      vectorLayerRef.current.addTo(mapRef.current);
    }
  }, [oceanData, showCurrents]);

  const handleRegionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = OCEAN_REGIONS?.find(r => r.name === e.target.value);
    if (selected) {
      coordsRef.current = { lat: selected.lat, lon: selected.lon };
      setRegion(selected);
    }
  };

  const statCards = [
    { label: 'Wave Height', value: typeof oceanData?.wave_height === 'number' ? `${oceanData.wave_height.toFixed(1)} m` : '--', icon: <Waves size={18} /> },
    { label: 'Wave Period', value: typeof oceanData?.wave_period === 'number' ? `${oceanData.wave_period.toFixed(1)} s` : '--', icon: <Activity size={18} /> },
    { label: 'Swell Height', value: typeof oceanData?.swell_height === 'number' ? `${oceanData.swell_height.toFixed(1)} m` : '--', icon: <Waves size={18} /> },
    { label: 'Swell Direction', value: oceanData?.swell_direction_label || '--', icon: <Compass size={18} /> },
    { label: 'Sea Surface Temp', value: typeof oceanData?.sea_surface_temp === 'number' ? `${oceanData.sea_surface_temp.toFixed(1)}°F` : '--', icon: <Thermometer size={18} /> },
    { label: 'Current Speed', value: typeof oceanData?.current_speed === 'number' ? `${oceanData.current_speed.toFixed(2)} kt` : '--', icon: <Wind size={18} /> },
    { label: 'Current Direction', value: typeof oceanData?.current_direction === 'number' ? `${Math.round(oceanData.current_direction)}°` : '--', icon: <Navigation2 size={18} /> }
  ];

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-slate-950 text-slate-100 p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-cyan-400">Oceanic Intelligence</h1>
          <p className="text-sm text-slate-400">Real-time marine conditions, currents, and forecasts</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={region.name}
            onChange={handleRegionChange}
            className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm"
          >
            {(Array.isArray(OCEAN_REGIONS) ? OCEAN_REGIONS : []).map(r => (
              <option key={r.name} value={r.name}>{r.name}</option>
            ))}
          </select>
          <button
            onClick={() => fetchOceanData(region.lat, region.lon)}
            className="bg-cyan-600 hover:bg-cyan-500 px-3 py-2 rounded text-sm flex items-center gap-1"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-red-900/30 border border-red-600 rounded p-3 mb-4 flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button
            onClick={() => fetchOceanData(region.lat, region.lon)}
            className="bg-red-600 hover:bg-red-500 px-3 py-1 rounded text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-8">
          <RefreshCw size={24} className="animate-spin text-cyan-400 mr-2" />
          <span className="text-slate-400">Loading Oceanic Intelligence...</span>
        </div>
      )}

      {/* Stat Cards */}
      {!loading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 mb-4">
          {(Array.isArray(statCards) ? statCards : []).map((card, idx) => (
            <div key={idx} className="bg-slate-800/60 border border-slate-700 rounded-lg p-3">
              <div className="flex items-center gap-2 text-cyan-400 mb-1">
                {card.icon}
                <span className="text-xs font-medium">{card.label}</span>
              </div>
              <div className="text-lg font-bold text-white">{card.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Map Controls */}
      <div className="flex flex-wrap gap-2 mb-3">
        <button
          onClick={() => setShowSST(p => !p)}
          className={`px-3 py-1.5 rounded text-xs font-medium ${showSST ? 'bg-orange-600 text-white' : 'bg-slate-700 text-slate-400'}`}
        >
          <Thermometer size={12} className="inline mr-1" />
          SST {showSST ? 'Active' : 'Off'}
        </button>
        <button
          onClick={() => setShowCurrents(p => !p)}
          className={`px-3 py-1.5 rounded text-xs font-medium ${showCurrents ? 'bg-cyan-600 text-white' : 'bg-slate-700 text-slate-400'}`}
        >
          <Waves size={12} className="inline mr-1" />
          Currents {showCurrents ? 'Active' : 'Off'}
        </button>
      </div>

      {/* Map Container */}
      <div className="relative rounded-lg overflow-hidden border border-slate-700 mb-4">
        <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
        
        {/* SST Legend */}
        {showSST && oceanData?.owm_api_key && (
          <div className="absolute bottom-4 right-4 bg-slate-900/90 rounded p-2 text-xs z-[1000]" style={{ pointerEvents: 'none' }}>
            <div className="text-slate-300 mb-1 font-medium">Sea Surface Temperature</div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-sm" style={{ background: '#3b82f6' }}></div>
              <span className="text-blue-300">32°F</span>
              <div className="w-16 h-2 rounded" style={{ background: 'linear-gradient(to right, #3b82f6, #22d3ee, #fbbf24, #ef4444)' }}></div>
              <div className="w-3 h-3 rounded-sm" style={{ background: '#ef4444' }}></div>
              <span className="text-red-300">86°F</span>
            </div>
          </div>
        )}
        
        {/* No Vectors Overlay */}
        {showCurrents && (!Array.isArray(oceanData?.current_vectors) || oceanData.current_vectors.length === 0) && (
          <div className="absolute top-4 left-4 bg-slate-900/80 rounded px-2 py-1 text-xs text-slate-400 z-[1000]">
            Current data unavailable
          </div>
        )}
      </div>

      {/* Labels overlay for map */}
      {mapRef.current && (
        <script dangerouslySetInnerHTML={{ __html: '' }} />
      )}

      {/* 7-Day Marine Forecast */}
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-cyan-400 mb-3">7-Day Marine Forecast</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {(Array.isArray(forecast) ? forecast : []).slice(0, 7).map((day: any, idx: number) => (
            <div key={idx} style={{ flex: '1 1 120px', minWidth: '120px' }} className="bg-slate-800/60 border border-slate-700 rounded-lg p-3">
              <div className="text-xs text-slate-400 mb-1">{day.date || `Day ${idx + 1}`}</div>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Wave:</span>
                  <span className="text-white">{typeof day.wave_height_ft === 'number' ? `${day.wave_height_ft.toFixed(1)} ft` : '--'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Period:</span>
                  <span className="text-white">{typeof day.wave_period_s === 'number' ? `${day.wave_period_s.toFixed(0)} s` : '--'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Wind:</span>
                  <span className="text-white">{typeof day.wind_speed_mph === 'number' ? `${day.wind_speed_mph.toFixed(0)} mph` : '--'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Vis:</span>
                  <span className="text-white">{typeof day.visibility_mi === 'number' ? `${day.visibility_mi.toFixed(1)} mi` : '--'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Temp:</span>
                  <span className="text-white">{typeof day.temp_f === 'number' ? `${day.temp_f.toFixed(0)}°F` : '--'}</span>
                </div>
              </div>
            </div>
          ))}
          {(!Array.isArray(forecast) || forecast.length === 0) && !loading && (
            <div className="text-slate-500 text-sm py-4">No forecast data available</div>
          )}
        </div>
      </div>

      {/* Wave/Wind Chart */}
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-cyan-400 mb-3">Wave Height & Wind Trend</h2>
        {chartData.length > 0 ? (
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis yAxisId="left" stroke="#22d3ee" fontSize={12} label={{ value: 'Wave (ft)', angle: -90, position: 'insideLeft', fill: '#22d3ee' }} />
                <YAxis yAxisId="right" orientation="right" stroke="#fbbf24" fontSize={12} label={{ value: 'Wind (mph)', angle: 90, position: 'insideRight', fill: '#fbbf24' }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #475569', borderRadius: 8 }} />
                <Legend />
                <Line yAxisId="left" type="monotone" dataKey="wave_height" stroke="#22d3ee" strokeWidth={2} dot={{ r: 4 }} name="Wave Height (ft)" />
                <Line yAxisId="right" type="monotone" dataKey="wind_speed" stroke="#fbbf24" strokeWidth={2} dot={{ r: 4 }} name="Wind Speed (mph)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div style={{ width: '100%', height: 320 }} className="bg-slate-800/40 rounded-lg flex items-center justify-center">
            <span className="text-slate-500">Chart data loading...</span>
          </div>
        )}
      </div>

      {/* AI Analysis Panel */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-cyan-400">Mariner Kai Briefing</h2>
          <button
            onClick={generateAIAnalysis}
            disabled={aiLoading || loading}
            className="bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 px-3 py-1.5 rounded text-xs flex items-center gap-1"
          >
            {aiLoading ? <RefreshCw size={12} className="animate-spin" /> : <Activity size={12} />}
            {aiLoading ? 'Analyzing...' : 'Generate Briefing'}
          </button>
        </div>
        <div className="bg-slate-800/40 border border-slate-700 rounded-lg p-4 min-h-[80px]">
          {aiAnalysis ? (
            <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{aiAnalysis}</p>
          ) : (
            <p className="text-sm text-slate-500">Click "Generate Briefing" for AI-powered marine analysis powered by Qwen 14B multi-source synthesis.</p>
          )}
        </div>
      </div>

      {/* Persona Analysis from Backend */}
      {oceanData?.persona_analysis && (
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-cyan-400 mb-2">Marin Kai Domain Report</h2>
          <div className="bg-slate-800/40 border border-slate-700 rounded-lg p-4">
            <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{oceanData.persona_analysis}</p>
          </div>
        </div>
      )}

      {/* Region Info Footer */}
      <div className="text-xs text-slate-500 border-t border-slate-800 pt-3 mt-4">
        <span>Region: {region.name} ({region.lat.toFixed(1)}°, {region.lon.toFixed(1)}°)</span>
        {oceanData?.briefing && <span className="ml-4 text-slate-400">| {oceanData.briefing}</span>}
      </div>
    </div>
  );
};
export default OceanicintelligenceQwenBUsedForQ_07;