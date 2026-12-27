import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GlobalRealTimeMap, MapIcon, OpenWeatherMap } from 'lucide-react';



const GlobalrealtimemapLayerTogglesWea_02:  React.FC = () => {
  const mapRef = useRef<any>(null);
  const coordsRef = useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.0060 });
  const markerLayersRef = useRef<Record<string, any>>({});
  const overlayLayersRef = useRef<Record<string, any>>({});

  const [lat, setLat] = useState<number>(0);
  const [lon, setLon] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const [showRadar, setShowRadar] = useState<boolean>(false);
  const [showCloudCover, setShowCloudCover] = useState<boolean>(false);
  const [showTempGradient, setShowTempGradient] = useState<boolean>(false);
  const [showWindArrows, setShowWindArrows] = useState<boolean>(false);
  const [showPrecipitation, setShowPrecipitation] = useState<boolean>(false);
  const [showStormTracks, setShowStormTracks] = useState<boolean>(false);

  const [windData, setWindData] = useState<any[]>([]);
  const [stormTrackData, setStormTrackData] = useState<any[]>([]);
  const [owmApiKey, setOwmApiKey] = useState<string>('');
  const [selectedRegion, setSelectedRegion] = useState<string>('North Atlantic');

  const regions: Record<string, { lat: number; lon: number }> = {
    'North Atlantic': { lat: 40.0, lon: -40.0 },
    'South Pacific': { lat: -20.0, lon: -150.0 },
    'Indian Ocean': { lat: -20.0, lon: 75.0 },
    'North Pacific': { lat: 35.0, lon: 170.0 },
    'Mediterranean': { lat: 35.0, lon: 18.0 },
    'Gulf of Mexico': { lat: 25.0, lon: -90.0 },
  };

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat: initLat, lon: initLon } = coordsRef.current;
    const map = L?.map(node, {
      zoomControl: true,
      scrollWheelZoom: false,
      minZoom: 2,
      maxZoom: 10,
    }).setView([initLat, initLon], 3);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB',
      zIndex: 100,
    }).addTo(map);
    markerLayersRef.current = {
      wind: L.layerGroup().addTo(map),
      storms: L.layerGroup(),
    };
    overlayLayersRef.current = {};
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
  }, []);

  const fetchWeatherLayers = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    try {
      const timeoutId = setTimeout(() => {
        setLoading(false);
        setError('Data acquisition timed out — tap Retry.');
      }, 10000);

      const [windRes, stormRes] = await Promise.all([
        fetch(`/api/weather_and_planetary_intelligence/weather/wind?lat=${targetLat}&lon=${targetLon}`),
        fetch(`/api/weather_and_planetary_intelligence/hazards/summary?lat=${targetLat}&lon=${targetLon}`),
      ]);

      clearTimeout(timeoutId);

      if (windRes.ok) {
        const wd = await windRes.json();
        setWindData(Array.isArray(wd?.wind_points) ? wd.wind_points : []);
        if (wd?.owm_api_key) setOwmApiKey(wd.owm_api_key);
      } else {
        setError('Wind data temporarily unavailable');
      }

      if (stormRes.ok) {
        const sd = await stormRes.json();
        const storms = Array.isArray(sd?.storms) ? sd.storms : [];
        setStormTrackData(storms);
      }

      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e) {
      setError('Network error — retry available');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported — using default region.');
      fetchWeatherLayers(coordsRef.current.lat, coordsRef.current.lon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        fetchWeatherLayers(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocationError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
        fetchWeatherLayers(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    const id = setInterval(() => fetchWeatherLayers(coordsRef.current.lat, coordsRef.current.lon), 300000);
    return () => clearInterval(id);
  }, [fetchWeatherLayers]);

  useEffect(() => {
    if (mapRef.current && lat !== 0 && lon !== 0) {
      mapRef.current.setView([lat, lon], mapRef.current.getZoom());
    }
  }, [lat, lon]);

  // Wind arrows layer
  useEffect(() => {
    const layer = markerLayersRef.current.wind;
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showWindArrows) return;
    const items = Array.isArray(windData) ? windData : [];
    items?.forEach((pt: any) => {
      if (typeof pt.lat !== 'number' || typeof pt.lon !== 'number') return;
      const dir = typeof pt.direction_deg === 'number' ? pt.direction_deg : 0;
      const speed = typeof pt.speed_mph === 'number' ? pt.speed_mph : 0;
      const arrowIcon = L.divIcon({
        className: '',
        html: `<div style="transform:rotate(${dir}deg);font-size:${Math.max(14, Math.min(28, 14 + speed * 0.3))}px;color:#60a5fa;text-shadow:0 0 4px rgba(96,165,250,0.6)">➤</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([pt.lat, pt.lon], { icon: arrowIcon, interactive: false })
        .bindPopup(`Wind: ${typeof pt.speed_mph === 'number' ? pt.speed_mph.toFixed(1) : 'N/A'} mph<br/>Direction: ${typeof pt.direction_label === 'string' ? pt.direction_label : dir + '°'}`)
        .addTo(layer);
    });
    console.log('[GlobalRealTimeMap] wind arrows plotted:', items.length);
  }, [windData, showWindArrows]);

  // Storm tracks layer
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showStormTracks) return;
    items?.forEach((storm: any) => {
      if (typeof storm.lat !== 'number' || typeof storm.lon !== 'number') return;
      L.circleMarker([storm.lat, storm.lon], {
        radius: 10,
        color: '#06b6d4',
        fillColor: '#06b6d4',
        fillOpacity: 0.6,
        weight: 2,
      })
        .bindPopup(`<b>${storm.name || 'Unnamed Storm'}</b><br/>Category: ${storm.category || 'N/A'}<br/>Wind: ${typeof storm.wind_mph === 'number' ? storm.wind_mph + ' mph' : 'N/A'}`)
        .addTo(layer);
      if (Array.isArray(storm.track) && storm.track.length > 1) {
        const trackCoords = storm.track?.map((p: any) => [p.lat, p.lon]);
        L.polyline(trackCoords, { color: '#06b6d4', weight: 2, dashArray: '6 4', opacity: 0.7 }).addTo(layer);
      }
    });
    console.log('[GlobalRealTimeMap] storm tracks plotted:', items.length);
  }, [stormTrackData, showStormTracks]);

  // OWM tile overlays
  useEffect(() => {
    if (!map || !owmApiKey) return;
    const layers = overlayLayersRef.current;

    if (showRadar && !layers.radar) {
      layers.radar = L.tileLayer(
        `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${owmApiKey}`,
        { opacity: 0.6, zIndex: 200, attribution: '©OpenWeatherMap' }
      ).addTo(map);
    } else if (!showRadar && layers.radar) {
      map.removeLayer(layers.radar);
      delete layers.radar;
    }

    if (showCloudCover && !layers.clouds) {
      layers.clouds = L.tileLayer(
        `https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${owmApiKey}`,
        { opacity: 0.5, zIndex: 210, attribution: '©OpenWeatherMap' }
      ).addTo(map);
    } else if (!showCloudCover && layers.clouds) {
      map.removeLayer(layers.clouds);
      delete layers.clouds;
    }

    if (showTempGradient && !layers.temp) {
      layers.temp = L.tileLayer(
        `https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${owmApiKey}`,
        { opacity: 0.55, zIndex: 220, attribution: '©OpenWeatherMap' }
      ).addTo(map);
    } else if (!showTempGradient && layers.temp) {
      map.removeLayer(layers.temp);
      delete layers.temp;
    }

    if (showPrecipitation && !layers.precip) {
      layers.precip = L.tileLayer(
        `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${owmApiKey}`,
        { opacity: 0.65, zIndex: 230, attribution: '©OpenWeatherMap' }
      ).addTo(map);
    } else if (!showPrecipitation && layers.precip) {
      map.removeLayer(layers.precip);
      delete layers.precip;
    }
  }, [showRadar, showCloudCover, showTempGradient, showPrecipitation, owmApiKey]);

  const toggleLayer = (key: string, setter: React.Dispatch<React.SetStateAction<boolean>>, layerName?: string) => {
    setter((prev) => {
      const next = !prev;
      if (layerName && mapRef.current) {
        const l = markerLayersRef.current[layerName];
        if (l) {
          next ? mapRef.current.addLayer(l) : mapRef.current.removeLayer(l);
        }
      }
      return next;
    });
  };

  const handleRegionChange = (region: string) => {
    setSelectedRegion(region);
    const r = regions[region];
    if (r) {
      coordsRef.current = { lat: r.lat, lon: r.lon };
      setLat(r.lat);
      setLon(r.lon);
      fetchWeatherLayers(r.lat, r.lon);
    }
  };

  const legendItems = [
    { color: '#60a5fa', label: 'Wind Arrows' },
    { color: '#06b6d4', label: 'Storm Tracks' },
    { color: '#f97316', label: 'Temperature High' },
    { color: '#3b82f6', label: 'Temperature Low' },
  ];

  return (
    <div className="min-h-screen w-full bg-gray-950 text-white" style={{ overflowY: 'auto' }}>
      {/* Header */}
      <div className="sticky top-0 z-50 bg-gray-900/95 backdrop-blur border-b border-gray-800 px-4 py-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <Globe2 size={22} className="text-blue-400" />
            <h2 className="text-lg font-bold tracking-tight">Global Real-Time Weather Map</h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-400">
            {lastUpdated && <span>Updated: {lastUpdated}</span>}
            <button
              onClick={() => fetchWeatherLayers(coordsRef.current.lat, coordsRef.current.lon)}
              className="p-1.5 rounded hover:bg-gray-800 transition"
              title="Refresh"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        {locationError && (
          <div className="mt-2 text-xs text-yellow-400 bg-yellow-900/30 px-3 py-1.5 rounded">{locationError}</div>
        )}
        {error && (
          <div className="mt-2 flex items-center justify-between text-xs text-red-400 bg-red-900/30 px-3 py-1.5 rounded">
            <span>{error}</span>
            <button
              onClick={() => fetchWeatherLayers(coordsRef.current.lat, coordsRef.current.lon)}
              className="ml-2 px-2 py-0.5 bg-red-800/50 rounded hover:bg-red-700/50"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Layer Toggle Controls */}
      <div className="px-4 py-3 bg-gray-900/60 border-b border-gray-800">
        <div className="flex items-center gap-2 mb-2">
          <Layers size={16} className="text-gray-400" />
          <span className="text-sm font-semibold text-gray-300">Map Layers</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => toggleLayer('radar', setShowRadar)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
              showRadar
                ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-500/20'
                : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Activity size={12} />
              Live Radar
            </span>
          </button>
          <button
            onClick={() => toggleLayer('clouds', setShowCloudCover)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
              showCloudCover
                ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-500/20'
                : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Cloud size={12} />
              Cloud Cover
            </span>
          </button>
          <button
            onClick={() => toggleLayer('temp', setShowTempGradient)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
              showTempGradient
                ? 'bg-orange-600 border-orange-500 text-white shadow-md shadow-orange-500/20'
                : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Thermometer size={12} />
              Temperature Gradient
            </span>
          </button>
          <button
            onClick={() => toggleLayer('wind', setShowWindArrows, 'wind')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
              showWindArrows
                ? 'bg-cyan-600 border-cyan-500 text-white shadow-md shadow-cyan-500/20'
                : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Wind size={12} />
              Wind Speed & Direction
            </span>
          </button>
          <button
            onClick={() => toggleLayer('precip', setShowPrecipitation)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
              showPrecipitation
                ? 'bg-teal-600 border-teal-500 text-white shadow-md shadow-teal-500/20'
                : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Droplets size={12} />
              Precipitation Intensity
            </span>
          </button>
          <button
            onClick={() => toggleLayer('storms', setShowStormTracks, 'storms')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition border ${
              showStormTracks
                ? 'bg-purple-600 border-purple-500 text-white shadow-md shadow-purple-500/20'
                : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <AlertTriangle size={12} />
              Storm Tracks
            </span>
          </button>
        </div>
      </div>

      {/* Region Selector */}
      <div className="px-4 py-2 bg-gray-900/40 border-b border-gray-800 flex items-center gap-2 flex-wrap">
        <span className="text-xs text-gray-500 font-medium">Focus Region:</span>
        {Object.keys(regions).map((r) => (
          <button
            key={r}
            onClick={() => handleRegionChange(r)}
            className={`px-2.5 py-1 rounded text-xs transition ${
              selectedRegion === r
                ? 'bg-blue-700 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Map Container */}
      <div className="relative px-4 py-4">
        <div ref={mapCallbackRef} style={{ height: '520px', width: '100%', maxHeight: '70vh' }} className="rounded-lg border border-gray-800" />
        {/* Legend Overlay */}
        <div
          className="absolute bottom-8 left-8 bg-gray-900/90 backdrop-blur rounded-lg px-3 py-2 border border-gray-700"
          style={{ pointerEvents: 'none', zIndex: 1000 }}
        >
          <div className="text-[10px] font-semibold text-gray-400 mb-1.5 uppercase tracking-wider">Legend</div>
          {legendItems?.map((item) => (
            <div key={item.label} className="flex items-center gap-2 mb-1">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="text-[11px] text-gray-300">{item.label}</span>
            </div>
          ))}
        </div>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-950/60 rounded-lg" style={{ zIndex: 1001 }}>
            <div className="text-center">
              <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <span className="text-sm text-gray-400">Loading Global Map...</span>
            </div>
          </div>
        )}
      </div>

      {/* Data Summary Cards */}
      <div className="px-4 pb-6" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        <div className="flex-1 min-w-[200px] bg-gray-900 rounded-lg border border-gray-800 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Wind size={16} className="text-cyan-400" />
            <span className="text-sm font-semibold text-gray-300">Active Wind Points</span>
          </div>
          <div className="text-2xl font-bold text-white">{Array.isArray(windData) ? windData.length : 0}</div>
          <div className="text-xs text-gray-500 mt-1">Measured across global network</div>
        </div>
        <div className="flex-1 min-w-[200px] bg-gray-900 rounded-lg border border-gray-800 p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} className="text-purple-400" />
            <span className="text-sm font-semibold text-gray-300">Tracked Storms</span>
          </div>
          <div className="text-2xl font-bold text-white">{Array.isArray(stormTrackData) ? stormTrackData.length : 0}</div>
          <div className="text-xs text-gray-500 mt-1">Named systems worldwide</div>
        </div>
        <div className="flex-1 min-w-[200px] bg-gray-900 rounded-lg border border-gray-800 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Layers size={16} className="text-blue-400" />
            <span className="text-sm font-semibold text-gray-300">Active Layers</span>
          </div>
          <div className="text-2xl font-bold text-white">
            {[showRadar, showCloudCover, showTempGradient, showWindArrows, showPrecipitation, showStormTracks].filter(Boolean).length}
          </div>
          <div className="text-xs text-gray-500 mt-1">Currently displayed on map</div>
        </div>
        <div className="flex-1 min-w-[200px] bg-gray-900 rounded-lg border border-gray-800 p-4">
          <div className="flex items-center gap-2 mb-2">
            <MapIcon size={16} className="text-green-400" />
            <span className="text-sm font-semibold text-gray-300">Focus Region</span>
          </div>
          <div className="text-lg font-bold text-white">{selectedRegion}</div>
          <div className="text-xs text-gray-500 mt-1">
            {lat !== 0 ? `${lat.toFixed(2)}°, ${lon.toFixed(2)}°` : 'Awaiting location...'}
          </div>
        </div>
      </div>
    </div>
  );
};
export default GlobalrealtimemapLayerTogglesWea_02;