import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';



const PlanetaryExplorerAndStarMapLayou_02:  React.FC = () => {
  const [coords, setCoords] = useState<{lat:number;lon:number}|null>(null);
  const [locationError, setLocationError] = useState<string|null>(null);
  const [stars, setStars] = useState<any[]>([]);
  const [planets, setPlanets] = useState<any[]>([]);
  const [skyviewImage, setSkyviewImage] = useState<string|null>(null);
  const [skyviewError, setSkyviewError] = useState<string|null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string|null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({x:0,y:0});
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({x:0,y:0,px:0,py:0});
  const [hourOffset, setHourOffset] = useState(0);
  const [survey, setSurvey] = useState('DSS2 Red');
  const [showLines, setShowLines] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [showPlanetLabels, setShowPlanetLabels] = useState(true);
  const [showDeepSky, setShowDeepSky] = useState(true);
  const [iss, setIss] = useState<{lat:number;lon:number}|null>(null);
  const canvasRef = useRef<HTMLCanvasElement|null>(null);
  const skyImgRef = useRef<HTMLImageElement|null>(null);
  const issMapRef = useRef<any>(null);
  const issMarkerRef = useRef<any>(null);
  const issNodeRef = useRef<HTMLDivElement|null>(null);
  const svTimer = useRef<any>(null);

  const CONSTELLATIONS: Record<string,{stars:[number,number][];lines:[number,number][]}> = {
    Orion:{stars:[[5.92,7.4],[5.24,-8.2],[5.42,6.3],[5.68,-1.9],[5.60,-1.2],[5.53,0.3]],lines:[[0,2],[2,5],[5,3],[3,1],[5,4],[4,3],[0,4]]},
    'Ursa Major':{stars:[[11.06,61.8],[11.03,56.4],[11.9,53.7],[12.26,57.0],[12.9,55.96],[13.4,54.9],[13.79,49.3]],lines:[[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,6]]},
    Cassiopeia:{stars:[[0.67,56.5],[0.15,59.1],[0.95,60.7],[1.43,60.2],[1.91,63.7]],lines:[[1,0],[0,2],[2,3],[3,4]]}
  };
  const DEEP_SKY = [
    {name:'M42 Orion Nebula',ra:5.59,dec:-5.39,type:'Nebula'},
    {name:'M31 Andromeda',ra:0.71,dec:41.27,type:'Galaxy'},
    {name:'M45 Pleiades',ra:3.79,dec:24.12,type:'Cluster'},
    {name:'M13 Hercules Cluster',ra:16.69,dec:36.46,type:'Cluster'},
    {name:'M57 Ring Nebula',ra:18.89,dec:33.03,type:'Nebula'}
  ];

  useEffect(() => {
    if (!navigator.geolocation) { setLocationError('Geolocation not supported — showing default sky.'); setCoords({lat:40.7128,lon:-74.006}); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({lat:pos.coords.latitude,lon:pos.coords.longitude}),
      () => { setLocationError('📍 Location access denied — showing default sky orientation.'); setCoords({lat:40.7128,lon:-74.006}); },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  const lstDeg = useCallback((lon:number, offsetH:number) => {
    const now = new Date(Date.now() + offsetH*3600000);
    const jd = now.getTime()/86400000 + 2440587.5;
    const d = jd - 2451545.0;
    let gmst = 280.46061837 + 360.98564736629*d;
    gmst = ((gmst % 360)+360)%360;
    return ((gmst + lon)%360+360)%360;
  }, []);

  const fetchData = useCallback(async (lat:number, lon:number, offsetH:number, surv:string) => {
    setLoading(true); setFetchError(null);
    const timeout = setTimeout(() => { setLoading(false); setFetchError('Sky data request timed out.'); }, 10000);
    try {
      const ra = lstDeg(lon, offsetH);
      const dec = lat;
      const base = '/api/weather_and_planetary_intelligence';
      const [sRes, pRes, svRes] = await Promise.all([
        fetch(`${base}/astronomy/stars`).catch(() => null),
        fetch(`${base}/astronomy/planets?lat=${lat}&lon=${lon}`).catch(() => null),
        fetch(`${base}/astronomy/skyview?ra=${ra.toFixed(3)}&dec=${dec.toFixed(3)}&fov=${(60/zoom).toFixed(2)}&survey=${encodeURIComponent(surv)}`).catch(() => null)
      ]);
      if (sRes && sRes.ok) { const sd = await sRes.json(); setStars(Array.isArray(sd) ? sd : (Array.isArray(sd.stars) ? sd.stars : [])); } else setStars([]);
      if (pRes && pRes.ok) { const pd = await pRes.json(); setPlanets(Array.isArray(pd) ? pd : (Array.isArray(pd.planets) ? pd.planets : [])); } else setPlanets([]);
      if (svRes && svRes.ok) {
        const svd = await svRes.json();
        if (svd.image_url) { setSkyviewImage(svd.image_url); setSkyviewError(null); }
        else { setSkyviewImage(null); setSkyviewError('Deep sky imagery temporarily unavailable'); }
      } else { setSkyviewImage(null); setSkyviewError('NASA SkyView unreachable — showing star chart only'); }
    } catch (e:any) {
      setFetchError(e?.message || 'Failed to acquire sky data.');
    } finally { clearTimeout(timeout); setLoading(false); }
  }, [lstDeg, zoom]);

  useEffect(() => { if (coords) fetchData(coords.lat, coords.lon, hourOffset, survey); }, [coords, hourOffset, survey, fetchData]);

  useEffect(() => {
    if (!skyviewImage) { skyImgRef.current = null; return; }
    const img = new Image();
    img.onload = () => { skyImgRef.current = img; draw(); };
    img.onerror = () => { skyImgRef.current = null; setSkyviewError('Sky image failed to decode'); draw(); };
    img.src = skyviewImage;
  }, [skyviewImage]);

  useEffect(() => {
    const load = async () => {
      try {
        const r = await fetch('http://api.open-notify.org/iss-now.json');
        if (r.ok) { const j = await r.json(); setIss({lat:parseFloat(j.iss_position.latitude),lon:parseFloat(j.iss_position.longitude)}); }
      } catch {}
    };
    load();
    const iv = setInterval(load, 5000);
    return () => clearInterval(iv);
  }, []);

  const issCallbackRef = useCallback((node: HTMLDivElement|null) => {
    issNodeRef.current = node;
    if (!node || issMapRef.current) return;
    const map = L.map(node, { zoomControl:false, scrollWheelZoom:false, attributionControl:false }).setView([20,0], 1);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom:6 }).addTo(map);
    setTimeout(() => map.invalidateSize(), 150);
    issMapRef.current = map;
  }, []);

  useEffect(() => {
    if (!issMapRef.current || !iss) return;
    if (issMarkerRef.current) issMapRef.current.removeLayer(issMarkerRef.current);
    const icon = L.divIcon({ html:'<div style="font-size:18px;line-height:1">🛰️</div>', className:'', iconSize:[20,20] });
    issMarkerRef.current = L.marker([iss.lat, iss.lon], { icon, interactive:false }).addTo(issMapRef.current);
    issMapRef.current.setView([iss.lat, iss.lon], issMapRef.current.getZoom());
  }, [iss]);

  const project = useCallback((raH:number, dec:number, w:number, h:number) => {
    const x = ((raH/24)*w + pan.x)*zoom;
    const y = (((90-dec)/180)*h + pan.y)*zoom;
    return {x,y};
  }, [pan, zoom]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const grad = ctx.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#050814'); grad.addColorStop(1,'#0b1226');
    ctx.fillStyle = grad; ctx.fillRect(0,0,w,h);
    if (skyImgRef.current) { try { ctx.globalAlpha = 0.85; ctx.drawImage(skyImgRef.current, 0, 0, w, h); ctx.globalAlpha = 1; } catch {} }
    (Array.isArray(stars)?stars:[]).forEach((s:any) => {
      const {x,y} = project(ra/15, dec, w, h);
      if (x<-10||x>w+10||y<-10||y>h+10) return;
      const ci = typeof s.color_index==='number'?s.color_index:0.8;
      ctx.fillStyle = ci<0.5?'#cce0ff':ci<=1.2?'#fff5e0':'#ffaa55';
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    });
    if (showLines || showNames) {
      Object.entries(CONSTELLATIONS).forEach(([name,c]) => {
        const pts = c.stars.map(([ra,dec]) => project(ra,dec,w,h));
        if (showLines) {
          ctx.strokeStyle = 'rgba(96,165,250,0.55)'; ctx.lineWidth = 1;
          c.lines.forEach(([a,b]) => { ctx.beginPath(); ctx.moveTo(pts[a].x,pts[a].y); ctx.lineTo(pts[b].x,pts[b].y); ctx.stroke(); });
          pts.forEach(p => { ctx.fillStyle='#dbeafe'; ctx.beginPath(); ctx.arc(p.x,p.y,2.2,0,Math.PI*2); ctx.fill(); });
        }
        if (showNames) {
          const cx = pts.reduce((s,p)=>s+p.x,0)/pts.length, cy = pts.reduce((s,p)=>s+p.y,0)/pts.length;
          ctx.fillStyle='rgba(147,197,253,0.9)'; ctx.font='11px sans-serif'; ctx.textAlign='center';
          ctx.fillText(name.toUpperCase(), cx, cy-8);
        }
      });
    }
    if (showDeepSky) {
      DEEP_SKY.forEach(d => {
        const {x,y} = project(d.ra,d.dec,w,h);
        if (x<-20||x>w+20||y<-20||y>h+20) return;
        ctx.strokeStyle='#f0abfc'; ctx.lineWidth=1;
        ctx.beginPath(); ctx.arc(x,y,6,0,Math.PI*2); ctx.stroke();
        ctx.fillStyle='#f5d0fe'; ctx.font='9px sans-serif'; ctx.textAlign='left';
        ctx.fillText(d.name, x+9, y+3);
      });
    }
    const planetColors: Record<string,string> = {Mercury:'#a8a29e',Venus:'#fde68a',Mars:'#f87171',Jupiter:'#fbbf24',Saturn:'#fcd34d',Uranus:'#67e8f9',Neptune:'#60a5fa'};
    (Array.isArray(planets)?planets:[]).forEach((p:any) => {
      const raH = ra>24?ra/15:ra;
      const {x,y} = project(raH,dec,w,h);
      if (x<-20||x>w+20||y<-20||y>h+20) return;
      const mag = typeof p.magnitude==='number'?p.magnitude:1;
      ctx.fillStyle = planetColors[p.name]||'#facc15';
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(x,y,r+3,0,Math.PI*2); ctx.stroke();
      if (showPlanetLabels) { ctx.fillStyle='#fef9c3'; ctx.font='bold 11px sans-serif'; ctx.textAlign='left'; ctx.fillText(`${p.symbol||''} ${p.name}`, x+r+6, y+4); }
    });
    ctx.fillStyle='rgba(148,163,184,0.8)'; ctx.font='10px monospace'; ctx.textAlign='left';
    ctx.fillText(`STARS: ${stars.length}  PLANETS: ${planets.length}  ZOOM: ${zoom.toFixed(2)}x`, 10, h-10);
  }, [stars, planets, zoom, pan, showLines, showNames, showPlanetLabels, showDeepSky, project]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); e.stopPropagation();
      setZoom(z => Math.max(0.3, Math.min(4, z*(e.deltaY<0?1.1:0.9))));
    };
    canvas.addEventListener('wheel', onWheel, { passive:false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (!coords) return;
    if (svTimer.current) clearTimeout(svTimer.current);
    svTimer.current = setTimeout(() => {
      fetch(`/api/weather_and_planetary_intelligence/astronomy/skyview?ra=${ra.toFixed(3)}&dec=${coords.lat.toFixed(3)}&fov=${(60/zoom).toFixed(2)}&survey=${encodeURIComponent(survey)}`)
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d?.image_url) { setSkyviewImage(d.image_url); setSkyviewError(null); } else { setSkyviewImage(null); setSkyviewError('Deep sky imagery temporarily unavailable'); } })
        .catch(() => { setSkyviewImage(null); setSkyviewError('NASA SkyView unreachable'); });
    }, 500);
    return () => { if (svTimer.current) clearTimeout(svTimer.current); };
  }, [pan, zoom, coords, hourOffset, survey, lstDeg]);

  const onMouseDown = (e: React.MouseEvent) => { setDragging(true); dragStart.current = {x:e.clientX,y:e.clientY,px:pan.x,py:pan.y}; };
  const onMouseMove = (e: React.MouseEvent) => { if (!dragging) return; setPan({x:dragStart.current.px+(e.clientX-dragStart.current.x)/zoom, y:dragStart.current.py+(e.clientY-dragStart.current.y)/zoom}); };
  const stopDrag = () => setDragging(false);

  const timeLabel = useMemo(() => {
    return d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'});
  }, [hourOffset]);

  const Toggle = ({label,on,set}:{label:string;on:boolean;set:(v:boolean)=>void}) => (
    <button onClick={() => set(!on)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${on?'bg-blue-600/30 border-blue-500 text-blue-200':'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500'}`}>
      {on?'✓ ':''}{label}
    </button>
  );

  return (
    <div className="w-full min-h-screen bg-slate-950 text-slate-200 p-4 md:p-6" style={{overflowY:'auto'}}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2"><Sparkles size={20} className="text-indigo-400" /> Planetary Explorer & Star Map</h2>
          <p className="text-xs text-slate-400 mt-1">Live sky over {coords?`${coords.lat.toFixed(2)}°, ${coords.lon.toFixed(2)}°`:'…'} · NASA SkyView {survey} · {timeLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={survey} onChange={e=>setSurvey(e.target.value)} className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200">
            <option>DSS2 Red</option><option>DSS2 Blue</option><option>2MASS-K</option><option>RASS-Int</option>
          </select>
          <button onClick={()=>{setZoom(1);setPan({x:0,y:0});}} className="px-3 py-1.5 rounded-lg text-xs bg-slate-800 border border-slate-700 hover:border-slate-500 flex items-center gap-1"><RefreshCw size={12}/> Reset View</button>
        </div>
      </div>
      {locationError && <div className="mb-3 text-xs text-amber-300 bg-amber-900/20 border border-amber-700/40 rounded-lg px-3 py-2">{locationError}</div>}
      {fetchError && (
        <div className="mb-3 text-xs text-red-300 bg-red-900/20 border border-red-700/40 rounded-lg px-3 py-2 flex items-center justify-between">
          <span>{fetchError}</span>
          <button onClick={()=>coords&&fetchData(coords.lat,coords.lon,hourOffset,survey)} className="ml-3 px-2 py-1 bg-red-800/40 rounded border border-red-600/50 hover:bg-red-700/40">Retry</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2 mb-3">
        <Toggle label="Constellation Lines" on={showLines} set={setShowLines} />
        <Toggle label="Constellation Names" on={showNames} set={setShowNames} />
        <Toggle label="Planet Labels" on={showPlanetLabels} set={setShowPlanetLabels} />
        <Toggle label="Deep Sky Objects" on={showDeepSky} set={setShowDeepSky} />
      </div>
      <div className="relative rounded-xl overflow-hidden border border-slate-800 mb-3" style={{height:'500px', maxHeight:'70vh', width:'100%'}}>
        <canvas ref={canvasRef} width={1200} height={500} className="w-full h-full cursor-grab active:cursor-grabbing" style={{display:'block'}}
          onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={stopDrag} onMouseLeave={stopDrag} />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
            <div className="flex items-center gap-2 text-sm text-slate-300"><Loader2 size={18} className="animate-spin text-indigo-400"/> Acquiring Deep Sky Imagery...</div>
          </div>
        )}
        {!loading && !skyviewImage && (
          <div className="absolute bottom-4 left-4 text-xs text-slate-400 bg-slate-900/80 px-2 py-1 rounded border border-slate-700">
            {skyviewError || 'Deep sky imagery unavailable'} — showing star chart only
          </div>
        )}
        <div className="absolute top-3 right-3 flex flex-col gap-1">
          <button onClick={()=>setZoom(z=>Math.min(4,z*1.2))} className="w-8 h-8 rounded bg-slate-800/90 border border-slate-600 text-slate-200 hover:bg-slate-700 flex items-center justify-center"><Plus size={14}/></button>
          <button onClick={()=>setZoom(z=>Math.max(0.3,z/1.2))} className="w-8 h-8 rounded bg-slate-800/90 border border-slate-600 text-slate-200 hover:bg-slate-700 flex items-center justify-center"><Minus size={14}/></button>
        </div>
      </div>
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300 flex items-center gap-1"><Clock size={13} className="text-indigo-400"/> Time Travel — advance through the night</span>
          <span className="text-xs text-indigo-300 font-mono">{hourOffset===0?'Now':`+${hourOffset}h`} · {timeLabel}</span>
        </div>
        <input type="range" min={0} max={12} step={1} value={hourOffset} onChange={e=>setHourOffset(parseInt(e.target.value))} className="w-full accent-indigo-500" />
        <div className="flex justify-between text-[10px] text-slate-500 mt-1"><span>Now</span><span>+3h</span><span>+6h</span><span>+9h</span><span>+12h</span></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2"><Globe2 size={15} className="text-amber-400"/> Solar System Positions — Live</h3>
          {(Array.isArray(planets)?planets:[]).length===0 ? (
            <p className="text-xs text-slate-500">{loading?'Computing ephemerides…':'Planet ephemeris data unavailable.'}</p>
          ) : (
            <div className="space-y-2">
              {(Array.isArray(planets)?planets:[]).map((p:any,i:number)=>(
                <div key={p.name||i} className="flex items-center justify-between bg-slate-800/50 rounded-lg px-3 py-2 text-xs">
                  <span className="font-medium text-slate-200">{p.symbol||'●'} {p.name}</span>
                  <span className="text-slate-400 font-mono">RA {(typeof p.ra==='number'?(p.ra>24?p.ra/15:p.ra):0).toFixed(2)}h · Dec {typeof p.dec==='number'?p.dec.toFixed(1):'--'}°</span>
                  <span className="text-amber-300">mag {typeof p.magnitude==='number'?p.magnitude.toFixed(1):'N/A'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2"><Navigation2 size={15} className="text-cyan-400"/> ISS Live Track</h3>
          <div ref={issCallbackRef} style={{height:'220px', width:'100%', borderRadius:'0.5rem', overflow:'hidden'}} />
          <p className="text-xs text-slate-400 mt-2 font-mono">
            {iss?`ISS · lat ${iss.lat.toFixed(3)}°, lon ${iss.lon.toFixed(3)}° · refresh 5s`:'Acquiring ISS telemetry…'}
          </p>
        </div>
      </div>
    </div>
  );
};
export default PlanetaryExplorerAndStarMapLayou_02;