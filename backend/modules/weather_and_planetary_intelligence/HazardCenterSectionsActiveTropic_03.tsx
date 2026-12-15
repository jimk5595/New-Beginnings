import React, { useCallback, useEffect, useRef, useState } from 'react';



const HazardCenterSectionsActiveTropic_03:  React.FC = () => {
  const [hazards, setHazards] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedStorm, setExpandedStorm] = useState<string | null>(null);
  const [expandedFire, setExpandedFire] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('storms');
  const mapNodeRef = React.useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = React.useRef<any>(null);
  const markerLayerRef = React.useRef<any>(null);
  const strikeLayerRef = React.useRef<any>(null);

  const fetchHazards = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
      if (res.ok) {
        const data = await res.json();
        setHazards(data);
        setError(null);
      } else {
        setError('Live hazard telemetry temporarily unavailable from GDACS / NHC / USGS.');
      }
    } catch (e: any) {
      setError('Network error reaching hazard aggregation service.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHazards();
    const timer = setTimeout(() => { setLoading(false); }, 10000);
    const interval = setInterval(fetchHazards, 300000);
    return () => { clearTimeout(timer); clearInterval(interval); };
  }, [fetchHazards]);

  const storms: any[] = Array.isArray(hazards?.storms) ? hazards.storms : [];
  const wildfires: any[] = Array.isArray(hazards?.wildfires) ? hazards.wildfires : [];
  const floods: any[] = Array.isArray(hazards?.floods) ? hazards.floods : [];
  const drought: any[] = Array.isArray(hazards?.drought_regions) ? hazards.drought_regions : [];
  const lightning: any[] = Array.isArray(hazards?.lightning_strikes) ? hazards.lightning_strikes : [];
  const quakes: any[] = Array.isArray(hazards?.earthquakes) ? hazards.earthquakes : [];

  const severityColor = (sev: string): string => {
    const s = (sev || '').toLowerCase();
    if (s.includes('extreme') || s.includes('red') || s.includes('exceptional')) return '#ef4444';
    if (s.includes('severe') || s.includes('orange') || s.includes('major')) return '#f97316';
    if (s.includes('moderate') || s.includes('yellow')) return '#eab308';
    return '#3b82f6';
  };

  const stormCategoryLabel = (cat: any): string => {
    if (cat === null || cat === undefined) return 'Tropical System';
    const n = Number(cat);
    if (isNaN(n)) return String(cat);
    if (n <= 0) return n < 0 ? 'Tropical Depression' : 'Tropical Storm';
    return `Category ${n} Hurricane`;
  };

  const mapCallbackRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapInstanceRef.current) return;
    mapNodeRef.current = node;
    const map = L.map(node, { scrollWheelZoom: true, minZoom: 2, maxZoom: 8 }).setView([20, -30], 2);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OpenStreetMap', zIndex: 100
    }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    strikeLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (strikeLayerRef.current) strikeLayerRef.current.clearLayers();

    quakes.forEach((q: any) => {
      const lat = Number(q.lat), lon = Number(q.lon);
      if (isNaN(lat) || isNaN(lon)) return;
      const mag = Number(q.magnitude ?? q.mag ?? 0);
      L.circleMarker([lat, lon], {
        radius: Math.max(4, mag * 2.2), color: '#f97316', fillColor: '#f97316',
        fillOpacity: 0.45, weight: 1.5
      }).bindPopup(`<b>M${mag.toFixed(1)} Earthquake</b><br/>${q.place || 'Unknown region'}<br/>Depth: ${q.depth_km ?? '--'} km<br/>${q.time_str || ''}`).addTo(layer);
    });

    storms.forEach((s: any) => {
      if (isNaN(lat) || isNaN(lon)) return;
      L.circleMarker([lat, lon], {
        radius: 12, color: '#06b6d4', fillColor: '#06b6d4', fillOpacity: 0.5, weight: 2
      }).bindPopup(`<b>${s.name || 'Unnamed System'}</b><br/>${stormCategoryLabel(s.category)}<br/>Winds: ${s.wind_speed_mph ?? '--'} mph<br/>Pressure: ${s.pressure_mb ?? '--'} mb`).addTo(layer);
      const track: any[] = Array.isArray(s.track) ? s.track : [];
      if (track.length > 1) {
        const pts = track.filter((p: any) => !isNaN(Number(p.lat)) && !isNaN(Number(p.lon))).map((p: any) => [Number(p.lat), Number(p.lon)]);
        if (pts.length > 1) L.polyline(pts, { color: '#06b6d4', weight: 2, dashArray: '6 4', opacity: 0.8 }).addTo(layer);
      }
    });

    wildfires.forEach((f: any) => {
      if (isNaN(lat) || isNaN(lon)) return;
      L.circleMarker([lat, lon], {
        radius: 8, color: '#ef4444', fillColor: '#dc2626', fillOpacity: 0.55, weight: 1.5
      }).bindPopup(`<b>🔥 ${f.name || 'Wildfire'}</b><br/>Size: ${f.acres ?? f.size_acres ?? '--'} acres<br/>Containment: ${f.containment_pct ?? '--'}%<br/>${f.state || f.region || ''}`).addTo(layer);
    });

    floods.forEach((fl: any) => {
      if (isNaN(lat) || isNaN(lon)) return;
      L.circle([lat, lon], {
        radius: 50000, color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.4, weight: 1.5
      }).bindPopup(`<b>💧 Flood Warning</b><br/>${fl.name || fl.region || 'Affected region'}<br/>Severity: ${fl.severity || 'Unknown'}<br/>${fl.date || ''}`).addTo(layer);
    });

    lightning.forEach((st: any) => {
      if (isNaN(lat) || isNaN(lon) || !strikeLayerRef.current) return;
      L.circleMarker([lat, lon], {
        radius: 2.5, color: '#facc15', fillColor: '#fde047', fillOpacity: 0.8, weight: 0
      }).addTo(strikeLayerRef.current);
    });

    console.log(`[HazardCenter] markers plotted — EQ:${quakes.length} Storm:${storms.length} Fire:${wildfires.length} Flood:${floods.length} Lightning:${lightning.length}`);
  }, [hazards]);

  useEffect(() => {
    if (!map || !strikeLayerRef.current) return;
    if (activeSection === 'lightning') {
      if (!map.hasLayer(strikeLayerRef.current)) strikeLayerRef.current.addTo(map);
    } else {
      if (map.hasLayer(strikeLayerRef.current)) map.removeLayer(strikeLayerRef.current);
    }
    setTimeout(() => map.invalidateSize(), 100);
  }, [activeSection]);

  const sections = [
    { id: 'storms', label: 'Tropical Storms', count: storms.length, color: '#06b6d4' },
    { id: 'wildfires', label: 'Wildfires', count: wildfires.length, color: '#ef4444' },
    { id: 'floods', label: 'Flood Warnings', count: floods.length, color: '#3b82f6' },
    { id: 'drought', label: 'Drought Monitor', count: drought.length, color: '#f97316' },
    { id: 'lightning', label: 'Lightning', count: lightning.length, color: '#facc15' }
  ];

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-950 text-slate-200" style={{ overflowY: 'auto' }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Global Hazard Center</h2>
          <p className="text-xs text-slate-400">All active threats to human life — live multi-agency aggregation</p>
        </div>
        <button onClick={fetchHazards} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors">
          Refresh Telemetry
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-600/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">{error}</div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {sections.map((s) => (
          <button key={s.id} onClick={() => setActiveSection(s.id)}
            className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${activeSection === s.id ? 'border-slate-500 bg-slate-800' : 'border-slate-800 bg-slate-900 hover:border-slate-600'}`}>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">{s.label}</div>
            <div className="text-2xl font-bold" style={{ color: s.color }}>{loading ? '…' : s.count}</div>
            <div className="text-[10px] text-slate-500">{s.count === 0 && !loading ? 'No active events' : 'Active now'}</div>
          </button>
        ))}
      </div>

      <div className="relative rounded-xl border border-slate-800 overflow-hidden" style={{ height: '480px', width: '100%', maxHeight: '70vh' }}>
        <div ref={mapCallbackRef} style={{ height: '480px', width: '100%', maxHeight: '70vh' }} />
        <div className="absolute bottom-2 left-2 z-[1000] rounded-lg bg-slate-950/90 border border-slate-700 px-3 py-2 text-[10px] space-y-1 pointer-events-none">
          <div className="font-bold text-slate-300 uppercase tracking-wider mb-1">Threat Legend</div>
          <div className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#f97316' }} /> Earthquake (M2.5+, 7-day)</div>
          <div className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#06b6d4' }} /> Tropical Storm + Track</div>
          <div className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#ef4444' }} /> Wildfire</div>
          <div className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#3b82f6' }} /> Flood Warning</div>
          <div className="flex items-center gap-2"><span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#facc15' }} /> Lightning Strike</div>
        </div>
        {loading && (
          <div className="absolute inset-0 z-[1100] flex items-center justify-center bg-slate-950/70 text-sm text-slate-300">Loading Global Threat Map…</div>
        )}
      </div>

      {activeSection === 'storms' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-sm font-bold text-cyan-400 uppercase tracking-wider mb-3">Active Tropical Storms — NHC + JTWC + GDACS</h3>
          {storms.length === 0 ? (
            <p className="text-xs text-slate-500">{loading ? 'Querying storm feeds…' : 'No active named tropical systems worldwide — both Atlantic/East Pacific (NHC) and global (GDACS/JTWC) feeds confirm quiet conditions.'}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {storms.map((s: any, i: number) => {
                const key = `${s.name || 'system'}-${i}`;
                const open = expandedStorm === key;
                return (
                  <div key={key} className="rounded-lg border border-slate-800 bg-slate-950">
                    <button onClick={() => setExpandedStorm(open ? null : key)} className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-900 transition-colors">
                      <div>
                        <div className="text-sm font-semibold text-white">{s.name || 'Unnamed System'}</div>
                        <div className="text-[11px] text-slate-400">{stormCategoryLabel(s.category)} · {s.location || s.basin || `${Number(s.lat).toFixed(1)}°, ${Number(s.lon).toFixed(1)}°`}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-cyan-300">{typeof s.wind_speed_mph === 'number' ? `${Math.round(s.wind_speed_mph)} mph` : '--'}</div>
                        <div className="text-[10px] text-slate-500">{open ? 'Collapse' : 'Track & Timing'}</div>
                      </div>
                    </button>
                    {open && (
                      <div className="px-3 pb-3 pt-1 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div><span className="text-slate-500 block">Pressure</span><span className="text-slate-200 font-semibold">{typeof s.pressure_mb === 'number' ? `${s.pressure_mb} mb` : 'N/A'}</span></div>
                        <div><span className="text-slate-500 block">Movement</span><span className="text-slate-200 font-semibold">{s.movement || 'N/A'}</span></div>
                        <div><span className="text-slate-500 block">Last Advisory</span><span className="text-slate-200 font-semibold">{s.updated || s.time_str || 'N/A'}</span></div>
                        <div><span className="text-slate-500 block">Track Points</span><span className="text-slate-200 font-semibold">{Array.isArray(s.track) ? s.track.length : 0}</span></div>
                        {s.forecast_summary && <div className="col-span-2 sm:col-span-4 text-slate-300">{s.forecast_summary}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSection === 'wildfires' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-sm font-bold text-red-400 uppercase tracking-wider mb-3">Wildfire Report — Size, Containment, Community Threat</h3>
          {wildfires.length === 0 ? (
            <p className="text-xs text-slate-500">{loading ? 'Scanning fire detections…' : 'No active large wildfire incidents reported by current feeds.'}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {wildfires.map((f: any, i: number) => {
                const containment = typeof f.containment_pct === 'number' ? f.containment_pct : null;
                return (
                  <div key={key} className="rounded-lg border border-slate-800 bg-slate-950">
                    <button onClick={() => setExpandedFire(open ? null : key)} className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-900 transition-colors">
                      <div>
                        <div className="text-sm font-semibold text-white">{f.name || 'Wildfire Incident'}</div>
                        <div className="text-[11px] text-slate-400">{f.state || f.region || f.country || 'Location pending'} · {f.acres ?? f.size_acres ?? '--'} acres</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold" style={{ color: containment !== null && containment >= 75 ? '#22c55e' : '#f97316' }}>
                          {containment !== null ? `${containment}% contained` : 'Containment N/A'}
                        </div>
                        <div className="text-[10px] text-slate-500">{open ? 'Collapse' : 'Community threat'}</div>
                      </div>
                    </button>
                    {open && (
                      <div className="px-3 pb-3 pt-1 border-t border-slate-800 text-[11px] space-y-1.5">
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, containment ?? 0)}%`, background: '#22c55e' }} />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          <div><span className="text-slate-500 block">Structures Threatened</span><span className="text-slate-200 font-semibold">{f.structures_threatened ?? 'N/A'}</span></div>
                          <div><span className="text-slate-500 block">Evacuations</span><span className="text-slate-200 font-semibold">{f.evacuations || 'None reported'}</span></div>
                          <div><span className="text-slate-500 block">Detected</span><span className="text-slate-200 font-semibold">{f.detected || f.date || 'N/A'}</span></div>
                        </div>
                        {f.communities_at_risk && <div className="text-amber-300">Communities at risk: {Array.isArray(f.communities_at_risk) ? f.communities_at_risk.join(', ') : f.communities_at_risk}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSection === 'floods' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-sm font-bold text-blue-400 uppercase tracking-wider mb-3">Flood Warnings — Affected Regions & Severity</h3>
          {floods.length === 0 ? (
            <p className="text-xs text-slate-500">{loading ? 'Parsing GDACS flood alerts…' : 'No active flood warnings in the GDACS global alert feed.'}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {floods.map((fl: any, i: number) => (
                <div key={i} className="flex-1 min-w-[220px] rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold text-white">{fl.name || fl.region || 'Flood Event'}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: `${severityColor(fl.severity)}22`, color: severityColor(fl.severity) }}>{fl.severity || 'Alert'}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">Timing: {fl.date || 'Ongoing'}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {typeof fl.lat === 'number' && typeof fl.lon === 'number' ? `${fl.lat.toFixed(2)}°, ${fl.lon.toFixed(2)}°` : 'Coordinates unavailable'}
                  </div>
                  {fl.description && <div className="text-[11px] text-slate-300 mt-1.5">{fl.description}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSection === 'drought' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-sm font-bold text-orange-400 uppercase tracking-wider mb-3">Drought Monitor — Regional Conditions</h3>
          {drought.length === 0 ? (
            <p className="text-xs text-slate-500">{loading ? 'Loading drought classification data…' : 'No drought classifications currently reported for monitored regions.'}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {drought.map((d: any, i: number) => {
                const level = d.level ?? d.category ?? 'D0';
                const pct = typeof d.area_pct === 'number' ? d.area_pct : 0;
                return (
                  <div key={i} className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-semibold text-white">{d.region || d.name || 'Region'}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: `${severityColor(String(level))}22`, color: severityColor(String(level)) }}>{level} · {d.label || 'Abnormally Dry'}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden mb-1">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: severityColor(String(level)) }} />
                    </div>
                    <div className="text-[11px] text-slate-400">{pct.toFixed(1)}% of region affected · Updated {d.updated || 'this week'}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSection === 'lightning' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <h3 className="text-sm font-bold text-yellow-400 uppercase tracking-wider mb-3">Lightning Activity — Real-Time Strike Density</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
              <div className="text-[10px] uppercase text-slate-500">Strikes (last hour)</div>
              <div className="text-xl font-bold text-yellow-300">{lightning.length.toLocaleString()}</div>
            </div>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
              <div className="text-[10px] uppercase text-slate-500">Peak Density Region</div>
              <div className="text-sm font-bold text-slate-200">{hazards?.lightning_peak_region || (lightning.length > 0 ? 'See map clusters' : 'Quiet')}</div>
            </div>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
              <div className="text-[10px] uppercase text-slate-500">Negative Polarity</div>
              <div className="text-xl font-bold text-slate-200">{lightning.filter((s: any) => (s.polarity ?? -1) < 0).length.toLocaleString()}</div>
            </div>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
              <div className="text-[10px] uppercase text-slate-500">Positive Polarity</div>
              <div className="text-xl font-bold text-amber-300">{lightning.filter((s: any) => (s.polarity ?? -1) > 0).length.toLocaleString()}</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            {lightning.length > 0
              ? `${lightning.length.toLocaleString()} strikes plotted as yellow density points on the threat map above. Positive-polarity strikes (amber count) carry higher wildfire ignition and infrastructure damage risk.`
              : loading ? 'Awaiting lightning network telemetry…' : 'Lightning network reports no significant strike activity in monitored zones.'}
          </p>
        </div>
      )}

      <div className="text-[10px] text-slate-600 text-right">
        Sources: NHC CurrentStorms · GDACS RSS · NASA FIRMS · USGS 2.5_week · Auto-refresh every 5 min{hazards?.timestamp ? ` · Last sync: ${hazards.timestamp}` : ''}
      </div>
    </div>
  );
};
export default HazardCenterSectionsActiveTropic_03;