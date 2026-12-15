import React, { useCallback, useEffect, useRef, useState } from 'react';



const PlanetaryExplorerAndStarMapLayou_04:  React.FC = () => {
  const [iss, setIss] = useState<any>(null);
  const [crew, setCrew] = useState<any[]>([]);
  const [passInfo, setPassInfo] = useState<any>(null);
  const [userLoc, setUserLoc] = useState<{lat:number;lon:number}|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [lastUpdate, setLastUpdate] = useState<string>('');
  const mapRef = React.useRef<any>(null);
  const markerRef = React.useRef<any>(null);
  const trailRef = React.useRef<any>(null);
  const mapNodeRef = React.useRef<HTMLDivElement|null>(null);
  const trailCoords = React.useRef<[number,number][]>([]);

  const fetchISS = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/iss');
      if (res.ok) {
        const d = await res.json();
        setIss(d);
        setLastUpdate(new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));
        setError(null);
      } else { setError('ISS telemetry unavailable'); }
    } catch(e:any) { setError('ISS feed offline — retrying...'); }
    finally { setLoading(false); }
  }, []);

  const fetchCrew = React.useCallback(async () => {
    try {
      if (res.ok) { const d = await res.json(); setCrew(Array.isArray(d.people) ? d.people : Array.isArray(d.crew) ? d.crew : []); }
    } catch {}
  }, []);

  const fetchPass = React.useCallback(async (lat:number, lon:number) => {
    try {
      if (res.ok) { const d = await res.json(); setPassInfo(d); }
    } catch {}
  }, []);

  React.useEffect(() => {
    fetchISS(); fetchCrew();
    const iv = setInterval(fetchISS, 5000);
    return () => clearInterval(iv);
  }, [fetchISS, fetchCrew]);

  React.useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => { const loc = {lat:pos.coords.latitude,lon:pos.coords.longitude}; setUserLoc(loc); fetchPass(loc.lat,loc.lon); },
      () => {},
      {timeout:8000,maximumAge:30000}
    );
  }, [fetchPass]);

  const mapCallbackRef = React.useCallback((node: HTMLDivElement|null) => {
    if (!node || mapRef.current) return;
    mapNodeRef.current = node;
    const map = L.map(node, {zoomControl:false, scrollWheelZoom:false, attributionControl:false}).setView([20,0],2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{maxZoom:6,minZoom:1}).addTo(map);
    map.setMaxBounds([[-85,-180],[85,180]]);
    trailRef.current = L.polyline([], {color:'#f59e0b',weight:2,opacity:0.6,dashArray:'6 4'}).addTo(map);
    setTimeout(()=>map.invalidateSize(),150);
    mapRef.current = map;
  }, []);

  React.useEffect(() => {
    if (!mapRef.current || !iss) return;
    const lat = typeof iss.latitude === 'number' ? iss.latitude : typeof iss.lat === 'number' ? iss.lat : null;
    const lon = typeof iss.longitude === 'number' ? iss.longitude : typeof iss.lon === 'number' ? iss.lon : null;
    if (lat === null || lon === null) return;
    const pos:[number,number] = [lat,lon];
    trailCoords.current.push(pos);
    if (trailCoords.current.length > 90) trailCoords.current.shift();
    if (trailRef.current) trailRef.current.setLatLngs(trailCoords.current);
    if (!markerRef.current) {
      const icon = L.divIcon({html:'<div style="font-size:22px;line-height:1;text-shadow:0 0 8px #f59e0b;">🛰️</div>',className:'',iconSize:[24,24],iconAnchor:[12,12]});
      markerRef.current = L.marker(pos,{icon,interactive:false}).addTo(mapRef.current);
    } else { markerRef.current.setLatLng(pos); }
    mapRef.current.panTo(pos,{animate:true,duration:1});
  }, [iss]);

  const issLat = iss ? (typeof iss.latitude==='number'?iss.latitude:typeof iss.lat==='number'?iss.lat:null) : null;
  const issLon = iss ? (typeof iss.longitude==='number'?iss.longitude:typeof iss.lon==='number'?iss.lon:null) : null;
  const altitude = iss?.altitude_km ?? iss?.altitude ?? null;
  const velocity = iss?.velocity_kmh ?? iss?.velocity ?? iss?.speed_kmh ?? null;
  const visibility = iss?.visibility ?? iss?.footprint ?? null;
  const nextPass = passInfo?.next_pass ?? passInfo?.passes?.[0] ?? null;

  return (
    <div className="w-full rounded-xl border border-slate-700/60 bg-slate-900/80 backdrop-blur-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
        <div className="flex items-center gap-2">
          <span className="text-lg">🛰️</span>
          <h3 className="text-sm font-semibold text-slate-200 tracking-wide uppercase">ISS Live Tracker</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-block w-2 h-2 rounded-full ${iss?'bg-emerald-400 animate-pulse':'bg-red-400'}`}/>
          <span className="text-xs text-slate-400">{lastUpdate||'Connecting...'}</span>
        </div>
      </div>

      {loading && !iss && (
        <div className="flex items-center justify-center py-12 text-slate-400 text-sm">
          <svg className="animate-spin h-5 w-5 mr-2 text-amber-400" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/></svg>
          Acquiring ISS telemetry...
        </div>
      )}

      {error && !iss && (
        <div className="px-4 py-3 text-xs text-amber-400 bg-amber-900/20 border-b border-amber-700/30">{error}</div>
      )}

      <div ref={mapCallbackRef} style={{height:'260px',width:'100%',maxHeight:'70vh'}} className="relative"/>

      {iss && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-700/40">
          <div className="bg-slate-900 px-3 py-2.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">Latitude</div>
            <div className="text-sm font-mono text-amber-300">{issLat!==null?(typeof issLat==='number'?issLat.toFixed(4):'--'):'--'}°</div>
          </div>
          <div className="bg-slate-900 px-3 py-2.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">Longitude</div>
            <div className="text-sm font-mono text-amber-300">{issLon!==null?(typeof issLon==='number'?issLon.toFixed(4):'--'):'--'}°</div>
          </div>
          <div className="bg-slate-900 px-3 py-2.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">Altitude</div>
            <div className="text-sm font-mono text-cyan-300">{typeof altitude==='number'?altitude.toFixed(1):'--'} km</div>
          </div>
          <div className="bg-slate-900 px-3 py-2.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">Speed</div>
            <div className="text-sm font-mono text-cyan-300">{typeof velocity==='number'?Math.round(velocity).toLocaleString():'--'} km/h</div>
          </div>
        </div>
      )}

      {(nextPass || visibility) && (
        <div className="px-4 py-3 border-t border-slate-700/50 space-y-1.5">
          {nextPass && (
            <div className="flex items-start gap-2">
              <span className="text-xs mt-0.5">👁️</span>
              <div>
                <div className="text-xs font-medium text-slate-300">Next Visible Pass{userLoc?' (Your Location)':''}</div>
                <div className="text-xs text-slate-400">
                  {typeof nextPass==='object'?(
                    <>
                      {nextPass.risetime ? new Date(typeof nextPass.risetime==='number'?nextPass.risetime*1000:nextPass.risetime).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):nextPass.time||'Calculating...'}
                      {nextPass.duration ? ` · Duration: ${Math.round(nextPass.duration/60)} min` : ''}
                      {nextPass.max_elevation ? ` · Max elevation: ${nextPass.max_elevation}°` : ''}
                    </>
                  ) : String(nextPass)}
                </div>
              </div>
            </div>
          )}
          {visibility && (
            <div className="text-xs text-slate-500">Visibility: {typeof visibility==='string'?visibility:visibility+' km footprint'}</div>
          )}
        </div>
      )}

      {crew.length > 0 && (
        <div className="px-4 py-3 border-t border-slate-700/50">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Current Crew ({crew.length})</div>
          <div className="flex flex-wrap gap-1.5">
            {(Array.isArray(crew)?crew:[]).map((p:any,i:number)=>(
              <span key={i} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 border border-slate-700/60 text-xs text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"/>
                {typeof p==='string'?p:p.name||'Unknown'}
                {p.craft && <span className="text-slate-500 ml-0.5">({p.craft})</span>}
              </span>
            ))}
          </div>
        </div>
      )}

      {!loading && !iss && !error && (
        <div className="px-4 py-6 text-center text-sm text-slate-500">No ISS telemetry received. Check backend connection.</div>
      )}
    </div>
  );
};
export default PlanetaryExplorerAndStarMapLayou_04;