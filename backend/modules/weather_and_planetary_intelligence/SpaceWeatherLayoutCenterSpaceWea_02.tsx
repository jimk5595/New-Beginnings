import React, { useCallback, useEffect, useRef, useState } from 'react';



const SpaceWeatherLayoutCenterSpaceWea_02:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showOval, setShowOval] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchSpace = React.useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      const data = res.ok ? await res.json() : {};
      setSpaceData(data);
      if (!res.ok) setError('Live NOAA telemetry temporarily unavailable — showing degraded state.');
      else setError(null);
    } catch (e) {
      setSpaceData({});
      setError('Live NOAA telemetry temporarily unavailable — showing degraded state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpace();
    const t = setInterval(fetchSpace, 120000);
    const guard = setTimeout(() => setLoading(false), 10000);
    return () => { clearInterval(t); clearTimeout(guard); };
  }, [fetchSpace]);

  const kp = typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : null;
  const ovalLat = typeof spaceData?.aurora_oval_lat === 'number'
    ? spaceData.aurora_oval_lat
    : (kp !== null ? Math.round((66.5 - kp * 2.8) * 10) / 10 : null);

  const ovalColor = ovalLat === null ? '#8b5cf6' : ovalLat < 55 ? '#ef4444' : ovalLat < 60 ? '#f97316' : '#8b5cf6';

  const buildRing = (lat: number): number[][] => {
    const pts: number[][] = [];
    for (let lon = -180; lon <= 180; lon += 5) {
      const lon360 = ((lon % 360) + 360) % 360;
      const offset = lon360 >= 240 && lon360 <= 300 ? -3 : 0;
      pts.push([lat + offset, lon]);
    }
    return pts;
  };

  const visibilityBands = ovalLat === null ? [] : [
    { label: 'High probability (>70%)', lat: ovalLat + 6, color: '#22c55e', fill: 0.28 },
    { label: 'Moderate (30–70%)', lat: ovalLat + 2, color: '#eab308', fill: 0.2 },
    { label: 'Low (<30%)', lat: ovalLat, color: ovalColor, fill: 0.14 }
  ];

  const initMap = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    containerRef.current = node;
    const map = L.map(node, { minZoom: 2, maxZoom: 6, worldCopyJump: true, zoomControl: true });
    map.setView([55, -20], 2);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©OpenStreetMap ©CartoDB', zIndex: 100, noWrap: false
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!map || !layer || ovalLat === null) return;
    layer.clearLayers();
    if (showZones) {
      visibilityBands.forEach(band => {
        const north = buildRing(band.lat);
        const south = buildRing(-band.lat).reverse();
        L.polygon(north, { color: band.color, weight: 1, fillColor: band.color, fillOpacity: band.fill, opacity: 0.7 }).addTo(layer);
        L.polygon(south, { color: band.color, weight: 1, fillColor: band.color, fillOpacity: band.fill, opacity: 0.7 }).addTo(layer);
      });
    }
    if (showOval) {
      L.polygon(buildRing(ovalLat), { color: ovalColor, weight: 2.5, fillColor: ovalColor, fillOpacity: 0.2 })
        .bindPopup(`<b>Auroral Oval Boundary</b><br/>Southernmost visibility: ${ovalLat}°<br/>Kp index: ${kp ?? 'N/A'}`)
        .addTo(layer);
      L.polygon(buildRing(-ovalLat), { color: ovalColor, weight: 2.5, fillColor: ovalColor, fillOpacity: 0.2 })
        .bindPopup(`<b>Southern Auroral Oval</b><br/>Northernmost visibility: ${-ovalLat}°`)
        .addTo(layer);
    }
    setTimeout(() => map.invalidateSize(), 100);
  }, [ovalLat, showOval, showZones, spaceData]);

  const windSpeed = typeof spaceData?.solar_wind_speed === 'number' ? spaceData.solar_wind_speed : null;
  const bz = typeof spaceData?.bz_gsm === 'number' ? spaceData.bz_gsm : (typeof spaceData?.imf_bz === 'number' ? spaceData.imf_bz : null);
  const density = typeof spaceData?.solar_wind_density === 'number' ? spaceData.solar_wind_density : null;
  const flux = typeof spaceData?.radio_flux_sfu === 'number' ? spaceData.radio_flux_sfu : null;

  const stormLevel = kp === null ? 'Awaiting telemetry' : kp >= 7 ? 'Severe (G3+)' : kp >= 6 ? 'Strong (G2)' : kp >= 5 ? 'Minor (G1)' : kp >= 4 ? 'Active' : 'Quiet';
  const stormColor = kp === null ? '#64748b' : kp >= 7 ? '#ef4444' : kp >= 6 ? '#f97316' : kp >= 5 ? '#eab308' : kp >= 4 ? '#38bdf8' : '#22c55e';

  const metric = (label: string, value: string, unit: string, offline: boolean) => (
    <div key={label} className="flex flex-col rounded-lg border border-slate-700/60 bg-slate-900/70 px-3 py-2">
      <span className="text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
      <span className={`text-lg font-semibold ${offline ? 'text-amber-400' : 'text-slate-100'}`}>
        {offline ? 'Sensor offline' : value}
        {!offline && unit ? <span className="ml-1 text-xs font-normal text-slate-400">{unit}</span> : null}
      </span>
    </div>
  );

  return (
    <div className="w-full flex flex-col gap-3 rounded-xl border border-slate-700/60 bg-slate-950/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles size={18} className="text-violet-400" />
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-200">Global Aurora Visibility Map</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowOval(p => !p)}
            className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors ${showOval ? 'border-violet-500 bg-violet-500/20 text-violet-200' : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'}`}
          >
            Aurora Oval {showOval ? 'On' : 'Off'}
          </button>
          <button
            onClick={() => setShowZones(p => !p)}
            className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors ${showZones ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200' : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'}`}
          >
            Visibility Zones {showZones ? 'On' : 'Off'}
          </button>
          <button
            onClick={fetchSpace}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300 hover:border-sky-500 hover:text-sky-300"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {metric('Kp Index', kp !== null ? kp.toFixed(1) : '--', '', kp === null)}
        {metric('Oval Latitude', ovalLat !== null ? `${ovalLat}` : '--', '°', ovalLat === null)}
        {metric('Solar Wind', windSpeed !== null ? `${Math.round(windSpeed)}` : '--', 'km/s', windSpeed === null)}
        {metric('IMF Bz', bz !== null ? bz.toFixed(1) : '--', 'nT', bz === null)}
        {metric('Plasma Density', density !== null ? density.toFixed(1) : '--', 'n/cc', density === null)}
      </div>

      <div className="relative w-full overflow-visible rounded-lg border border-slate-700/60">
        <div ref={initMap} style={{ height: '500px', width: '100%', maxHeight: '70vh', background: '#0b1120' }} />
        <div
          className="pointer-events-none absolute bottom-3 left-3 z-[1000] rounded-md border border-slate-700 bg-slate-950/90 px-3 py-2 text-[11px] leading-relaxed text-slate-300"
        >
          <div className="mb-1 font-semibold uppercase tracking-wider text-slate-400">Visibility Probability</div>
          <div className="flex items-center gap-2"><span className="inline-block h-2 w-4 rounded-sm" style={{ background: '#22c55e' }} /> High &gt;70% (poleward)</div>
          <div className="flex items-center gap-2"><span className="inline-block h-2 w-4 rounded-sm" style={{ background: '#eab308' }} /> Moderate 30–70%</div>
          <div className="flex items-center gap-2"><span className="inline-block h-2 w-4 rounded-sm" style={{ background: ovalColor }} /> Low &lt;30% (equatorward edge)</div>
          <div className="mt-1 text-slate-500">Oval boundary: {ovalLat !== null ? `${ovalLat}° geomagnetic` : 'awaiting Kp'}</div>
        </div>
        <div className="absolute right-3 top-3 z-[1000] rounded-md border px-3 py-1.5 text-xs font-semibold" style={{ borderColor: stormColor, color: stormColor, background: 'rgba(2,6,23,0.88)' }}>
          Geomagnetic: {stormLevel}
        </div>
        {loading && (
          <div className="absolute inset-0 z-[1100] flex items-center justify-center bg-slate-950/70">
            <div className="flex items-center gap-2 text-sm text-slate-300"><Loader2 size={16} className="animate-spin" /> Acquiring NOAA SWPC auroral telemetry…</div>
          </div>
        )}
        {!loading && ovalLat === null && (
          <div className="absolute bottom-3 right-3 z-[1000] rounded-md border border-amber-600/60 bg-slate-950/90 px-3 py-1.5 text-xs text-amber-400">
            Awaiting telemetry — auroral boundary unknown
          </div>
        )}
      </div>

      {error && <div className="rounded-md border border-amber-700/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">{error}</div>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>Oval computed live from NOAA planetary Kp: latitude = 66.5 − (Kp × 2.8), with −3° North American geomagnetic offset.</span>
        <span>F10.7 flux: {flux !== null ? `${flux.toFixed(1)} sfu` : 'sensor offline'}</span>
      </div>
    </div>
  );
};
export default SpaceWeatherLayoutCenterSpaceWea_02;