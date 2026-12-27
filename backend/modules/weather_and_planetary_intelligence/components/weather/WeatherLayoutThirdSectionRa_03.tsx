import React, { useCallback, useEffect, useRef, useState } from 'react';



const WeatherLayoutThirdSectionRa_03:  React.FC = () => {
  const [radarData, setRadarData] = React.useState<any>(null);
  const [currentFrameIdx, setCurrentFrameIdx] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [activeLayer, setActiveLayer] = React.useState<string>('radar');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const allFramesRef = React.useRef<any[]>([]);
  const radarLayerRef = React.useRef<L.TileLayer | null>(null);
  const overlayLayerRef = React.useRef<L.TileLayer | null>(null);
  const playIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const coordsRef = React.useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.006 });

  const fetchRadar = React.useCallback(async (lat: number, lon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/radar?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('Radar fetch failed');
      const data = await res.json();
      setRadarData(data);
      const past = Array.isArray(data.past_frames) ? data.past_frames : [];
      const nowcast = Array.isArray(data.nowcast_frames) ? data.nowcast_frames : [];
      allFramesRef.current = [...past, ...nowcast];
      setCurrentFrameIdx(past.length > 0 ? past.length - 1 : 0);
      setLoading(false);
    } catch (e: any) {
      setError(e.message || 'Radar unavailable');
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        fetchRadar(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        coordsRef.current = { lat: 40.7128, lon: -74.006 };
        fetchRadar(40.7128, -74.006);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    const timeoutId = setTimeout(() => {
      if (loading) { setError('Radar data timed out'); setLoading(false); }
    }, 10000);
    return () => clearTimeout(timeoutId);
  }, [fetchRadar]);

  React.useEffect(() => {
    const poll = setInterval(() => {
      fetchRadar(coordsRef.current.lat, coordsRef.current.lon);
    }, 60000);
    return () => clearInterval(poll);
  }, [fetchRadar]);

  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const { lat, lon } = coordsRef.current;
    const map = L?.map(containerRef.current, { zoomControl: true }).setView([lat, lon], 6);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©CARTO', maxZoom: 18
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  React.useEffect(() => {
    if (!mapRef.current || !radarData) return;
    const frames = allFramesRef.current;
    if (frames.length === 0) return;
    const frame = frames[currentFrameIdx];
    if (!frame) return;
    if (radarLayerRef.current) { mapRef.current.removeLayer(radarLayerRef.current); }
    const layer = L.tileLayer(`https://rainviewer.com${frame.path}/512/{z}/{x}/{y}.png`, {
      opacity: 0.75, tileSize: 512, zIndex: 300
    });
    layer.addTo(mapRef.current);
    radarLayerRef.current = layer;
  }, [currentFrameIdx, radarData]);

  React.useEffect(() => {
    if (!mapRef.current || !radarData) return;
    if (overlayLayerRef.current) { mapRef.current.removeLayer(overlayLayerRef.current); overlayLayerRef.current = null; }
    const owmKey = radarData.owm_api_key || '';
    let url = '';
    switch (activeLayer) {
      case 'clouds': url = `https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${owmKey}`; break;
      case 'temperature': url = `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${owmKey}`; break;
      case 'wind': url = `https://tile.openweathermap.org/map/wind_new/{z}/{x}/{y}.png?appid=${owmKey}`; break;
      case 'precipitation': url = `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${owmKey}`; break;
      default: return;
    }
    if (owmKey) {
      const ol = L.tileLayer(url, { opacity: 0.6, zIndex: 200 });
      ol.addTo(mapRef.current);
      overlayLayerRef.current = ol;
    }
  }, [activeLayer, radarData]);

  React.useEffect(() => {
    if (isPlaying && allFramesRef.current.length > 0) {
      playIntervalRef.current = setInterval(() => {
        setCurrentFrameIdx(prev => (prev + 1) % allFramesRef.current.length);
      }, 400);
    } else if (playIntervalRef.current) {
      clearInterval(playIntervalRef.current);
      playIntervalRef.current = null;
    }
    return () => { if (playIntervalRef.current) clearInterval(playIntervalRef.current); };
  }, [isPlaying]);

  const layers = ['radar', 'clouds', 'temperature', 'wind', 'precipitation'];
  const pastCount = Array.isArray(radarData?.past_frames) ? radarData.past_frames.length : 0;
  const nowcastCount = Array.isArray(radarData?.nowcast_frames) ? radarData.nowcast_frames.length : 0;
  const currentFrame = frames[currentFrameIdx];
  const timestampStr = currentFrame?.time
    ? new Date(currentFrame.time * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    : '--:--';

  if (loading) {
    return (
      <div className="w-full bg-gray-900 rounded-xl p-6" style={{ minHeight: '520px' }}>
        <div className="flex items-center justify-center h-[480px]">
          <div className="text-gray-400 text-lg animate-pulse">Loading radar data...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full bg-gray-900 rounded-xl p-6" style={{ minHeight: '520px' }}>
        <div className="flex flex-col items-center justify-center h-[480px] gap-4">
          <div className="text-red-400 text-lg">{error}</div>
          <button
            onClick={() => { setError(null); setLoading(true); fetchRadar(coordsRef.current.lat, coordsRef.current.lon); }}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-gray-900 rounded-xl overflow-hidden" style={{ minHeight: '560px' }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
        <h3 className="text-white text-lg font-semibold flex items-center gap-2">
          <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          Live Atmospheric Radar
        </h3>
        <div className="flex gap-2 flex-wrap">
          {layers?.map(layer => (
            <button
              key={layer}
              onClick={() => setActiveLayer(layer)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeLayer === layer
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {layer.charAt(0).toUpperCase() + layer.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div ref={containerRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />

      <div className="px-4 py-3 border-t border-gray-700 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-gray-400 text-xs">PAST</span>
          <span className="text-white text-sm font-mono">{timestampStr}</span>
          <span className="text-gray-400 text-xs">
            {nowcastCount > 0 ? 'FORECAST' : 'No forecast data'}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(frames.length - 1, 0)}
          value={currentFrameIdx}
          onChange={(e) => { setCurrentFrameIdx(Number(e.target.value)); setIsPlaying(false); }}
          className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
        />
        <div className="flex items-center justify-between">
          <button
            onClick={() => setIsPlaying(p => !p)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
          >
            {isPlaying ? (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z"/></svg>
            ) : (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7L8 5z"/></svg>
            )}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <span className="text-gray-500 text-xs">
            Past: {pastCount} frames | Forecast: {nowcastCount} frames
          </span>
          <button
            onClick={() => { setCurrentFrameIdx(0); setIsPlaying(false); }}
            className="px-3 py-1.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-xs"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};
export default WeatherLayoutThirdSectionRa_03;