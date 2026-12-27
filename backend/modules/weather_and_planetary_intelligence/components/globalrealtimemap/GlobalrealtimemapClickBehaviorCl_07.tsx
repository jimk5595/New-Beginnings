import React, { useCallback, useEffect, useRef, useState } from 'react';



const GlobalrealtimemapClickBehaviorCl_07:  React.FC = () => {
  const mapRef = useRef<any>(null);
  const coordsRef = useRef<{lat:number;lon:number}>({lat:40.7128,lon:-74.0060});
  const markerLayersRef = useRef<Record<string, any>>({});

  const [lat,setLat]=useState<number>(0);
  const [lon,setLon]=useState<number>(0);
  const [hazardData,setHazardData]=useState<any>(null);
  const [seismicData,setSeismicData]=useState<any>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState<string|null>(null);
  const [locationError,setLocationError]=useState<string|null>(null);
  const [lastUpdated,setLastUpdated]=useState<string>('');
  const [showQuakes,setShowQuakes]=useState(true);
  const [showVolcanoes,setShowVolcanoes]=useState(true);
  const [showStorms,setShowStorms]=useState(true);
  const [showFires,setShowFires]=useState(true);
  const [showFloods,setShowFloods]=useState(true);
  const [selectedEvent,setSelectedEvent]=useState<any>(null);
  const [searchQuery,setSearchQuery]=useState('');

  const mapCallbackRef = useCallback((node: HTMLDivElement|null) => {
    if (!node || mapRef.current) return;
    const {lat:cLat,lon:cLon} = coordsRef.current;
    const map = L?.map(node, {zoomControl:true, scrollWheelZoom:false, minZoom:2, maxZoom:10}).setView([cLat,cLon], 3);
    map.setMaxBounds([[-85,-180],[85,180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{attribution:'©CartoDB',zIndex:100}).addTo(map);
    markerLayersRef.current = {
      quakes:L.layerGroup().addTo(map),
      volcanoes:L.layerGroup().addTo(map),
      storms:L.layerGroup().addTo(map),
      fires:L.layerGroup().addTo(map),
      floods:L.layerGroup().addTo(map)
    };
    setTimeout(()=>map.invalidateSize(),150);
    mapRef.current = map;
  }, []);

  const fetchAll = React.useCallback(async (targetLat:number, targetLon:number) => {
    setLoading(true);
    setError(null);
    const timeoutId = setTimeout(() => { setLoading(false); setError('Data acquisition timed out — tap Retry.'); }, 10000);
    try {
      const [hz, sq] = await Promise.all([
        fetch(`/api/weather_and_planetary_intelligence/hazards/summary?lat=${targetLat}&lon=${targetLon}`),
        fetch(`/api/weather_and_planetary_intelligence/seismic/feed`)
      ]);
      clearTimeout(timeoutId);
      if (hz.ok) setHazardData(await hz.json()); else setError('Live hazard data temporarily unavailable');
      if (sq.ok) setSeismicData(await sq.json());
      setLastUpdated(new Date().toLocaleTimeString());
    } catch(e) {
      clearTimeout(timeoutId);
      setError('Network error — retry available');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported');
      fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = {lat:pos.coords.latitude, lon:pos.coords.longitude};
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        fetchAll(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocationError('📍 Location access denied — use the search bar to enter your city.');
        setLoading(false);
        fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
    const id = setInterval(() => fetchAll(coordsRef.current.lat, coordsRef.current.lon), 300000);
    return () => clearInterval(id);
  }, [fetchAll]);

  useEffect(() => {
    if (mapRef.current && lat !== 0 && lon !== 0) {
      mapRef.current.setView([lat, lon], mapRef.current.getZoom());
    }
  }, [lat, lon]);

  // Earthquake markers
  useEffect(() => {
    const layer = markerLayersRef.current.quakes;
    if (!map || !layer) return;
    layer.clearLayers();
    const items = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
    items?.forEach((eq: any) => {
      const color = eq.depth_km <= 30 ? '#f97316' : eq.depth_km <= 100 ? '#ef4444' : '#a855f7';
      L.circleMarker([eq.lat, eq.lon], {
        radius: Math.max(3, (typeof eq.magnitude === 'number' ? eq.magnitude * 2 : 4)),
        color, fillColor: color, fillOpacity: 0.65, weight: 1
      }).bindPopup(`<b>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</b><br/>${eq.place}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>${eq.time_str || ''}`).addTo(layer);
    });
  }, [seismicData]);

  // Volcano markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').forEach((v: any) => {
      L.circleMarker([v.lat, v.lon], {radius:8, color:'#8b5cf6', fillColor:'#8b5cf6', fillOpacity:0.6, weight:2})
        .bindPopup(`<b>${v.name}</b><br/>Alert: ${v.alert_level}<br/>${v.place || ''}`).addTo(layer);
    });
  }, [hazardData]);

  // Storm markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.forEach((s: any) => {
      L.circleMarker([s.lat, s.lon], {radius:10, color:'#06b6d4', fillColor:'#06b6d4', fillOpacity:0.5, weight:2})
        .bindPopup(`<b>${s.name}</b><br/>Category: ${s.category || 'Tropical'}<br/>Wind: ${typeof s.wind_speed === 'number' ? s.wind_speed + ' mph' : 'N/A'}`).addTo(layer);
    });
  }, [hazardData]);

  // Fire markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.forEach((f: any) => {
      L.circleMarker([f.lat, f.lon], {radius:5, color:'#f59e0b', fillColor:'#f59e0b', fillOpacity:0.6, weight:1})
        .bindPopup(`<b>Fire Detection</b><br/>Brightness: ${typeof f.brightness === 'number' ? f.brightness.toFixed(1) : 'N/A'}K<br/>Date: ${f.acq_date || 'N/A'}`).addTo(layer);
    });
  }, [hazardData]);

  // Flood markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.forEach((fl: any) => {
      L.circleMarker([fl.lat, fl.lon], {radius:8, color:'#3b82f6', fillColor:'#3b82f6', fillOpacity:0.4, weight:1})
        .bindPopup(`<b>${fl.name || 'Flood Event'}</b><br/>Severity: ${fl.severity || 'Unknown'}<br/>Date: ${fl.date || 'N/A'}`).addTo(layer);
    });
  }, [hazardData]);

  const toggleLayer = (key: string, setter: React.Dispatch<React.SetStateAction<boolean>>) => {
    setter(prev => {
      const next = !prev;
      const l = markerLayersRef.current[key];
      if (mapRef.current && l) { next ? mapRef.current.addLayer(l) : mapRef.current.removeLayer(l); }
      return next;
    });
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/geocode?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const d = await res.json();
        if (d.lat && d.lon) {
          coordsRef.current = {lat:d.lat, lon:d.lon};
          setLat(d.lat); setLon(d.lon);
          fetchAll(d.lat, d.lon);
        }
      }
    } catch {}
  };

  const quakeCount = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes.length : 0;
  const volcanoCount = Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes?.filter((v:any)=>v.alert_level && v.alert_level!=='normal'&&v.alert_level!=='background').length : 0;
  const stormCount = Array.isArray(hazardData?.storms) ? hazardData.storms.length : 0;
  const fireCount = Array.isArray(hazardData?.fires) ? hazardData.fires.length : 0;
  const floodCount = Array.isArray(hazardData?.floods) ? hazardData.floods.length : 0;

  const recentQuakes = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes?.slice(0, 8) : [];

  return (
    <div className="flex flex-col w-full min-h-screen bg-gray-950 text-white" style={{overflowY:'auto'}}>
      {/* Header */}
      <div className="p-4 border-b border-gray-800">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Globe2 size={24} className="text-cyan-400" />
            <h2 className="text-xl font-bold">Global Real-Time Hazard Map</h2>
          </div>
          <div className="flex items-center gap-2">
            {lastUpdated && <span className="text-xs text-gray-500">Updated: {lastUpdated}</span>}
            <button onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)} className="p-2 rounded bg-gray-800 hover:bg-gray-700">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        {/* Search */}
        <div className="mt-2 flex gap-2">
          <input value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')handleSearch()}} placeholder="Search city or region..." className="flex-1 px-3 py-1.5 rounded bg-gray-800 border border-gray-700 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500" />
          <button onClick={handleSearch} className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-700 text-sm font-medium">Go</button>
        </div>
        {locationError && <p className="mt-1 text-xs text-yellow-400">{locationError}</p>}
        {error && (
          <div className="mt-2 p-2 rounded bg-red-900/40 border border-red-700 flex items-center justify-between">
            <span className="text-sm text-red-300">{error}</span>
            <button onClick={()=>fetchAll(coordsRef.current.lat,coordsRef.current.lon)} className="text-xs px-2 py-1 rounded bg-red-700 hover:bg-red-600">Retry</button>
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-3 rounded-lg bg-gray-900 border border-gray-800 cursor-pointer hover:border-orange-500 transition-colors" onClick={()=>{const first=recentQuakes[0];if(first)setSelectedEvent({...first,type:'earthquake'})}}>
          <div className="flex items-center gap-1 text-orange-400 mb-1"><Activity size={14}/><span className="text-xs font-medium">Earthquakes</span></div>
          <p className="text-2xl font-bold">{quakeCount}</p>
          <p className="text-xs text-gray-500">7-Day M2.5+</p>
        </div>
        <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">
          <div className="flex items-center gap-1 text-violet-400 mb-1"><AlertTriangle size={14}/><span className="text-xs font-medium">Active Volcanoes</span></div>
          <p className="text-2xl font-bold">{volcanoCount}</p>
          <p className="text-xs text-gray-500">Warning/Watch/Advisory</p>
        </div>
        <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">
          <div className="flex items-center gap-1 text-cyan-400 mb-1"><Wind size={14}/><span className="text-xs font-medium">Tropical Storms</span></div>
          <p className="text-2xl font-bold">{stormCount}</p>
          <p className="text-xs text-gray-500">NHC + GDACS combined</p>
        </div>
        <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">
          <div className="flex items-center gap-1 text-amber-400 mb-1"><Flame size={14}/><span className="text-xs font-medium">Wildfire Detections</span></div>
          <p className="text-2xl font-bold">{fireCount}</p>
          <p className="text-xs text-gray-500">NASA FIRMS VIIRS</p>
        </div>
        <div className="p-3 rounded-lg bg-gray-900 border border-gray-800">
          <div className="flex items-center gap-1 text-blue-400 mb-1"><Droplets size={14}/><span className="text-xs font-medium">Flood Events</span></div>
          <p className="text-2xl font-bold">{floodCount}</p>
          <p className="text-xs text-gray-500">GDACS Active</p>
        </div>
      </div>

      {/* Layer Toggles */}
      <div className="px-4 pb-2 flex flex-wrap gap-2 items-center">
        <Layers size={16} className="text-gray-400" />
        <button onClick={()=>toggleLayer('quakes',setShowQuakes)} className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${showQuakes?'bg-orange-600/30 border-orange-500 text-orange-300':'bg-gray-800 border-gray-700 text-gray-500'}`}>Earthquakes</button>
        <button onClick={()=>toggleLayer('volcanoes',setShowVolcanoes)} className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${showVolcanoes?'bg-violet-600/30 border-violet-500 text-violet-300':'bg-gray-800 border-gray-700 text-gray-500'}`}>Volcanoes</button>
        <button onClick={()=>toggleLayer('storms',setShowStorms)} className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${showStorms?'bg-cyan-600/30 border-cyan-500 text-cyan-300':'bg-gray-800 border-gray-700 text-gray-500'}`}>Storms</button>
        <button onClick={()=>toggleLayer('fires',setShowFires)} className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${showFires?'bg-amber-600/30 border-amber-500 text-amber-300':'bg-gray-800 border-gray-700 text-gray-500'}`}>Fires</button>
        <button onClick={()=>toggleLayer('floods',setShowFloods)} className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${showFloods?'bg-blue-600/30 border-blue-500 text-blue-300':'bg-gray-800 border-gray-700 text-gray-500'}`}>Floods</button>
      </div>

      {/* Map Container with Legend Overlay */}
      <div className="px-4 pb-4 relative">
        <div ref={mapCallbackRef} style={{height:'520px', width:'100%', maxHeight:'70vh'}} className="rounded-lg border border-gray-800" />
        {/* On-map legend */}
        <div className="absolute top-6 right-6 bg-gray-900/90 border border-gray-700 rounded-lg p-3 text-xs space-y-1.5" style={{pointerEvents:'none', zIndex:1000}}>
          <p className="font-semibold text-gray-300 mb-1">Map Legend</p>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#f97316'}}/><span className="text-gray-400">Shallow EQ (0–30 km)</span></div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#ef4444'}}/><span className="text-gray-400">Intermediate EQ (30–100 km)</span></div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#a855f7'}}/><span className="text-gray-400">Deep EQ (&gt;100 km)</span></div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#06b6d4'}}/><span className="text-gray-400">Tropical Storm</span></div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#f59e0b'}}/><span className="text-gray-400">Wildfire</span></div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#3b82f6'}}/><span className="text-gray-400">Flood</span></div>
          <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full inline-block" style={{background:'#8b5cf6'}}/><span className="text-gray-400">Volcanic Alert</span></div>
        </div>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-950/60 rounded-lg" style={{zIndex:1001}}>
            <div className="text-center">
              <RefreshCw size={24} className="animate-spin text-cyan-400 mx-auto mb-2" />
              <p className="text-sm text-gray-400">Loading Global Map...</p>
            </div>
          </div>
        )}
      </div>

      {/* Recent Earthquakes List */}
      <div className="px-4 pb-4">
        <h3 className="text-sm font-semibold text-gray-300 mb-2 flex items-center gap-1"><Activity size={14} className="text-orange-400"/>Recent Earthquakes (Click for Detail)</h3>
        {recentQuakes.length === 0 && !loading && <p className="text-xs text-gray-600">No recent M2.5+ earthquakes detected.</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {recentQuakes?.map((eq: any, i: number) => (
            <button key={i} onClick={()=>setSelectedEvent({...eq, type:'earthquake'})} className="p-3 rounded-lg bg-gray-900 border border-gray-800 hover:border-orange-500 text-left transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold" style={{color: eq.depth_km<=30?'#f97316':eq.depth_km<=100?'#ef4444':'#a855f7'}}>{typeof eq.magnitude === 'number' ? `M${eq.magnitude.toFixed(1)}` : 'N/A'}</span>
                <span className="text-xs text-gray-500">{eq.time_str || ''}</span>
              </div>
              <p className="text-xs text-gray-400 mt-1 truncate">{eq.place || 'Unknown location'}</p>
              <p className="text-xs text-gray-600">Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km</p>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Panels */}
      <div className="px-4 pb-6" style={{display:'flex', flexWrap:'wrap', gap:'1rem'}}>
        {/* Storm Panel */}
        <div className="flex-1 min-w-[280px] p-4 rounded-lg bg-gray-900 border border-gray-800">
          <h4 className="text-sm font-semibold text-cyan-400 mb-2 flex items-center gap-1"><Wind size={14}/>Active Tropical Storms</h4>
          {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).length === 0 ? (
            <p className="text-xs text-gray-600">No active tropical systems worldwide.</p>
          ) : (
            <div className="space-y-2">
              {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).slice(0,5).map((s: any, i: number) => (
                <button key={i} onClick={()=>setSelectedEvent({...s, type:'storm'})} className="w-full text-left p-2 rounded bg-gray-800 hover:bg-gray-700 transition-colors">
                  <p className="text-sm font-medium text-cyan-300">{s.name || 'Unnamed System'}</p>
                  <p className="text-xs text-gray-500">{s.category || 'Tropical Depression'} • {typeof s.wind_speed === 'number' ? s.wind_speed + ' mph' : 'N/A'}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Fire Panel */}
        <div className="flex-1 min-w-[280px] p-4 rounded-lg bg-gray-900 border border-gray-800">
          <h4 className="text-sm font-semibold text-amber-400 mb-2 flex items-center gap-1"><Flame size={14}/>Wildfire Report</h4>
          {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).length === 0 ? (
            <p className="text-xs text-gray-600">No active hotspot detections.</p>
          ) : (
            <div className="space-y-2">
              {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).slice(0,5).map((f: any, i: number) => (
                <button key={i} onClick={()=>setSelectedEvent({...f, type:'fire'})} className="w-full text-left p-2 rounded bg-gray-800 hover:bg-gray-700 transition-colors">
                  <p className="text-sm font-medium text-amber-300">Hotspot #{i+1}</p>
                  <p className="text-xs text-gray-500">{typeof f.brightness === 'number' ? f.brightness.toFixed(0) + 'K brightness' : 'N/A'} • {f.acq_date || 'N/A'}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Flood Panel */}
        <div className="flex-1 min-w-[280px] p-4 rounded-lg bg-gray-900 border border-gray-800">
          <h4 className="text-sm font-semibold text-blue-400 mb-2 flex items-center gap-1"><Droplets size={14}/>Flood Warnings</h4>
          {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).length === 0 ? (
            <p className="text-xs text-gray-600">No active flood events reported.</p>
          ) : (
            <div className="space-y-2">
              {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).slice(0,5).map((fl: any, i: number) => (
                <button key={i} onClick={()=>setSelectedEvent({...fl, type:'flood'})} className="w-full text-left p-2 rounded bg-gray-800 hover:bg-gray-700 transition-colors">
                  <p className="text-sm font-medium text-blue-300">{fl.name || 'Flood Event'}</p>
                  <p className="text-xs text-gray-500">Severity: {fl.severity || 'Unknown'} • {fl.date || 'N/A'}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detail Panel Portal */}
      {selectedEvent && ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60" onClick={()=>setSelectedEvent(null)}>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                {selectedEvent.type === 'earthquake' && '🌍 Earthquake Detail'}
                {selectedEvent.type === 'storm' && '🌀 Storm Detail'}
                {selectedEvent.type === 'fire' && '🔥 Fire Detail'}
                {selectedEvent.type === 'flood' && '🌊 Flood Detail'}
                {selectedEvent.type === 'volcano' && '🌋 Volcano Detail'}
              </h3>
              <button onClick={()=>setSelectedEvent(null)} className="p-1 rounded hover:bg-gray-800"><XOctagon size={18} className="text-gray-400"/></button>
            </div>
            {selectedEvent.type === 'earthquake' && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-400">Magnitude</span><span className="font-mono font-bold text-orange-400">{typeof selectedEvent.magnitude === 'number' ? `M${selectedEvent.magnitude.toFixed(1)}` : 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Depth</span><span className="font-mono">{typeof selectedEvent.depth_km === 'number' ? selectedEvent.depth_km.toFixed(1) : 'N/A'} km</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Location</span><span className="text-right max-w-[200px] truncate">{selectedEvent.place || 'Unknown'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Time (UTC)</span><span className="font-mono text-xs">{selectedEvent.time_str || 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Coordinates</span><span className="font-mono text-xs">{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(2) : '?'}, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(2) : '?'}</span></div>
                <div className="mt-3 p-2 rounded bg-gray-800">
                  <p className="text-xs text-gray-400">Impact Assessment:</p>
                  <p className="text-xs text-gray-300 mt-1">{typeof selectedEvent.magnitude === 'number' ? selectedEvent.magnitude >= 6 ? 'Potentially destructive near epicenter. Monitor official sources.' : selectedEvent.magnitude >= 4 ? 'Widely felt. Possible minor damage in localized areas.' : 'Generally not felt by people, but recorded by instruments.' : 'Assessment unavailable.'}</p>
                </div>
                <p className="text-xs text-gray-600 mt-2">Source: USGS Earthquake Hazards Program</p>
              </div>
            )}
            {selectedEvent.type === 'storm' && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-400">Name</span><span className="font-medium">{selectedEvent.name || 'Unnamed'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Category</span><span className="text-cyan-400">{selectedEvent.category || 'Tropical Depression'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Max Wind</span><span className="font-mono">{typeof selectedEvent.wind_speed === 'number' ? selectedEvent.wind_speed + ' mph' : 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Position</span><span className="font-mono text-xs">{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(2) : '?'}°N, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(2) : '?'}°E</span></div>
                <div className="mt-3 p-2 rounded bg-gray-800">
                  <p className="text-xs text-gray-400">Threat Level:</p>
                  <p className="text-xs text-gray-300 mt-1">{selectedEvent.category === 'Hurricane' || selectedEvent.category === 'Typhoon' ? 'High impact expected. Evacuation zones may be activated.' : 'Monitor track forecast. Coastal flooding possible.'}</p>
                </div>
                <p className="text-xs text-gray-600 mt-2">Source: NHC / GDACS</p>
              </div>
            )}
            {selectedEvent.type === 'fire' && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-400">Brightness</span><span className="font-mono text-amber-400">{typeof selectedEvent.brightness === 'number' ? selectedEvent.brightness.toFixed(1) + ' K' : 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Detection Date</span><span>{selectedEvent.acq_date || 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Confidence</span><span>{selectedEvent.confidence || 'Nominal'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Coordinates</span><span className="font-mono text-xs">{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(4) : '?'}, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(4) : '?'}</span></div>
                <div className="mt-3 p-2 rounded bg-gray-800">
                  <p className="text-xs text-gray-400">Threat Assessment:</p>
                  <p className="text-xs text-gray-300 mt-1">{typeof selectedEvent.brightness === 'number' && selectedEvent.brightness > 350 ? 'High-confidence active fire. Significant thermal anomaly detected.' : 'Moderate confidence detection. May be small or emerging hotspot.'}</p>
                </div>
                <p className="text-xs text-gray-600 mt-2">Source: NASA FIRMS VIIRS</p>
              </div>
            )}
            {selectedEvent.type === 'flood' && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-400">Event</span><span className="font-medium">{selectedEvent.name || 'Flood'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Severity</span><span className="text-blue-400">{selectedEvent.severity || 'Unknown'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Date</span><span>{selectedEvent.date || 'N/A'}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Coordinates</span><span className="font-mono text-xs">{typeof selectedEvent.lat === 'number' ? selectedEvent.lat.toFixed(2) : '?'}, {typeof selectedEvent.lon === 'number' ? selectedEvent.lon.toFixed(2) : '?'}</span></div>
                <div className="mt-3 p-2 rounded bg-gray-800">
                  <p className="text-xs text-gray-400">Impact Zone:</p>
                  <p className="text-xs text-gray-300 mt-1">{selectedEvent.severity === 'Red' ? 'Severe flooding. Immediate action required in affected area.' : selectedEvent.severity === 'Orange' ? 'Significant flooding expected. Monitor local alerts.' : 'Localized flooding possible. Stay informed.'}</p>
                </div>
                <p className="text-xs text-gray-600 mt-2">Source: GDACS</p>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
export default GlobalrealtimemapClickBehaviorCl_07;