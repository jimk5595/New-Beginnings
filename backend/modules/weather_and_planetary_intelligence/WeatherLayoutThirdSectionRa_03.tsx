import React, { useCallback, useEffect, useRef, useState } from 'react';
const WeatherLayoutThirdSectionRa_03:  React.FC = () => {
  const mapRef = React.useRef<any>(null);
  const radarLayerRef = React.useRef<any>(null);
  const overlayLayerRef = React.useRef<any>(null);
  const markerLayerRef = React.useRef<any>(null);
  const intervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const [radarFrames, setRadarFrames] = React.useState<any[]>([]);
  const [currentFrameIdx, setCurrentFrameIdx] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [activeLayer, setActiveLayer] = React.useState('radar');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [frameTimestamp, setFrameTimestamp] = React.useState('');
  const [pastCount, setPastCount] = React.useState(0);
  const [nowcastCount, setNowcastCount] = React.useState(0);
  const [mapReady, setMapReady] = React.useState(false);
  const [coords, setCoords] = React.useState<{ lat: number; lon: number } | null>(null);
  const coordsRef = React.useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.006 });

  const initMap = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const c = coordsRef.current;
    const map = (window as any).L.map(node, {
      zoomControl: true,
      scrollWheelZoom: true,
      minZoom: 2,
      maxZoom: 12
    }).setView([c.lat, c.lon], 6);
    (window as any).L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(map);
    markerLayerRef.current = (window as any).L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
    setMapReady(true);
  }, []);

  const fetchRadarData = React.useCallback(async (lat: number, lon: number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/radar?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const past = Array.isArray(data.past_frames) ? data.past_frames : [];
      const nowcast = Array.isArray(data.nowcast_frames) ? data.nowcast_frames : [];
      const allFrames = [...past, ...nowcast];
      setPastCount(past.length);
      setNowcastCount(nowcast.length);
      setRadarFrames(allFrames);
      if (allFrames.length > 0) {
        setCurrentFrameIdx(past.length > 0 ? past.length - 1 : 0);
      }
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Radar data unavailable');
      setRadarFrames([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      coordsRef.current = { lat: 40.7128, lon: -74.006 };
      setCoords(coordsRef.current);
      fetchRadarData(coordsRef.current.lat, coordsRef.current.lon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        coordsRef.current = c;
        setCoords(c);
        fetchRadarData(c.lat, c.lon);
      },
      () => {
        coordsRef.current = { lat: 40.7128, lon: -74.006 };
        setCoords(coordsRef.current);
        fetchRadarData(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchRadarData]);

  React.useEffect(() => {
    if (!mapReady || radarFrames.length === 0 || !mapRef.current) return;
    if (radarLayerRef.current) {
      mapRef.current.removeLayer(radarLayerRef.current);
      radarLayerRef.current = null;
    }
    const frame = radarFrames[currentFrameIdx];
    if (!frame || !frame.path) return;
    const tileUrl = frame.path.replace('/{z}/{x}/{y}/', '/{z}/{x}/{y}/') + '/{z}/{x}/{y}/6.png';
    radarLayerRef.current = (window as any).L.tileLayer(tileUrl, {
      opacity: activeLayer === 'radar' ? 0.7 : 0,
      zIndex: 300
    }).addTo(mapRef.current);
    if (frame.time) {
      const d = new Date(frame.time * 1000);
      setFrameTimestamp(d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    }
  }, [mapReady, currentFrameIdx, radarFrames, activeLayer]);

  React.useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    if (overlayLayerRef.current) {
      mapRef.current.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }
    const owmKey = typeof process !== 'undefined' ? '' : '';
    const layerMap: Record<string, string> = {
      clouds: 'clouds_new',
      temperature: 'temp_new',
      wind: 'wind_new',
      precipitation: 'precipitation_new'
    };
    const layerName = layerMap[activeLayer];
    if (layerName && owmKey) {
      overlayLayerRef.current = (window as any).L.tileLayer(
        `https://tile.openweathermap.org/map/${layerName}/{z}/{x}/{y}.png?appid=${owmKey}`,
        { opacity: 0.6, zIndex: 200 }
      ).addTo(mapRef.current);
    }
    return () => {
      if (overlayLayerRef.current && mapRef.current) {
        mapRef.current.removeLayer(overlayLayerRef.current);
        overlayLayerRef.current = null;
      }
    };
  }, [activeLayer, mapReady]);

  React.useEffect(() => {
    if (isPlaying && radarFrames.length > 1) {
      intervalRef.current = setInterval(() => {
        setCurrentFrameIdx(prev => (prev + 1) % radarFrames.length);
      }, 400);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, radarFrames.length]);

  React.useEffect(() => {
    if (coords && mapRef.current) {
      mapRef.current.setView([coords.lat, coords.lon], 6);
    }
  }, [coords]);

  const handleLayerToggle = (layer: string) => {
    setActiveLayer(layer);
    if (radarLayerRef.current && mapRef.current) {
      radarLayerRef.current.setOpacity(layer === 'radar' ? 0.7 : 0);
    }
  };

  const layers = [
    { id: 'radar', label: 'Radar', icon: '🌧️' },
    { id: 'clouds', label: 'Clouds', icon: '☁️' },
    { id: 'temperature', label: 'Temp', icon: '🌡️' },
    { id: 'wind', label: 'Wind', icon: '💨' },
    { id: 'precipitation', label: 'Precip', icon: '🌱' }
  ];

  return (
    <div className="w-full" style={{ minHeight: '520px' }}>
      <div className="flex items-center justify-between mb-3 px-1">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <span>🛰️</span> Live Atmospheric Radar
        </h3>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Past: {pastCount} frames</span>
          <span>|</span>
          <span>{nowcastCount > 0 ? `Forecast: ${nowcastCount} frames` : 'No forecast data'}</span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-slate-700" style={{ height: '480px', width: '100%', maxHeight: '70vh' }}>
        {loading && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/80">
            <div className="text-slate-300 text-sm flex items-center gap-2">
              <span className="animate-spin">⏳</span> Loading radar data...
            </div>
          </div>
        )}
        {error && !loading && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 bg-red-900/80 text-red-200 text-xs px-3 py-1.5 rounded-lg">
            {error} — retrying with fallback
          </div>
        )}
        <div ref={initMap} style={{ height: '100%', width: '100%' }} />

        {/* Layer Toggle Buttons */}
        <div className="absolute top-3 right-3 z-[1000] flex flex-col gap-1.5">
          {layers.map(l => (
            <button
              key={l.id}
              onClick={() => handleLayerToggle(l.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeLayer === l.id
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {l.icon} {l.label}
            </button>
          ))}
        </div>

        {/* Map Legend */}
        <div className="absolute bottom-20 left-3 z-[1000] bg-slate-900/85 rounded-lg px-3 py-2 text-xs text-slate-300 pointer-events-none">
          <div className="font-semibold mb-1 text-slate-200">Active Layer</div>
          <div className="capitalize">{activeLayer}</div>
        </div>
      </div>

      {/* Playback Controls */}
      <div className="mt-3 flex items-center gap-3 px-1">
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-600 hover:bg-blue-500 text-white transition-colors"
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button
          onClick={() => { setCurrentFrameIdx(0); setIsPlaying(false); }}
          className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-xs transition-colors"
        >
          ⏮
        </button>
        <button
          onClick={() => {
            setCurrentFrameIdx(prev => Math.max(0, prev - 1));
            setIsPlaying(false);
          }}
          className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-xs transition-colors"
        >
          ◀
        </button>
        <div className="flex-1 relative">
          <input
            type="range"
            min={0}
            max={Math.max(0, radarFrames.length - 1)}
            value={currentFrameIdx}
            onChange={(e) => {
              setCurrentFrameIdx(parseInt(e.target.value, 10));
              setIsPlaying(false);
            }}
            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex justify-between mt-1 text-xs text-slate-500">
            <span>PAST</span>
            <span className="text-blue-400 font-mono">{frameTimestamp || '--:--'}</span>
            <span>{nowcastCount > 0 ? 'FORECAST' : 'NO FORECAST DATA'}</span>
          </div>
        </div>
        <button
          onClick={() => {
            if (radarFrames.length > 0) setCurrentFrameIdx(radarFrames.length - 1);
            setIsPlaying(false);
          }}
          className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-xs transition-colors"
        >
          ⏭
        </button>
        <button
          onClick={() => {
            if (coords) fetchRadarData(coords.lat, coords.lon);
          }}
          className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white text-xs transition-colors"
        >
          🔄
        </button>
      </div>

      {/* Frame info bar */}
      <div className="mt-2 flex items-center justify-between px-1 text-xs text-slate-500">
        <span>
          Frame {radarFrames.length > 0 ? currentFrameIdx + 1 : 0} of {radarFrames.length}
          {currentFrameIdx >= pastCount && pastCount > 0 && (
            <span className="ml-2 text-cyan-400">(Forecast)</span>
          )}
        </span>
        <span>
          {coords ? `${coords.lat.toFixed(2)}°N, ${Math.abs(coords.lon).toFixed(2)}°${coords.lon >= 0 ? 'E' : 'W'}` : 'Locating...'}
        </span>
      </div>
    </div>
  );
};
export default WeatherLayoutThirdSectionRa_03;