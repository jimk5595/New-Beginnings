import React, { useCallback, useEffect, useState } from 'react';



const GlobalrealtimemapLayerTogglesEar_03:  React.FC = () => {
  const [showWildfires, setShowWildfires] = useState(false);
  const [showSmokePlumes, setShowSmokePlumes] = useState(false);
  const [showDustStorms, setShowDustStorms] = useState(false);
  const [showSnowIce, setShowSnowIce] = useState(false);
  const [showSoilMoisture, setShowSoilMoisture] = useState(false);
  const [showLandSurfaceTemp, setShowLandSurfaceTemp] = useState(false);

  const [wildfireData, setWildfireData] = useState<any[]>([]);
  const [smokeData, setSmokeData] = useState<any[]>([]);
  const [dustData, setDustData] = useState<any[]>([]);
  const [snowData, setSnowData] = useState<any>(null);
  const [soilData, setSoilData] = useState<any>(null);
  const [lstData, setLstData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || (window as any).__globalMapInstance) return;
    const map = L?.map(node, { zoomControl: true, scrollWheelZoom: false, minZoom: 2, maxZoom: 10 }).setView([40.7128, -74.0060], 3);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '©CartoDB', zIndex: 100 }).addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    (window as any).__globalMapInstance = map;
  }, []);

  const fetchEarthSystems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const t = setTimeout(() => { setLoading(false); setError('Data acquisition timed out — tap Retry.'); }, 10000);
      const [firesRes, smokeRes, dustRes, snowRes, soilRes, lstRes] = await Promise.all([
        fetch('/api/weather_and_planetary_intelligence/hazards/summary'),
        fetch('/api/weather_and_planetary_intelligence/earth/smoke'),
        fetch('/api/weather_and_planetary_intelligence/earth/dust'),
        fetch('/api/weather_and_planetary_intelligence/earth/snow_ice'),
        fetch('/api/weather_and_planetary_intelligence/earth/soil_moisture'),
        fetch('/api/weather_and_planetary_intelligence/earth/land_surface_temp')
      ]);
      clearTimeout(t);
      if (firesRes.ok) {
        const d = await firesRes.json();
        setWildfireData(Array.isArray(d?.fires) ? d.fires : []);
      }
      if (smokeRes.ok) {
        setSmokeData(Array.isArray(d?.plumes) ? d.plumes : []);
      }
      if (dustRes.ok) {
        setDustData(Array.isArray(d?.events) ? d.events : []);
      }
      if (snowRes.ok) setSnowIce(await snowRes.json());
      if (soilRes.ok) setSoilMoisture(await soilRes.json());
      if (lstRes.ok) setLstData(await lstRes.json());
    } catch (e) {
      setError('Network error — retry available');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEarthSystems();
    const id = setInterval(fetchEarthSystems, 600000);
    return () => clearInterval(id);
  }, [fetchEarthSystems]);

  useEffect(() => {
    if (!map) return;
    // Wildfire markers
    map.eachLayer((layer: any) => { if (layer._leaflet_id && layer.options?.className === 'wildfire-layer') map.removeLayer(layer); });
    if (showWildfires && Array.isArray(wildfireData)) {
      wildfireData?.forEach((f: any) => {
        if (typeof f.lat === 'number' && typeof f.lon === 'number') {
          L.circleMarker([f.lat, f.lon], { radius: Math.max(3, (typeof f.brightness === 'number' ? f.brightness / 80 : 4)), color: '#f59e0b', fillColor: '#ef4444', fillOpacity: 0.7, weight: 1, className: 'wildfire-layer' }).bindPopup(`<b>Wildfire</b><br/>Brightness: ${typeof f.brightness === 'number' ? f.brightness.toFixed(1) : 'N/A'}K<br/>Date: ${f.acq_date || 'Unknown'}`).addTo(map);
        }
      });
    }
  }, [showWildfires, wildfireData]);

  useEffect(() => {
    if (!map) return;
    if (showSmokePlumes && Array.isArray(smokeData)) {
      smokeData?.forEach((p: any) => {
        if (typeof p.lat === 'number' && typeof p.lon === 'number') {
          L.circle([p.lat, p.lon], { radius: (p.radius_km || 50) * 1000, color: '#94a3b8', fillColor: '#cbd5e1', fillOpacity: 0.25, weight: 1, dashArray: '4' }).bindPopup(`<b>Smoke Plume</b><br/>Radius: ${p.radius_km || '?'} km`).addTo(map);
        }
      });
    }
  }, [showSmokePlumes, smokeData]);

  useEffect(() => {
    if (!map) return;
    if (showDustStorms && Array.isArray(dustData)) {
      dustData?.forEach((d: any) => {
        if (typeof d.lat === 'number' && typeof d.lon === 'number') {
          L.circleMarker([d.lat, d.lon], { radius: 8, color: '#d97706', fillColor: '#fbbf24', fillOpacity: 0.5, weight: 2 }).bindPopup(`<b>Dust Storm</b><br/>Intensity: ${d.intensity || 'Moderate'}`).addTo(map);
        }
      });
    }
  }, [showDustStorms, dustData]);

  const toggleLayer = (setter: React.Dispatch<React.SetStateAction<boolean>>, label: string, icon: React.ReactNode) => {
    return (
      <button
        onClick={() => setter(prev => !prev)}
        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all border ${
          (label === 'Active Wildfires' && showWildfires) ||
          (label === 'Smoke Plumes' && showSmokePlumes) ||
          (label === 'Dust Storms' && showDustStorms) ||
          (label === 'Snow & Ice Coverage' && showSnowIce) ||
          (label === 'Soil Moisture' && showSoilMoisture) ||
          (label === 'Land Surface Temp' && showLandSurfaceTemp)
            ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
            : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-500'
        }`}
      >
        {icon}
        <span>{label}</span>
        <span className={`ml-auto w-2 h-2 rounded-full ${
          (label === 'Active Wildfires' && showWildfires) ||
          (label === 'Smoke Plumes' && showSmokePlumes) ||
          (label === 'Dust Storms' && showDustStorms) ||
          (label === 'Snow & Ice Coverage' && showSnowIce) ||
          (label === 'Soil Moisture' && showSoilMoisture) ||
          (label === 'Land Surface Temp' && showLandSurfaceTemp)
            ? 'bg-emerald-400' : 'bg-slate-600'
        }`} />
      </button>
    );
  };

  return (
    <div className="w-full space-y-4">
      {/* Layer Toggle Controls */}
      <div className="bg-slate-900/80 border border-slate-700 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Layers size={16} className="text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">Earth Systems Layers</h3>
          <button onClick={fetchEarthSystems} className="ml-auto text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {toggleLayer(setShowWildfires, 'Active Wildfires', <Flame size={14} className="text-orange-400" />)}
          {toggleLayer(setShowSmokePlumes, 'Smoke Plumes', <Wind size={14} className="text-slate-300" />)}
          {toggleLayer(setShowDustStorms, 'Dust Storms', <AlertTriangle size={14} className="text-yellow-400" />)}
          {toggleLayer(setShowSnowIce, 'Snow & Ice Coverage', <Globe2 size={14} className="text-blue-300" />)}
          {toggleLayer(setShowSoilMoisture, 'Soil Moisture', <Droplets size={14} className="text-cyan-400" />)}
          {toggleLayer(setShowLandSurfaceTemp, 'Land Surface Temp', <Activity size={14} className="text-red-400" />)}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-red-900/30 border border-red-700 rounded-lg p-3 flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button onClick={fetchEarthSystems} className="text-xs bg-red-800 text-red-200 px-3 py-1 rounded hover:bg-red-700">Retry</button>
        </div>
      )}

      {/* Earth Systems Data Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Wildfire Stats */}
        {showWildfires && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Flame size={16} className="text-orange-400" />
              <span className="text-sm font-medium text-slate-200">Active Wildfires</span>
            </div>
            <div className="text-2xl font-bold text-orange-300">{Array.isArray(wildfireData) ? wildfireData.length : 0}</div>
            <p className="text-xs text-slate-500 mt-1">NASA FIRMS VIIRS detections (global)</p>
          </div>
        )}

        {/* Smoke Plumes */}
        {showSmokePlumes && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Wind size={16} className="text-slate-300" />
              <span className="text-sm font-medium text-slate-200">Smoke Plumes</span>
            </div>
            <div className="text-2xl font-bold text-slate-300">{Array.isArray(smokeData) ? smokeData.length : 0}</div>
            <p className="text-xs text-slate-500 mt-1">Detected aerosol plumes</p>
          </div>
        )}

        {/* Dust Storms */}
        {showDustStorms && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={16} className="text-yellow-400" />
              <span className="text-sm font-medium text-slate-200">Dust Storm Events</span>
            </div>
            <div className="text-2xl font-bold text-yellow-300">{Array.isArray(dustData) ? dustData.length : 0}</div>
            <p className="text-xs text-slate-500 mt-1">Active dust storm detections</p>
          </div>
        )}

        {/* Snow & Ice */}
        {showSnowIce && snowData && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Globe2 size={16} className="text-blue-300" />
              <span className="text-sm font-medium text-slate-200">Snow & Ice Coverage</span>
            </div>
            <div className="text-2xl font-bold text-blue-300">{typeof snowData.coverage_pct === 'number' ? `${snowData.coverage_pct.toFixed(1)}%` : 'N/A'}</div>
            <p className="text-xs text-slate-500 mt-1">Global snow cover extent</p>
          </div>
        )}

        {/* Soil Moisture */}
        {showSoilMoisture && soilData && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Droplets size={16} className="text-cyan-400" />
              <span className="text-sm font-medium text-slate-200">Soil Moisture Index</span>
            </div>
            <div className="text-2xl font-bold text-cyan-300">{typeof soilData.index === 'number' ? soilData.index.toFixed(2) : 'N/A'}</div>
            <p className="text-xs text-slate-500 mt-1">Volumetric water content average</p>
          </div>
        )}

        {/* Land Surface Temperature */}
        {showLandSurfaceTemp && lstData && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Activity size={16} className="text-red-400" />
              <span className="text-sm font-medium text-slate-200">Land Surface Temp</span>
            </div>
            <div className="text-2xl font-bold text-red-300">{typeof lstData.avg_temp_f === 'number' ? `${lstData.avg_temp_f.toFixed(1)}°F` : 'N/A'}</div>
            <p className="text-xs text-slate-500 mt-1">MODIS/ViIRS land surface anomaly</p>
          </div>
        )}
      </div>

      {/* Legend for active layers */}
      {(showWildfires || showSmokePlumes || showDustStorms) && (
        <div className="bg-slate-900/60 border border-slate-700 rounded-lg p-3">
          <span className="text-xs text-slate-500 uppercase tracking-wide font-medium">Active Layer Legend</span>
          <div className="flex flex-wrap gap-3 mt-2">
            {showWildfires && (
              <span className="flex items-center gap-1 text-xs text-slate-300">
                <span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Wildfire
              </span>
            )}
            {showSmokePlumes && (
              <span className="flex items-center gap-1 text-xs text-slate-300">
                <span className="w-3 h-3 rounded-full bg-slate-400 inline-block opacity-50" /> Smoke Plume
              </span>
            )}
            {showDustStorms && (
              <span className="flex items-center gap-1 text-xs text-slate-300">
                <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Dust Storm
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default GlobalrealtimemapLayerTogglesEar_03;