import React, { useCallback, useEffect, useRef, useState } from 'react';



const GlobalRealtimeMapClickBehaviorCl_02:  React.FC = () => {
  const [earthquakes, setEarthquakes] = useState<any[]>([]);
  const [fires, setFires] = useState<any[]>([]);
  const [storms, setStorms] = useState<any[]>([]);
  const [floods, setFloods] = useState<any[]>([]);
  const [volcanoes, setVolcanoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<any | null>(null);
  const [layers, setLayers] = useState({ quakes: true, fires: true, storms: true, floods: true, volcanoes: true });
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const mapRef = React.useRef<any>(null);
  const markerLayerRef = React.useRef<any>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const dataRef = React.useRef<any>({ earthquakes: [], fires: [], storms: [], floods: [], volcanoes: [] });

  const fetchData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (!res.ok) throw new Error('Hazard feed returned ' + res.status);
      const d = await res.json();
      const eq = Array.isArray(d.earthquakes) ? d.earthquakes : [];
      const fi = Array.isArray(d.fires) ? d.fires : [];
      const st = Array.isArray(d.storms) ? d.storms : [];
      const fl = Array.isArray(d.floods) ? d.floods : [];
      const vo = Array.isArray(d.volcanoes) ? d.volcanoes : [];
      setEarthquakes(eq); setFires(fi); setStorms(st); setFloods(fl); setVolcanoes(vo);
      dataRef.current = { earthquakes: eq, fires: fi, storms: st, floods: fl, volcanoes: vo };
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e?.message || 'Live hazard telemetry unavailable');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const t = setInterval(fetchData, 120000);
    const guard = setTimeout(() => { setLoading(false); }, 10000);
    return () => { clearInterval(t); clearTimeout(guard); };
  }, [fetchData]);

  const compass = (deg: number): string => {
    if (typeof deg !== 'number') return 'N/A';
    const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    return dirs[Math.round(((deg % 360) / 22.5)) % 16];
  };

  const quakeImpact = (mag: number, depth: number): string => {
    const shallow = typeof depth === 'number' && depth < 30;
    if (mag >= 7) return shallow ? 'Severe surface shaking expected. Structural collapse risk in unreinforced masonry within 80 km. Landslide and liquefaction probable.' : 'Major event at depth — widespread felt area, moderate structural damage near epicenter, reduced surface intensity.';
    if (mag >= 6) return shallow ? 'Strong to very strong shaking. Chimney and wall failures likely within 40 km. Aftershock sequence expected.' : 'Strong shaking over a broad region. Minor structural damage possible, contents displaced.';
    if (mag >= 5) return shallow ? 'Moderate shaking locally. Cracked plaster, fallen objects, minor damage to poorly built structures.' : 'Light to moderate shaking felt across a wide area. Damage unlikely.';
    if (mag >= 4) return 'Light shaking felt by most people nearby. Rattling windows and doors. Damage not expected.';
    return 'Minor event. Felt only by a few observers close to the epicenter. No damage expected.';
  };

  const fireThreat = (frp: number, conf: number): string => {
    if (frp >= 100) return 'EXTREME — large active fire front, rapid spread potential, immediate evacuation advisory zone.';
    if (frp >= 40) return 'HIGH — significant heat signature, active flaming front, containment lines under pressure.';
    if (frp >= 12) return 'MODERATE — established fire, manageable with ground crews under current conditions.';
    return conf >= 80 ? 'LOW — confirmed small hotspot, monitoring recommended.' : 'WATCH — low-confidence detection, may be industrial or agricultural burn.';
  };

  const stormImpact = (kt: number): string => {
    if (kt >= 137) return 'Category 5 — catastrophic wind damage, total roof failure, storm surge above 18 ft.';
    if (kt >= 113) return 'Category 4 — extreme damage, well-built homes lose roofs, prolonged power outage.';
    if (kt >= 96) return 'Category 3 — devastating damage, major structural loss, extensive flooding.';
    if (kt >= 83) return 'Category 2 — extensive damage to roofing and trees, near-total power loss.';
    if (kt >= 64) return 'Category 1 — very dangerous winds, damage to roofs, siding and shallow-rooted trees.';
    if (kt >= 34) return 'Tropical Storm — damaging winds, coastal flooding, hazardous surf.';
    return 'Tropical Depression — heavy rain bands, localized flash flooding, gusty squalls.';
  };

  const mapCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    containerRef.current = node;
    const map = L.map(node, { worldCopyJump: true, minZoom: 2, maxZoom: 10 }).setView([20, 0], 2);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©OpenStreetMap ©CartoDB', zIndex: 100
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    if (layers.quakes) {
      (Array.isArray(d.earthquakes) ? d.earthquakes : []).forEach((eq: any) => {
        if (typeof eq.lat !== 'number' || typeof eq.lon !== 'number') return;
        const depth = typeof eq.depth_km === 'number' ? eq.depth_km : 0;
        const color = depth <= 30 ? '#f97316' : depth <= 100 ? '#ef4444' : '#a855f7';
        const mag = typeof eq.magnitude === 'number' ? eq.magnitude : 0;
        const m = L.circleMarker([eq.lat, eq.lon], {
          radius: Math.max(4, mag * 2.2), color, fillColor: color, fillOpacity: 0.55, weight: 1.5
        });
        m.bindTooltip(`M${mag.toFixed(1)} — ${eq.place || 'Unknown region'}`, { direction: 'top' });
        m.on('click', () => setSelected({ kind: 'quake', raw: eq }));
        m.addTo(layer);
      });
    }
    if (layers.fires) {
      (Array.isArray(d.fires) ? d.fires : []).forEach((f: any) => {
        if (typeof f.lat !== 'number' || typeof f.lon !== 'number') return;
        const frp = typeof f.frp === 'number' ? f.frp : 0;
          radius: Math.max(3, Math.min(11, 3 + frp / 20)), color: '#fb923c', fillColor: '#f97316', fillOpacity: 0.7, weight: 1
        });
        m.bindTooltip(`Fire — ${frp.toFixed(1)} MW radiative power`, { direction: 'top' });
        m.on('click', () => setSelected({ kind: 'fire', raw: f }));
        m.addTo(layer);
      });
    }
    if (layers.storms) {
      (Array.isArray(d.storms) ? d.storms : []).forEach((s: any) => {
        if (typeof s.lat !== 'number' || typeof s.lon !== 'number') return;
        const kt = typeof s.wind_kt === 'number' ? s.wind_kt : (typeof s.intensity_kt === 'number' ? s.intensity_kt : 0);
        m.bindTooltip(`${s.name || 'Unnamed system'} — ${kt} kt`, { direction: 'top' });
        m.on('click', () => setSelected({ kind: 'storm', raw: s }));
        m.addTo(layer);
        const track = Array.isArray(s.track) ? s.track : [];
        if (track.length > 1) {
          L.polyline(track.map((p: any) => [p.lat, p.lon]), { color: '#22d3ee', weight: 2, dashArray: '6 5', opacity: 0.8 }).addTo(layer);
        }
      });
    }
    if (layers.floods) {
      (Array.isArray(d.floods) ? d.floods : []).forEach((fl: any) => {
        if (typeof fl.lat !== 'number' || typeof fl.lon !== 'number') return;
        m.bindTooltip(`Flood — ${fl.name || 'Active flood event'}`, { direction: 'top' });
        m.on('click', () => setSelected({ kind: 'flood', raw: fl }));
        m.addTo(layer);
      });
    }
    if (layers.volcanoes) {
      (Array.isArray(d.volcanoes) ? d.volcanoes : []).forEach((v: any) => {
        const lvl = String(v.alert_level || 'normal').toLowerCase();
        if (lvl === 'normal' || lvl === 'background') return;
        if (typeof v.lat !== 'number' || typeof v.lon !== 'number') return;
        m.bindTooltip(`${v.name || 'Volcano'} — ${lvl.toUpperCase()}`, { direction: 'top' });
        m.on('click', () => setSelected({ kind: 'volcano', raw: v }));
        m.addTo(layer);
      });
    }
  }, [earthquakes, fires, storms, floods, volcanoes, layers]);

  const toggle = (k: keyof typeof layers) => setLayers(prev => ({ ...prev, [k]: !prev[k] }));

  const legendItems = [
    { key: 'quakes' as const, label: 'Earthquakes', color: '#f97316', count: earthquakes.length },
    { key: 'fires' as const, label: 'Wildfires', color: '#fb923c', count: fires.length },
    { key: 'storms' as const, label: 'Tropical Storms', color: '#22d3ee', count: storms.length },
    { key: 'floods' as const, label: 'Floods', color: '#3b82f6', count: floods.length },
    { key: 'volcanoes' as const, label: 'Volcanic Alerts', color: '#a855f7', count: volcanoes.filter((v: any) => { const l = String(v.alert_level || 'normal').toLowerCase(); return l !== 'normal' && l !== 'background'; }).length }
  ];

  const renderDetail = () => {
    if (!selected) return null;
    const r = selected.raw;
    if (selected.kind === 'quake') {
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2"><Activity size={18} className="text-orange-400" /><h4 className="text-base font-semibold text-slate-100">M{mag.toFixed(1)} — {r.place || 'Unlocated event'}</h4></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Magnitude</div><div className="text-slate-100 font-mono">{mag.toFixed(1)} {r.magnitude_type || ''}</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Depth</div><div className="text-slate-100 font-mono">{depth.toFixed(1)} km</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Origin Time</div><div className="text-slate-100 font-mono">{r.time_str || 'Not reported'}</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Coordinates</div><div className="text-slate-100 font-mono">{r.lat.toFixed(3)}, {r.lon.toFixed(3)}</div></div>
          </div>
          <div className="bg-orange-950/40 border border-orange-800/50 rounded p-3">
            <div className="text-[11px] uppercase tracking-wider text-orange-400 mb-1">Local Impact Assessment</div>
            <p className="text-xs text-slate-300 leading-relaxed">{quakeImpact(mag, depth)}</p>
          </div>
        </div>
      );
    }
    if (selected.kind === 'fire') {
      const conf = typeof r.confidence === 'number' ? r.confidence : 0;
      const windDeg = typeof r.wind_deg === 'number' ? r.wind_deg : null;
      const acres = typeof r.area_acres === 'number' ? r.area_acres : (frp * 12.5);
      const containment = typeof r.containment_pct === 'number' ? r.containment_pct : null;
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2"><Flame size={18} className="text-orange-400" /><h4 className="text-base font-semibold text-slate-100">{r.name || 'Active Wildfire Detection'}</h4></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Est. Size</div><div className="text-slate-100 font-mono">{Math.round(acres).toLocaleString()} acres</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Radiative Power</div><div className="text-slate-100 font-mono">{frp.toFixed(1)} MW</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Containment</div><div className="text-slate-100 font-mono">{containment !== null ? `${containment}%` : 'Uncontained / unreported'}</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Detection Confidence</div><div className="text-slate-100 font-mono">{conf}%</div></div>
            <div className="bg-slate-800/70 rounded p-2 col-span-2 flex items-center gap-2">
              <Navigation2 size={14} className="text-cyan-400" style={{ transform: `rotate(${windDeg ?? 0}deg)` }} />
              <div><div className="text-slate-500">Wind Direction</div><div className="text-slate-100 font-mono">{windDeg !== null ? `${compass(windDeg)} @ ${Math.round(windDeg)}°` : 'Direction not reported'}{typeof r.wind_mph === 'number' ? ` · ${Math.round(r.wind_mph)} mph` : ''}</div></div>
            </div>
          </div>
          <div className="bg-red-950/40 border border-red-800/50 rounded p-3">
            <div className="text-[11px] uppercase tracking-wider text-red-400 mb-1">Threat Level</div>
            <p className="text-xs text-slate-300 leading-relaxed">{fireThreat(frp, conf)}</p>
          </div>
        </div>
      );
    }
    if (selected.kind === 'storm') {
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2"><Wind size={18} className="text-cyan-400" /><h4 className="text-base font-semibold text-slate-100">{r.name || 'Tropical System'}</h4></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Intensity</div><div className="text-slate-100 font-mono">{kt} kt ({Math.round(kt * 1.15078)} mph)</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Pressure</div><div className="text-slate-100 font-mono">{typeof r.pressure_mb === 'number' ? `${r.pressure_mb} mb` : 'Not reported'}</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Movement</div><div className="text-slate-100 font-mono">{typeof r.movement_deg === 'number' ? `${compass(r.movement_deg)} @ ${Math.round(r.movement_deg)}°` : 'Stationary / unknown'}{typeof r.movement_kt === 'number' ? ` · ${r.movement_kt} kt` : ''}</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Advisory Time</div><div className="text-slate-100 font-mono">{r.time_str || r.date || 'Latest advisory'}</div></div>
          </div>
          <div className="bg-slate-800/50 rounded p-3">
            <div className="text-[11px] uppercase tracking-wider text-cyan-400 mb-1">Forecast Track</div>
            {track.length > 0 ? (
              <ul className="text-xs text-slate-300 space-y-1 max-h-32 overflow-y-auto">
                {track.slice(0, 8).map((p: any, i: number) => (
                  <li key={i} className="flex justify-between border-b border-slate-700/50 pb-1">
                    <span>{p.time_str || `+${p.hour ?? i * 12}h`}</span>
                    <span className="font-mono">{typeof p.lat === 'number' ? `${p.lat.toFixed(1)}, ${p.lon.toFixed(1)}` : '—'}{typeof p.wind_kt === 'number' ? ` · ${p.wind_kt} kt` : ''}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-slate-400">Track points not yet published for this system.</p>}
          </div>
          <div className="bg-cyan-950/40 border border-cyan-800/50 rounded p-3">
            <div className="text-[11px] uppercase tracking-wider text-cyan-400 mb-1">Impact Zone</div>
            <p className="text-xs text-slate-300 leading-relaxed">{stormImpact(kt)}</p>
          </div>
        </div>
      );
    }
    if (selected.kind === 'flood') {
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2"><Droplets size={18} className="text-blue-400" /><h4 className="text-base font-semibold text-slate-100">{r.name || 'Active Flood Event'}</h4></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Severity</div><div className="text-slate-100 font-mono">{r.severity || 'Alert'}</div></div>
            <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Reported</div><div className="text-slate-100 font-mono">{r.date || 'Current'}</div></div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed bg-blue-950/40 border border-blue-800/50 rounded p-3">Inundation reported across the marked 50 km radius. Low-lying roads and river crossings impassable; evacuate flood plains and avoid driving through standing water.</p>
        </div>
      );
    }
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2"><Mountain size={18} className="text-purple-400" /><h4 className="text-base font-semibold text-slate-100">{r.name || 'Volcano'}</h4></div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Alert Level</div><div className="text-purple-300 font-mono uppercase">{lvl}</div></div>
          <div className="bg-slate-800/70 rounded p-2"><div className="text-slate-500">Aviation Color</div><div className="text-slate-100 font-mono uppercase">{r.color_code || 'Not assigned'}</div></div>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed bg-purple-950/40 border border-purple-800/50 rounded p-3">{r.observatory || 'USGS Volcano Observatory'} has elevated this volcano above background. Ashfall, lahar and gas hazards possible downwind of the summit vent.</p>
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe2 size={20} className="text-cyan-400" />
          <h3 className="text-lg font-semibold text-slate-100">Global Real-Time Map</h3>
          <span className="text-[11px] text-slate-500">Click any marker for full impact detail</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          {lastUpdated && <span>Updated {lastUpdated}</span>}
          <button onClick={fetchData} className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {legendItems.map(item => (
          <button key={item.key} onClick={() => toggle(item.key)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs border transition-colors ${layers[item.key] ? 'bg-slate-800 border-slate-600 text-slate-100' : 'bg-slate-900 border-slate-800 text-slate-500'}`}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color, opacity: layers[item.key] ? 1 : 0.3 }} />
            {item.label}
            <span className="font-mono text-[11px] text-slate-400">{item.count}</span>
          </button>
        ))}
      </div>

      {loadError && (
        <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded px-3 py-2">
          <AlertTriangle size={14} /> Live hazard feed degraded: {loadError}
          <button onClick={fetchData} className="ml-auto underline text-amber-200">Retry</button>
        </div>
      )}

      <div className="relative w-full">
        <div ref={mapCallbackRef} style={{ height: '520px', width: '100%', maxHeight: '70vh', borderRadius: '0.75rem', overflow: 'hidden' }} />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 rounded-xl">
            <div className="flex items-center gap-2 text-sm text-slate-300"><Loader2 size={16} className="animate-spin" /> Loading global hazard telemetry…</div>
          </div>
        )}
        <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 border border-slate-700 rounded-lg p-2 text-[10px] text-slate-300 space-y-1 pointer-events-none">
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: '#f97316' }} /> Quake shallow 0–30 km</div>
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: '#ef4444' }} /> Quake intermediate 30–100 km</div>
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: '#a855f7' }} /> Quake deep &gt;100 km / Volcanic alert</div>
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: '#fb923c' }} /> Wildfire hotspot</div>
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: '#22d3ee' }} /> Tropical storm + track</div>
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: '#3b82f6' }} /> Flood event</div>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 min-h-[140px]">
        {selected ? (
          <div>
            <div className="flex justify-end mb-2">
              <button onClick={() => setSelected(null)} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded bg-slate-800 border border-slate-700">
                <X size={12} /> Close
              </button>
            </div>
            {renderDetail()}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full py-6 text-center gap-2">
            <MousePointerClick size={22} className="text-slate-600" />
            <p className="text-sm text-slate-400">Select any earthquake, wildfire, storm, flood or volcanic alert on the map to open its live impact assessment.</p>
            <p className="text-[11px] text-slate-600">{earthquakes.length} quakes · {fires.length} fires · {storms.length} storms · {floods.length} floods tracked</p>
          </div>
        )}
      </div>
    </div>
  );
};
export default GlobalRealtimeMapClickBehaviorCl_02;