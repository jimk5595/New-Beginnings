import React, { useCallback, useEffect, useRef, useState } from 'react';



const WeatherLayoutThirdSectionRa_03:  React.FC = () => {
  const [radarData, setRadarData] = useState<{past_frames:any[],nowcast_frames:any[]}>({past_frames:[],nowcast_frames:[]});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [coords, setCoords] = useState<{lat:number,lon:number}|null>(null);
  const [layers, setLayers] = useState({radar:true,clouds:false,temp:false,wind:false,precip:false});
  const [owmKey, setOwmKey] = useState('');
  const [outlook, setOutlook] = useState<any[]>([]);
  const mapRef = React.useRef<any>(null);
  const radarLayerRef = React.useRef<any>(null);
  const overlayRefs = React.useRef<Record<string,any>>({});
  const allFramesRef = React.useRef<any[]>([]);
  const coordsRef = React.useRef<{lat:number,lon:number}>({lat:40.7128,lon:-74.0060});
  const playTimerRef = React.useRef<any>(null);

  const fetchRadar = React.useCallback(async (lat:number, lon:number) => {
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/radar?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error('Radar service unavailable');
      const data = await res.json();
      const past = Array.isArray(data.past_frames) ? data.past_frames : [];
      const nowcast = Array.isArray(data.nowcast_frames) ? data.nowcast_frames : [];
      setRadarData({past_frames:past, nowcast_frames:nowcast});
      allFramesRef.current = [...past, ...nowcast];
      setCurrentIdx(Math.max(0, past.length - 1));
      if (data.owm_api_key) setOwmKey(data.owm_api_key);
      setError(null);
    } catch (e:any) {
      setError(e?.message || 'Radar acquisition failed');
    } finally { setLoading(false); }
    try {
      const omRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability&forecast_hours=6&timezone=auto`);
      if (omRes.ok) {
        const om = await omRes.json();
        const times = om?.hourly?.time ?? [];
        const probs = om?.hourly?.precipitation_probability ?? [];
        setOutlook(times.slice(0,6).map((t:string,i:number)=>({time:new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}),prob:probs[i] ?? 0})));
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    const timeout = setTimeout(() => { setLoading(false); setError(prev => prev ?? 'Location timed out — showing default region.'); fetchRadar(coordsRef.current.lat, coordsRef.current.lon); }, 9000);
    if (!navigator.geolocation) { clearTimeout(timeout); fetchRadar(coordsRef.current.lat, coordsRef.current.lon); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { clearTimeout(timeout); const c = {lat:pos.coords.latitude, lon:pos.coords.longitude}; coordsRef.current = c; setCoords(c); fetchRadar(c.lat, c.lon); },
      () => { clearTimeout(timeout); setError('Location denied — showing default region.'); fetchRadar(coordsRef.current.lat, coordsRef.current.lon); },
      {timeout:8000, maximumAge:30000}
    );
    return () => clearTimeout(timeout);
  }, [fetchRadar]);

  React.useEffect(() => {
    const iv = setInterval(() => { const c = coordsRef.current; fetchRadar(c.lat, c.lon); }, 60000);
    return () => clearInterval(iv);
  }, [fetchRadar]);

  const mapCallbackRef = React.useCallback((node: HTMLDivElement|null) => {
    if (!node || mapRef.current) return;
    const {lat, lon} = coordsRef.current;
    const map = L.map(node, {scrollWheelZoom:true}).setView([lat, lon], 7);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {attribution:'©CartoDB ©OpenStreetMap', maxZoom:18}).addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);
  }, []);

  React.useEffect(() => {
    if (!mapRef.current || !coords) return;
    mapRef.current.setView([coords.lat, coords.lon], mapRef.current.getZoom());
  }, [coords]);

  React.useEffect(() => {
    if (!map) return;
    const frames = allFramesRef.current;
    const frame = frames[currentIdx];
    if (radarLayerRef.current) { map.removeLayer(radarLayerRef.current); radarLayerRef.current = null; }
    if (layers.radar && frame?.path) {
      radarLayerRef.current = L.tileLayer(`https://tilecache.rainviewer.com${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {opacity:0.75, zIndex:300, attribution:'©RainViewer'}).addTo(map);
    }
    const defs: Record<string,string> = {clouds:'clouds_new', temp:'temp_new', wind:'wind_new', precip:'precipitation_new'};
    Object.entries(defs).forEach(([key, layerName]) => {
      const enabled = key === 'clouds' ? layers.clouds : key === 'temp' ? layers.temp : key === 'wind' ? layers.wind : layers.precip;
      if (overlayRefs.current[key]) { map.removeLayer(overlayRefs.current[key]); delete overlayRefs.current[key]; }
      if (enabled && owmKey) {
        overlayRefs.current[key] = L.tileLayer(`https://tile.openweathermap.org/map/${layerName}/{z}/{x}/{y}.png?appid=${owmKey}`, {opacity:0.55, zIndex:250, attribution:'©OpenWeatherMap'}).addTo(map);
      }
    });
  }, [currentIdx, layers, owmKey, radarData]);

  React.useEffect(() => {
    if (playTimerRef.current) clearInterval(playTimerRef.current);
    if (playing) {
      playTimerRef.current = setInterval(() => {
        setCurrentIdx(prev => (prev + 1) % Math.max(1, allFramesRef.current.length));
      }, 400);
    }
    return () => { if (playTimerRef.current) clearInterval(playTimerRef.current); };
  }, [playing]);

  const allFrames = allFramesRef.current;
  const activeFrame = allFrames[currentIdx];
  const isForecast = currentIdx >= radarData.past_frames.length;
  const frameTime = activeFrame?.time ? new Date(activeFrame.time * 1000).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}) : '--:--';
  const toggleLayer = (k:keyof typeof layers) => setLayers(prev => ({...prev, [k]:!prev[k]}));
  const layerDefs: {key:keyof typeof layers, label:string, icon:React.ReactNode}[] = [
    {key:'radar', label:'Radar', icon:<CloudRain size={14}/>},
    {key:'clouds', label:'Clouds', icon:<Cloud size={14}/>},
    {key:'temp', label:'Temperature', icon:<Thermometer size={14}/>},
    {key:'wind', label:'Wind', icon:<Wind size={14}/>},
    {key:'precip', label:'Precipitation', icon:<Droplets size={14}/>},
  ];

  return (
    <div className="w-full bg-slate-900/60 border border-slate-700/50 rounded-2xl p-4 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <Radio size={18} className="text-cyan-400"/>
          <h3 className="text-lg font-semibold text-slate-100">Live Atmospheric Radar</h3>
          {!isForecast && activeFrame && <span className="px-2 py-0.5 text-[10px] font-bold bg-red-500/20 text-red-400 rounded-full animate-pulse">LIVE</span>}
          {isForecast && <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-400 rounded-full">FORECAST</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {layerDefs.map(ld => (
            <button key={ld.key} onClick={() => toggleLayer(ld.key)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border ${layers[ld.key] ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-slate-800/60 text-slate-400 border-slate-700 hover:text-slate-200'}`}>
              {ld.icon}{ld.label}
            </button>
          ))}
        </div>
      </div>
      {error && <div className="mb-2 px-3 py-1.5 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg">{error}</div>}
      <div className="relative rounded-xl overflow-hidden border border-slate-700/50">
        <div ref={mapCallbackRef} style={{height:'480px', width:'100%', maxHeight:'70vh'}}/>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 z-[1000]">
            <div className="flex items-center gap-2 text-slate-300 text-sm"><Loader2 size={18} className="animate-spin"/>Acquiring radar telemetry...</div>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={() => setPlaying(p => !p)} disabled={allFrames.length === 0}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-sm font-semibold transition-colors">
          {playing ? <PauseCircle size={16}/> : <PlayCircle size={16}/>}{playing ? 'Pause' : 'Play'}
        </button>
        <div className="flex-1 min-w-[200px] flex items-center gap-2">
          <span className="text-[10px] font-bold text-slate-500 tracking-wider">PAST</span>
          <input type="range" min={0} max={Math.max(0, allFrames.length - 1)} value={currentIdx}
            onChange={(e) => { setPlaying(false); setCurrentIdx(Number(e.target.value)); }}
            className="flex-1 accent-cyan-500 h-1.5 cursor-pointer"/>
          <span className="text-[10px] font-bold tracking-wider text-slate-500">
            {radarData.nowcast_frames.length > 0 ? 'FUTURE' : 'No forecast data'}
          </span>
        </div>
        <div className="text-right">
          <div className={`text-sm font-mono font-semibold ${isForecast ? 'text-amber-300' : 'text-cyan-300'}`}>{isForecast ? 'Forecast' : 'Observed'}: {frameTime}</div>
          <div className="text-[10px] text-slate-500">Past: {radarData.past_frames.length} frames | Future: {radarData.nowcast_frames.length} frames</div>
        </div>
      </div>
      {outlook.length > 0 && (
        <div className="mt-4 border-t border-slate-700/50 pt-3">
          <div className="flex items-center gap-2 mb-2">
            <BarChart2 size={14} className="text-blue-400"/>
            <span className="text-xs font-semibold text-slate-300">6-Hour Precipitation Outlook (Model Forecast)</span>
          </div>
          <div style={{display:'flex', flexWrap:'wrap', gap:'0.5rem'}}>
            {(Array.isArray(outlook) ? outlook : []).map((o, i) => (
              <div key={i} style={{flex:'1 1 90px', minWidth:'90px'}} className="bg-slate-800/60 border border-slate-700/50 rounded-lg p-2 text-center">
                <div className="text-[10px] text-slate-400">{o.time}</div>
                <div className="text-base font-bold text-blue-300">{Math.round(o.prob)}%</div>
                <div className="mt-1 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full" style={{width:`${Math.min(100, o.prob)}%`}}/>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default WeatherLayoutThirdSectionRa_03;