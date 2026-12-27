import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GlobalRealTimeMap } from 'lucide-react';



const GlobalrealtimemapLayerTogglesHaz_05:  React.FC = () => {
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
  const [showQuakes,setShowQuakes]=useState(true);
  const [showVolcanoes,setShowVolcanoes]=useState(true);
  const [showStorms,setShowStorms]=useState(true);
  const [showFires,setShowFires]=useState(true);
  const [showFloods,setShowFloods]=useState(true);
  const [lastUpdated,setLastUpdated]=useState<string>('');
  const [selectedEvent,setSelectedEvent]=useState<any>(null);
  const [searchQuery,setSearchQuery]=useState<string>('');

  const fetchAll = React.useCallback(async (targetLat:number, targetLon:number) => {
    setLoading(true);
    setError(null);
    const t = setTimeout(() => { setLoading(false); setError('Data acquisition timed out — tap Retry.'); }, 10000);
    try {
      const [hz, sq] = await Promise.all([
        fetch(`/api/weather_and_planetary_intelligence/hazards/summary?lat=${targetLat}&lon=${targetLon}`),
        fetch(`/api/weather_and_planetary_intelligence/seismic/feed`)
      ]);
      if (hz.ok) setHazardData(await hz.json()); else setError('Live hazard data temporarily unavailable');
      if (sq.ok) setSeismicData(await sq.json());
      setLastUpdated(new Date().toLocaleTimeString());
    } catch(e) { setError('Network error — retry available'); }
    finally { setLoading(false); clearTimeout(t); }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported');
      setLoading(false);
      fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = {lat: pos.coords.latitude, lon: pos.coords.longitude};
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

  useEffect(() => {
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const {lat: clat, lon: clon} = coordsRef.current;
    const map = L?.map(node, {zoomControl:true, scrollWheelZoom:false, minZoom:2, maxZoom:10}).setView([clat, clon], 3);
    map.setMaxBounds([[-85,-180],[85,180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {attribution:'©CartoDB', zIndex:100}).addTo(map);
    markerLayersRef.current = {
      quakes: L.layerGroup().addTo(map),
      volcanoes: L.layerGroup().addTo(map),
      storms: L.layerGroup().addTo(map),
      fires: L.layerGroup().addTo(map),
      floods: L.layerGroup().addTo(map)
    };
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
  }, []);

  // Plot earthquake markers
  useEffect(() => {
    const layer = markerLayersRef.current.quakes;
    if (!map || !layer) return;
    layer.clearLayers();
    const items = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : [];
    items?.forEach((eq: any) => {
      const color = eq.depth_km <= 30 ? '#f97316' : eq.depth_km <= 100 ? '#ef4444' : '#a855f7';
      L.circleMarker([eq.lat, eq.lon], {
        radius: Math.max(3, (typeof eq.magnitude === 'number' ? eq.magnitude * 2 : 3)),
        color, fillColor: color, fillOpacity: 0.65, weight: 1
      }).bindPopup(`<b>M${typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</b><br/>${eq.place || 'Unknown'}<br/>Depth: ${typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km<br/>${eq.time_str || ''}`).addTo(layer);
    });
    console.log('[GlobalRealTimeMap] quake markers plotted:', items.length);
  }, [seismicData]);

  // Plot volcano markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    const active = items?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background');
    active?.forEach((v: any) => {
      L.circleMarker([v.lat, v.lon], {
        radius: 8, color: '#8b5cf6', fillColor: '#8b5cf6', fillOpacity: 0.6, weight: 2
      }).bindPopup(`<b>${v.name || 'Volcano'}</b><br/>Alert: ${v.alert_level}<br/>${v.place || ''}`).addTo(layer);
    });
    console.log('[GlobalRealTimeMap] volcano markers plotted:', active.length);
  }, [hazardData]);

  // Plot storm markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.forEach((s: any) => {
      L.circleMarker([s.lat, s.lon], {
        radius: 10, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, weight: 2
      }).bindPopup(`<b>${s.name || 'Tropical Storm'}</b><br/>Category: ${s.category || 'N/A'}<br/>Wind: ${typeof s.wind_speed_mph === 'number' ? s.wind_speed_mph + ' mph' : 'N/A'}`).addTo(layer);
    });
    console.log('[GlobalRealTimeMap] storm markers plotted:', items.length);
  }, [hazardData]);

  // Plot fire markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.forEach((f: any) => {
      L.circleMarker([f.lat, f.lon], {
        radius: 5, color: '#f59e0b', fillColor: '#f59e0b', fillOpacity: 0.6, weight: 1
      }).bindPopup(`<b>Wildfire</b><br/>Brightness: ${typeof f.brightness === 'number' ? f.brightness.toFixed(1) + 'K' : 'N/A'}<br/>Date: ${f.acq_date || 'N/A'}<br/>Confidence: ${f.confidence || 'N/A'}`).addTo(layer);
    });
    console.log('[GlobalRealTimeMap] fire markers plotted:', items.length);
  }, [hazardData]);

  // Plot flood markers
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    items?.forEach((fl: any) => {
      L.circleMarker([fl.lat, fl.lon], {
        radius: 8, color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, weight: 1
      }).bindPopup(`<b>${fl.name || 'Flood Event'}</b><br/>Severity: ${fl.severity || 'N/A'}<br/>Date: ${fl.date || 'N/A'}`).addTo(layer);
    });
    console.log('[GlobalRealTimeMap] flood markers plotted:', items.length);
  }, [hazardData]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/geocode?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const d = await res.json();
        if (d.lat && d.lon) {
          coordsRef.current = {lat: d.lat, lon: d.lon};
          setLat(d.lat);
          setLon(d.lon);
          fetchAll(d.lat, d.lon);
          setSearchQuery('');
        }
      }
    } catch {}
  };

  const toggleLayer = (key: string, setter: React.Dispatch<React.SetStateAction<boolean>>, current: boolean) => {
    setter(p => {
      const next = !p;
      const l = markerLayersRef.current[key];
      if (mapRef.current && l) {
        next ? mapRef.current.addLayer(l) : mapRef.current.removeLayer(l);
      }
      return next;
    });
  };

  const quakeCount = Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes.length : 0;
  const volcanoCount = Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').length : 0;
  const stormCount = Array.isArray(hazardData?.storms) ? hazardData.storms.length : 0;
  const fireCount = Array.isArray(hazardData?.fires) ? hazardData.fires.length : 0;
  const floodCount = Array.isArray(hazardData?.floods) ? hazardData.floods.length : 0;

  const statCards = [
    { label: `${quakeCount} Earthquakes (7-Day M2.5+)`, icon: <Activity size={18} />, color: '#f97316', visible: showQuakes },
    { label: `${volcanoCount} Active Volcanoes`, icon: <AlertTriangle size={18} />, color: '#8b5cf6', visible: showVolcanoes },
    { label: `${stormCount} Tropical Storms`, icon: <Wind size={18} />, color: '#06b6d4', visible: showStorms },
    { label: `${fireCount} Wildfire Hotspots`, icon: <Flame size={18} />, color: '#f59e0b', visible: showFires },
    { label: `${floodCount} Flood Warnings`, icon: <Droplets size={18} />, color: '#3b82f6', visible: showFloods }
  ];

  const layerButtons = [
    { key: 'quakes', label: 'Earthquakes', state: showQuakes, setter: setShowQuakes, color: '#f97316' },
    { key: 'volcanoes', label: 'Volcanoes', state: showVolcanoes, setter: setShowVolcanoes, color: '#8b5cf6' },
    { key: 'storms', label: 'Storms', state: showStorms, setter: setShowStorms, color: '#06b6d4' },
    { key: 'fires', label: 'Wildfires', state: showFires, setter: setShowFires, color: '#f59e0b' },
    { key: 'floods', label: 'Floods', state: showFloods, setter: setShowFloods, color: '#3b82f6' }
  ];

  return (
    <div className="min-h-screen w-full bg-slate-950 text-white" style={{overflowY:'auto'}}>
      {/* Header */}
      <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-700 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <Globe2 size={24} className="text-cyan-400" />
          <h2 className="text-lg font-bold text-white">Global Real-Time Hazard Map</h2>
          {lastUpdated && <span className="text-xs text-slate-400 ml-2">Updated: {lastUpdated}</span>}
          <div className="ml-auto flex items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
              placeholder="Search city..."
              className="bg-slate-800 border border-slate-600 rounded px-3 py-1 text-sm text-white w-40 focus:outline-none focus:border-cyan-500"
            />
            <button onClick={handleSearch} className="bg-cyan-600 hover:bg-cyan-500 rounded px-3 py-1 text-sm font-medium transition-colors">Go</button>
            <button onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)} className="bg-slate-700 hover:bg-slate-600 rounded p-1.5 transition-colors" title="Refresh">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        {locationError && <div className="mt-2 text-xs text-amber-400">{locationError}</div>}
        {error && (
          <div className="mt-2 flex items-center gap-2 text-xs text-red-400">
            <span>{error}</span>
            <button onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)} className="underline text-cyan-400 hover:text-cyan-300">Retry</button>
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div className="px-4 py-3 flex flex-wrap gap-2">
        {statCards?.map((card, i) => (
          <div key={i} className="flex items-center gap-2 bg-slate-800/80 rounded-lg px-3 py-2 border border-slate-700" style={{opacity: card.visible ? 1 : 0.4}}>
            <span style={{color: card.color}}>{card.icon}</span>
            <span className="text-sm font-medium">{card.label}</span>
          </div>
        ))}
      </div>

      {/* Layer Toggle Buttons */}
      <div className="px-4 pb-3 flex flex-wrap gap-2">
        <Layers size={18} className="text-slate-400 mt-0.5" />
        {layerButtons?.map((btn) => (
          <button
            key={btn.key}
            onClick={() => toggleLayer(btn.key, btn.setter, btn.state)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${btn.state ? 'border-current' : 'border-slate-600 text-slate-500'}`}
            style={btn.state ? {backgroundColor: btn.color + '22', color: btn.color, borderColor: btn.color} : {}}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Map Container */}
      <div className="px-4 pb-4 relative">
        <div ref={mapCallbackRef} style={{height:'520px', width:'100%', maxHeight:'70vh'}} className="rounded-lg overflow-hidden border border-slate-700" />
        {/* On-map Legend Overlay */}
        <div className="absolute bottom-8 left-8 bg-slate-900/90 rounded-lg px-3 py-2 text-xs space-y-1 border border-slate-700" style={{pointerEvents:'none', zIndex:1000}}>
          <div className="font-semibold text-slate-300 mb-1">Legend</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#f97316'}} /> Shallow EQ (0–30 km)</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#ef4444'}} /> Intermediate EQ (30–100 km)</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#a855f7'}} /> Deep EQ (&gt;100 km)</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#06b6d4'}} /> Tropical Storm</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#f59e0b'}} /> Wildfire</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#3b82f6'}} /> Flood</div>
          <div className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{backgroundColor:'#8b5cf6'}} /> Volcanic Alert</div>
        </div>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60 rounded-lg" style={{zIndex:900}}>
            <div className="text-center">
              <RefreshCw size={24} className="animate-spin text-cyan-400 mx-auto mb-2" />
              <span className="text-sm text-slate-300">Loading Global Map...</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Panels */}
      <div className="px-4 pb-6" style={{display:'flex', flexWrap:'wrap', gap:'1rem'}}>
        {/* Recent Earthquakes Panel */}
        <div className="flex-1 min-w-[280px] bg-slate-800/60 rounded-lg border border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-orange-400 mb-3 flex items-center gap-2"><Activity size={16} /> Recent Earthquakes</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(Array.isArray(seismicData?.earthquakes) ? seismicData.earthquakes : []).slice(0, 10).map((eq: any, i: number) => (
              <button key={i} onClick={() => setSelectedEvent(eq)} className="w-full text-left bg-slate-700/50 rounded px-3 py-2 hover:bg-slate-700 transition-colors">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">M{typeof eq.magnitude === 'number' ? eq.magnitude.toFixed(1) : 'N/A'}</span>
                  <span className="text-xs text-slate-400">{eq.time_str || ''}</span>
                </div>
                <div className="text-xs text-slate-300 truncate">{eq.place || 'Unknown location'}</div>
                <div className="text-xs text-slate-500">Depth: {typeof eq.depth_km === 'number' ? eq.depth_km.toFixed(1) : 'N/A'} km</div>
              </button>
            ))}
            {(!Array.isArray(seismicData?.earthquakes) || seismicData.earthquakes.length === 0) && (
              <div className="text-xs text-slate-500 italic">No recent M2.5+ earthquakes detected.</div>
            )}
          </div>
        </div>

        {/* Active Volcanoes Panel */}
        <div className="flex-1 min-w-[280px] bg-slate-800/60 rounded-lg border border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-violet-400 mb-3 flex items-center gap-2"><AlertTriangle size={16} /> Active Volcanoes</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(Array.isArray(hazardData?.volcanoes) ? hazardData.volcanoes : []).filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').slice(0, 10).map((v: any, i: number) => (
              <button key={i} onClick={() => setSelectedEvent(v)} className="w-full text-left bg-slate-700/50 rounded px-3 py-2 hover:bg-slate-700 transition-colors">
                <div className="text-sm font-medium">{v.name || 'Unnamed'}</div>
                <div className="text-xs text-slate-400">Alert: {v.alert_level} · {v.place || ''}</div>
              </button>
            ))}
            {(!Array.isArray(hazardData?.volcanoes) || hazardData.volcanoes?.filter((v: any) => v.alert_level && v.alert_level !== 'normal' && v.alert_level !== 'background').length === 0) && (
              <div className="text-xs text-slate-500 italic">No active volcanic alerts.</div>
            )}
          </div>
        </div>

        {/* Tropical Storms Panel */}
        <div className="flex-1 min-w-[280px] bg-slate-800/60 rounded-lg border border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-cyan-400 mb-3 flex items-center gap-2"><Wind size={16} /> Active Tropical Storms</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(Array.isArray(hazardData?.storms) ? hazardData.storms : []).slice(0, 10).map((s: any, i: number) => (
              <button key={i} onClick={() => setSelectedEvent(s)} className="w-full text-left bg-slate-700/50 rounded px-3 py-2 hover:bg-slate-700 transition-colors">
                <div className="text-sm font-medium">{s.name || 'Unnamed System'}</div>
                <div className="text-xs text-slate-400">Cat: {s.category || 'N/A'} · Wind: {typeof s.wind_speed_mph === 'number' ? s.wind_speed_mph + ' mph' : 'N/A'}</div>
              </button>
            ))}
            {(!Array.isArray(hazardData?.storms) || hazardData.storms.length === 0) && (
              <div className="text-xs text-slate-500 italic">No active tropical storms worldwide.</div>
            )}
          </div>
        </div>

        {/* Wildfire & Flood Panel */}
        <div className="flex-1 min-w-[280px] bg-slate-800/60 rounded-lg border border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-amber-400 mb-3 flex items-center gap-2"><Flame size={16} /> Wildfires & Floods</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(Array.isArray(hazardData?.fires) ? hazardData.fires : []).slice(0, 5).map((f: any, i: number) => (
              <button key={'f'+i} onClick={() => setSelectedEvent(f)} className="w-full text-left bg-slate-700/50 rounded px-3 py-2 hover:bg-slate-700 transition-colors">
                <div className="text-xs font-medium text-amber-300">🔥 Brightness: {typeof f.brightness === 'number' ? f.brightness.toFixed(1) + 'K' : 'N/A'}</div>
                <div className="text-xs text-slate-400">{f.acq_date || 'N/A'} · Confidence: {f.confidence || 'N/A'}</div>
              </button>
            ))}
            {(Array.isArray(hazardData?.floods) ? hazardData.floods : []).slice(0, 5).map((fl: any, i: number) => (
              <button key={'fl'+i} onClick={() => setSelectedEvent(fl)} className="w-full text-left bg-slate-700/50 rounded px-3 py-2 hover:bg-slate-700 transition-colors">
                <div className="text-xs font-medium text-blue-300">💧 {fl.name || 'Flood Event'}</div>
                <div className="text-xs text-slate-400">Severity: {fl.severity || 'N/A'} · {fl.date || ''}</div>
              </button>
            ))}
            {(!Array.isArray(hazardData?.fires) || hazardData.fires.length === 0) && (!Array.isArray(hazardData?.floods) || hazardData.floods.length === 0) && (
              <div className="text-xs text-slate-500 italic">No active wildfire or flood events.</div>
            )}
          </div>
        </div>
      </div>

      {/* Detail Panel via Portal */}
      {selectedEvent && ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60" onClick={() => setSelectedEvent(null)}>
          <div className="bg-slate-800 border border-slate-600 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-lg font-bold text-white">Event Detail</h3>
              <button onClick={() => setSelectedEvent(null)} className="text-slate-400 hover:text-white transition-colors">✕</button>
            </div>
            <div className="space-y-2 text-sm">
              {selectedEvent.magnitude !== undefined && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Magnitude</span><span className="font-mono text-orange-400">{typeof selectedEvent.magnitude === 'number' ? 'M' + selectedEvent.magnitude.toFixed(1) : 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Depth</span><span className="font-mono">{typeof selectedEvent.depth_km === 'number' ? selectedEvent.depth_km.toFixed(1) + ' km' : 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Location</span><span className="text-right max-w-[200px] truncate">{selectedEvent.place || 'Unknown'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Time (UTC)</span><span className="font-mono text-xs">{selectedEvent.time_str || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Source</span><span>USGS</span></div>
                  <div className="mt-3 text-xs text-slate-300 bg-slate-700/50 rounded p-2">
                    {selectedEvent.depth_km <= 30 ? 'Shallow-focus earthquake — potentially more damaging at the surface.' : selectedEvent.depth_km <= 100 ? 'Intermediate-depth event — energy disperses over a wider area.' : 'Deep-focus earthquake — typically felt over broader regions with less surface intensity.'}
                  </div>
                </>
              )}
              {selectedEvent.alert_level !== undefined && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Name</span><span>{selectedEvent.name || 'Unnamed'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Alert Level</span><span className="font-mono text-violet-400 uppercase">{selectedEvent.alert_level}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Location</span><span>{selectedEvent.place || 'N/A'}</span></div>
                  <div className="mt-3 text-xs text-slate-300 bg-slate-700/50 rounded p-2">Active volcanic alert — monitoring elevated. Threshold crossed: alert level raised above Normal/Background.</div>
                </>
              )}
              {selectedEvent.category !== undefined && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">System</span><span>{selectedEvent.name || 'Unnamed'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Category</span><span className="font-mono text-cyan-400">{selectedEvent.category || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Max Wind</span><span className="font-mono">{typeof selectedEvent.wind_speed_mph === 'number' ? selectedEvent.wind_speed_mph + ' mph' : 'N/A'}</span></div>
                  <div className="mt-3 text-xs text-slate-300 bg-slate-700/50 rounded p-2">Active tropical system — monitor for track changes and intensification.</div>
                </>
              )}
              {selectedEvent.brightness !== undefined && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Type</span><span className="text-amber-400">Wildfire Hotspot</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Brightness</span><span className="font-mono">{typeof selectedEvent.brightness === 'number' ? selectedEvent.brightness.toFixed(1) + 'K K' : 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Acquisition</span><span>{selectedEvent.acq_date || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Confidence</span><span>{selectedEvent.confidence || 'N/A'}</span></div>
                  <div className="mt-3 text-xs text-slate-300 bg-slate-700/50 rounded p-2">NASA FIRMS VIIRS detection — thermal anomaly confirmed by satellite.</div>
                </>
              )}
              {selectedEvent.severity !== undefined && (
                <>
                  <div className="flex justify-between"><span className="text-slate-400">Type</span><span className="text-blue-400">Flood Event</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Name</span><span>{selectedEvent.name || 'N/A'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Severity</span><span className="font-mono text-blue-400">{selectedEvent.severity}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Date</span><span>{selectedEvent.date || 'N/A'}</span></div>
                  <div className="mt-3 text-xs text-slate-300 bg-slate-700/50 rounded p-2">GDACS flood alert — coordinate data from global disaster feed.</div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
export default GlobalrealtimemapLayerTogglesHaz_05;