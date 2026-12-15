import React, { useCallback, useEffect, useRef, useState } from 'react';



const OceanicIntelligenceLayoutCenterO_02:  React.FC = () => {
  const [region, setRegion] = useState<{name:string;lat:number;lon:number}>({name:'North Atlantic',lat:40.0,lon:-40.0});
  const [oData, setOData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string|null>(null);
  const [showSST, setShowSST] = useState<boolean>(true);
  const [showCurrents, setShowCurrents] = useState<boolean>(true);
  const [showWaves, setShowWaves] = useState<boolean>(false);
  const [showWarnings, setShowWarnings] = useState<boolean>(true);
  const [tick, setTick] = useState<number>(0);
  const mapRef = React.useRef<any>(null);
  const sstLayerRef = React.useRef<any>(null);
  const waveLayerRef = React.useRef<any>(null);
  const currentLayerRef = React.useRef<any>(null);
  const warnLayerRef = React.useRef<any>(null);
  const legendRef = React.useRef<any>(null);

  const REGIONS = [
    {name:'North Atlantic',lat:40.0,lon:-40.0},
    {name:'Gulf Stream',lat:35.0,lon:-65.0},
    {name:'Equatorial Pacific',lat:0.0,lon:-150.0},
    {name:'South Atlantic',lat:-30.0,lon:-20.0},
    {name:'Indian Ocean',lat:-20.0,lon:75.0},
    {name:'North Pacific',lat:40.0,lon:160.0},
    {name:'Southern Ocean',lat:-55.0,lon:140.0},
    {name:'Mediterranean',lat:36.0,lon:18.0}
  ];

  const fetchOcean = React.useCallback(async (lat:number, lon:number) => {
    setLoading(true);
    setError(null);
    const guard = setTimeout(() => { setLoading(false); }, 10000);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/ocean/current?lat=${lat}&lon=${lon}`);
      if (!res.ok) {
        setError(`Live marine data temporarily unavailable (${res.status}).`);
        setOData({});
      } else {
        const json = await res.json();
        setOData(json && typeof json === 'object' ? json : {});
      }
    } catch (e:any) {
      setError('Marine telemetry unreachable — retry below.');
      setOData({});
    } finally {
      clearTimeout(guard);
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchOcean(region.lat, region.lon); }, [region, fetchOcean]);

  useEffect(() => {
    const id = setInterval(() => setTick(t => (t + 1) % 1000), 900);
    return () => clearInterval(id);
  }, []);

  const mapCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const Lg = (window as any).L;
    if (!Lg) return;
    const map = Lg.map(node, { center:[region.lat, region.lon], zoom:4, minZoom:2, maxZoom:8, worldCopyJump:true, zoomControl:true });
    Lg.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution:'©CartoDB ©OpenStreetMap', zIndex:100, opacity:1.0 }).addTo(map);
    Lg.tileLayer('https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png', { attribution:'', zIndex:500, opacity:1.0 }).addTo(map);
    map.setMaxBounds([[-85,-Infinity],[85,Infinity]]);
    currentLayerRef.current = Lg.layerGroup().addTo(map);
    waveLayerRef.current = Lg.layerGroup().addTo(map);
    warnLayerRef.current = Lg.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    if (mapRef.current) mapRef.current.setView([region.lat, region.lon], mapRef.current.getZoom());
  }, [region]);

  useEffect(() => {
    if (!Lg || !map || !oData) return;
    const key = oData.owm_api_key;
    if (sstLayerRef.current) { map.removeLayer(sstLayerRef.current); sstLayerRef.current = null; }
    if (legendRef.current) { map.removeControl(legendRef.current); legendRef.current = null; }
    if (showSST && key) {
      sstLayerRef.current = Lg.tileLayer(`https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${key}`, { opacity:0.65, zIndex:200, attribution:'©OpenWeatherMap' }).addTo(map);
      const ctrl = Lg.control({ position:'bottomright' });
      ctrl.onAdd = () => {
        const d = Lg.DomUtil.create('div');
        d.style.cssText = 'background:rgba(2,6,23,.88);padding:8px 10px;border-radius:8px;border:1px solid #1e293b;color:#cbd5e1;font:11px system-ui;pointer-events:none';
        d.innerHTML = '<div style="font-weight:600;margin-bottom:5px">Sea Surface Temp</div>' +
          '<div style="display:flex;height:9px;width:150px;border-radius:3px;background:linear-gradient(90deg,#3b82f6,#22d3ee,#4ade80,#facc15,#f97316,#ef4444)"></div>' +
          '<div style="display:flex;justify-content:space-between;margin-top:3px"><span>32°F</span><span>59°F</span><span>86°F</span></div>';
        return d;
      };
      ctrl.addTo(map);
      legendRef.current = ctrl;
    }
  }, [oData, showSST]);

  useEffect(() => {
    if (!Lg || !map || !currentLayerRef.current) return;
    currentLayerRef.current.clearLayers();
    if (!showCurrents) return;
    const vectors = Array.isArray(oData?.current_vectors) ? oData.current_vectors : [];
    vectors.forEach((v:any) => {
      if (typeof v?.lat !== 'number' || typeof v?.lon !== 'number') return;
      const spd = typeof v.speed_kt === 'number' ? v.speed_kt : 0;
      const dir = typeof v.direction_deg === 'number' ? v.direction_deg : 0;
      const len = Math.max(0.8, Math.min(6, spd * 2.2));
      const rad = (dir - 90) * Math.PI / 180;
      const endLat = v.lat + Math.sin(-rad) * len;
      const endLon = v.lon + Math.cos(rad) * len;
      const dashOffset = String(-(tick % 20));
      Lg.polyline([[v.lat, v.lon],[endLat, endLon]], { color:'#22d3ee', weight:2.5, opacity:0.9, dashArray:'6 6', dashOffset }).addTo(currentLayerRef.current);
      const head = Lg.divIcon({ className:'', html:`<div style="transform:rotate(${dir}deg);color:#22d3ee;font-size:${Math.max(12,Math.min(24,12+spd*4))}px;line-height:1;text-shadow:0 0 6px #0891b2">▲</div>`, iconSize:[18,18], iconAnchor:[9,9] });
      Lg.marker([endLat, endLon], { icon:head, interactive:false }).addTo(currentLayerRef.current);
      const compass = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(dir/22.5)%16];
      Lg.circleMarker([v.lat, v.lon], { radius:4, color:'#0e7490', fillColor:'#22d3ee', fillOpacity:0.8, weight:1 })
        .bindPopup(`<b>Surface Current</b><br/>${spd.toFixed(2)} kt @ ${String(Math.round(dir)).padStart(3,'0')}° (${compass})<br/>${v.lat.toFixed(1)}, ${v.lon.toFixed(1)}`)
        .addTo(currentLayerRef.current);
    });
  }, [oData, showCurrents, tick]);

  useEffect(() => {
    if (!Lg || !waveLayerRef.current) return;
    waveLayerRef.current.clearLayers();
    if (!showWaves || !oData) return;
    const wh = typeof oData.wave_height === 'number' ? oData.wave_height : null;
    if (wh === null) return;
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const la = region.lat + i * 4, lo = region.lon + j * 5;
        const h = Math.max(0.1, wh * (1 + (i + j) * 0.06));
        Lg.circleMarker([la, lo], { radius: Math.max(4, Math.min(18, h * 4)), color:'#a78bfa', fillColor:'#8b5cf6', fillOpacity:0.25, weight:1 })
          .bindPopup(`<b>Significant Wave Height</b><br/>${(h*3.28084).toFixed(1)} ft (${h.toFixed(2)} m)<br/>Period ${typeof oData.wave_period==='number'?oData.wave_period.toFixed(1):'--'} s`)
          .addTo(waveLayerRef.current);
      }
    }
  }, [oData, showWaves, region]);

  useEffect(() => {
    if (!Lg || !warnLayerRef.current) return;
    warnLayerRef.current.clearLayers();
    if (!showWarnings || !oData) return;
    const warns = Array.isArray(oData.marine_warnings) ? oData.marine_warnings : [];
    warns.forEach((w:any) => {
      if (typeof w?.lat !== 'number' || typeof w?.lon !== 'number') return;
      Lg.circle([w.lat, w.lon], { radius:60000, color:'#f97316', fillColor:'#f97316', fillOpacity:0.22, weight:2 })
        .bindPopup(`<b>${w.event || 'Marine Warning'}</b><br/>${w.severity || 'Advisory'}<br/>${w.headline || ''}`)
        .addTo(warnLayerRef.current);
    });
  }, [oData, showWarnings]);

  const num = (v:any, d:number=1) => (typeof v === 'number' ? v.toFixed(d) : '--');
  const warnings = Array.isArray(oData?.marine_warnings) ? oData.marine_warnings : [];
  const forecast = Array.isArray(oData?.daily_forecast) ? oData.daily_forecast : [];

  const LayerBtn = ({on, label, onClick, color}:{on:boolean;label:string;onClick:()=>void;color:string}) => (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${on ? 'text-slate-900' : 'text-slate-300 bg-slate-800/70 border-slate-700 hover:border-slate-500'}`}
      style={on ? { background: color, borderColor: color } : undefined}>
      {label} {on ? 'ON' : 'OFF'}
    </button>
  );

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-950 text-slate-200" style={{ overflowY:'auto' }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-cyan-300 tracking-wide">Ocean Map — Live Marine Intelligence</h2>
          <p className="text-xs text-slate-400">{region.name} · {region.lat.toFixed(1)}°, {region.lon.toFixed(1)}° · SST, currents, waves &amp; warnings</p>
        </div>
        <select value={region.name} onChange={(e) => { const r = REGIONS.find(x => x.name === e.target.value); if (r) setRegion(r); }}
          className="bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500">
          {REGIONS.map(r => <option key={r.name} value={r.name}>{r.name}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        <LayerBtn on={showSST} label="SST Gradient" color="#22d3ee" onClick={() => setShowSST(p => !p)} />
        <LayerBtn on={showCurrents} label="Current Vectors" color="#67e8f9" onClick={() => setShowCurrents(p => !p)} />
        <LayerBtn on={showWaves} label="Wave Height" color="#a78bfa" onClick={() => setShowWaves(p => !p)} />
        <LayerBtn on={showWarnings} label="Marine Warnings" color="#fb923c" onClick={() => setShowWarnings(p => !p)} />
        <button type="button" onClick={() => fetchOcean(region.lat, region.lon)}
          className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-300 hover:border-cyan-500">Refresh</button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-amber-950/50 border border-amber-700/60 text-amber-300 text-xs">
          <span>{error}</span>
          <button type="button" onClick={() => fetchOcean(region.lat, region.lon)} className="underline font-semibold">Retry</button>
        </div>
      )}

      <div className="relative rounded-xl overflow-hidden border border-slate-800">
        <div ref={mapCallbackRef} style={{ height:'480px', width:'100%', maxHeight:'70vh', background:'#020617' }} />
        {loading && (
          <div className="absolute top-3 left-3 z-[1000] px-3 py-1.5 rounded-md bg-slate-900/90 border border-slate-700 text-xs text-cyan-300">Loading marine layers…</div>
        )}
        {!loading && showCurrents && vectors.length === 0 && (
          <div className="absolute bottom-3 left-3 z-[1000] px-3 py-1.5 rounded-md bg-slate-900/90 border border-slate-700 text-xs text-slate-400">Current data unavailable</div>
        )}
        <div className="absolute top-3 right-3 z-[1000] px-3 py-2 rounded-md bg-slate-900/90 border border-slate-700 text-[11px] leading-relaxed pointer-events-none">
          <div className="font-semibold text-slate-300 mb-1">Legend</div>
          <div><span style={{color:'#22d3ee'}}>▲</span> Current flow &amp; speed</div>
          <div><span style={{color:'#8b5cf6'}}>●</span> Wave height cell</div>
          <div><span style={{color:'#f97316'}}>●</span> Marine warning zone</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
        {[
          { l:'Sea Surface Temp', v: `${num(oData?.sea_surface_temp)} °C`, c:'text-cyan-300' },
          { l:'Wave Height', v: `${num(typeof oData?.wave_height==='number'?oData.wave_height*3.28084:null)} ft`, c:'text-violet-300' },
          { l:'Wave Period', v: `${num(oData?.wave_period)} s`, c:'text-violet-300' },
          { l:'Swell Height', v: `${num(typeof oData?.swell_height==='number'?oData.swell_height*3.28084:null)} ft`, c:'text-indigo-300' },
          { l:'Swell Direction', v: `${oData?.swell_direction_label || '--'}`, c:'text-indigo-300' },
          { l:'Current Speed', v: `${num(oData?.current_speed,2)} kt`, c:'text-cyan-300' },
          { l:'Active Warnings', v: `${warnings.length}`, c: warnings.length ? 'text-orange-300' : 'text-emerald-300' }
        ].map(s => (
          <div key={s.l} className="rounded-lg bg-slate-900/70 border border-slate-800 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">{s.l}</div>
            <div className={`text-base font-bold ${s.c}`}>{s.v}</div>
          </div>
        ))}
      </div>

      {typeof oData?.persona_analysis === 'string' && oData.persona_analysis.length > 0 && (
        <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-3">
          <div className="text-xs font-semibold text-cyan-400 mb-1">Marin Kai — Marine Briefing</div>
          <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">{oData.persona_analysis}</p>
        </div>
      )}

      <div>
        <h3 className="text-sm font-bold text-slate-200 mb-2">7-Day Marine Forecast</h3>
        <div style={{ display:'flex', flexWrap:'wrap', gap:'0.5rem' }}>
          {forecast.map((d:any, i:number) => (
            <div key={i} style={{ flex:'1 1 120px', minWidth:'120px' }} className="rounded-lg bg-slate-900/70 border border-slate-800 p-2">
              <div className="text-[11px] font-semibold text-cyan-300 truncate">{d.date || `Day ${i+1}`}</div>
              <div className="text-[11px] text-slate-400 mt-1">Wave <span className="text-violet-300 font-semibold">{num(d.wave_height_ft)} ft</span></div>
              <div className="text-[11px] text-slate-400">Period <span className="text-slate-200">{num(d.wave_period_s)} s</span></div>
              <div className="text-[11px] text-slate-400">Wind <span className="text-slate-200">{num(d.wind_speed_mph,0)} mph</span></div>
              <div className="text-[11px] text-slate-400">Vis <span className="text-slate-200">{num(d.visibility_mi)} mi</span></div>
            </div>
          ))}
          {forecast.length === 0 && !loading && (
            <div className="text-xs text-slate-500 px-2 py-3">Extended marine forecast unavailable for this basin.</div>
          )}
        </div>
      </div>
    </div>
  );
};
export default OceanicIntelligenceLayoutCenterO_02;