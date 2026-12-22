import React, { useCallback, useEffect, useRef, useState } from 'react';
const OceanicPremiumDarkThemeDefa_08:  React.FC = () => {
  const [oceanData, setOceanData] = useState<any>(null);
  const [forecast, setForecast] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [region, setRegion] = useState('North Atlantic');
  const [mapRef, setMapRef] = useState<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const regions: Record<string, { lat: number; lon: number }> = {
    'North Atlantic': { lat: 40.0, lon: -40.0 },
    'Gulf Stream': { lat: 35.0, lon: -65.0 },
    'Equatorial Pacific': { lat: 0.0, lon: -150.0 },
    'South Atlantic': { lat: -30.0, lon: -20.0 },
    'Indian Ocean': { lat: -20.0, lon: 75.0 },
    'North Pacific': { lat: 40.0, lon: 160.0 }
  };

  const fetchData = React.useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('API request failed');
      const data = await res.json();
      setOceanData(data);
      setForecast(Array.isArray(data?.daily_forecast) ? data.daily_forecast : []);
    } catch (e: any) {
      setError(e.message || 'Failed to load ocean data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const coords = regions[region];
    if (coords) fetchData(coords.lat, coords.lon);
  }, [region, fetchData]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef) return;
    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true
    }).setView([40.0, -40.0], 3);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; CartoDB',
      zIndex: 100
    }).addTo(map);

    setTimeout(() => map.invalidateSize(), 150);
    markerLayerRef.current = L.layerGroup().addTo(map);
    setMapRef(map);

    return () => {
      map.remove();
      setMapRef(null);
    };
  }, []);

  useEffect(() => {
    if (!mapRef || !oceanData?.owm_api_key) return;
    markerLayerRef.current?.clearLayers();

    const sstLayer = L.tileLayer(
      `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${oceanData.owm_api_key}`,
      { opacity: 0.65, zIndex: 200, attribution: '&copy; OpenWeatherMap' }
    ).addTo(mapRef);

    if (Array.isArray(oceanData?.current_vectors)) {
      oceanData.current_vectors.forEach((v: any) => {
        const angle = v.direction_deg || 0;
        const speed = v.speed_kt || 0;
        const arrowLen = Math.max(0.5, Math.min(3, speed * 0.3));
        const endLat = v.lat + arrowLen * Math.cos((angle * Math.PI) / 180);
        const endLon = v.lon + arrowLen * Math.sin((angle * Math.PI) / 180);

        L.polyline([[v.lat, v.lon], [endLat, endLon]], {
          color: '#3b82f6',
          weight: 2,
          opacity: 0.8
        }).addTo(markerLayerRef.current!);

        L.circleMarker([v.lat, v.lon], {
          radius: 4,
          fillColor: '#60a5fa',
          fillOpacity: 0.9,
          color: '#fff',
          weight: 1
        })
          .bindPopup(`Current: ${speed.toFixed(1)} kt @ ${Math.round(angle)}°`)
          .addTo(markerLayerRef.current!);
      });
    }

    return () => {
      mapRef?.removeLayer(sstLayer);
    };
  }, [mapRef, oceanData]);

  const getWaveDescription = (height: number): string => {
    if (height < 0.5) return 'Calm seas — minimal wave activity';
    if (height < 1.5) return 'Light swells — smooth boating conditions';
    if (height < 2.5) return 'Moderate seas — noticeable wave action';
    if (height < 4) return 'Rough seas — challenging navigation';
    return 'Very rough — hazardous marine conditions';
  };

  const getSSTDescription = (temp: number): string => {
    if (temp < 5) return 'Sub-freezing — polar waters, extreme cold';
    if (temp < 15) return 'Cold waters — typical of high latitudes';
    if (temp < 22) return 'Temperate waters — moderate thermal range';
    if (temp < 28) return 'Warm tropical waters — coral reef zones';
    return 'Very warm — equatorial heat content';
  };

  if (loading && !oceanData) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-slate-950">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400 text-lg">Loading ocean intelligence...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-slate-950 text-white overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
            Oceanic Intelligence Dashboard
          </h1>
          <p className="text-slate-400 text-lg">Real-time marine monitoring with multi-source data fusion</p>
        </div>

        {/* Region Selector */}
        <div className="mb-6 flex flex-wrap gap-2">
          {Object.keys(regions).map((r) => (
            <button
              key={r}
              onClick={() => setRegion(r)}
              className={`px-4 py-2 rounded-lg font-medium transition-all ${
                region === r
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900/30 border border-red-500 rounded-lg">
            <p className="text-red-300">⚠️ {error}</p>
          </div>
        )}

        {/* Current Conditions Grid */}
        {oceanData && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">🌊</span>
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Wave Height</h3>
              </div>
              <p className="text-3xl font-bold text-blue-400 mb-2">
                {typeof oceanData.wave_height === 'number' ? oceanData.wave_height.toFixed(1) : '--'} m
              </p>
              <p className="text-xs text-slate-500">{getWaveDescription(oceanData.wave_height || 0)}</p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">🧭</span>
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Swell Direction</h3>
              </div>
              <p className="text-3xl font-bold text-cyan-400 mb-2">
                {oceanData.swell_direction_label || '--'}
              </p>
              <p className="text-xs text-slate-500">
                {typeof oceanData.swell_height === 'number' ? `${oceanData.swell_height.toFixed(1)} m swell height` : 'No swell data'}
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">🌡️</span>
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Sea Surface Temp</h3>
              </div>
              <p className="text-3xl font-bold text-orange-400 mb-2">
                {typeof oceanData.sea_surface_temp === 'number' ? oceanData.sea_surface_temp.toFixed(1) : '--'}°F
              </p>
              <p className="text-xs text-slate-500">{getSSTDescription(oceanData.sea_surface_temp || 0)}</p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">💨</span>
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Current Speed</h3>
              </div>
              <p className="text-3xl font-bold text-purple-400 mb-2">
                {typeof oceanData.current_speed === 'number' ? oceanData.current_speed.toFixed(1) : '--'} kt
              </p>
              <p className="text-xs text-slate-500">
                Direction: {typeof oceanData.current_direction === 'number' ? `${Math.round(oceanData.current_direction)}°` : '--'}
              </p>
            </div>
          </div>
        )}

        {/* Map */}
        <div className="mb-8 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800">
            <h2 className="text-xl font-bold">Ocean Current & Temperature Map</h2>
            <p className="text-sm text-slate-400 mt-1">SST overlay with real-time current vectors</p>
          </div>
          <div ref={mapContainerRef} style={{ height: '480px', width: '100%' }}></div>
        </div>

        {/* 7-Day Forecast */}
        {forecast.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h2 className="text-xl font-bold mb-4">7-Day Marine Forecast</h2>
            <div className="flex flex-wrap gap-3">
              {forecast.map((day: any, idx: number) => (
                <div key={idx} className="flex-1 min-w-[120px] bg-slate-800 rounded-lg p-4">
                  <p className="text-sm font-semibold text-blue-400 mb-2">
                    {day.date || `Day ${idx + 1}`}
                  </p>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="text-slate-500">Waves:</span>{' '}
                      <span className="text-white font-medium">
                        {typeof day.wave_height_ft === 'number' ? day.wave_height_ft.toFixed(1) : '--'} ft
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Period:</span>{' '}
                      <span className="text-white font-medium">
                        {typeof day.wave_period_s === 'number' ? day.wave_period_s.toFixed(0) : '--'}s
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Wind:</span>{' '}
                      <span className="text-white font-medium">
                        {typeof day.wind_speed_mph === 'number' ? day.wind_speed_mph.toFixed(0) : '--'} mph
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Visibility:</span>{' '}
                      <span className="text-white font-medium">
                        {typeof day.visibility_mi === 'number' ? day.visibility_mi.toFixed(1) : '--'} mi
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
export default OceanicPremiumDarkThemeDefa_08;