import React, { useCallback, useEffect, useRef, useState } from 'react';
const SkymapQwenIsNeverAChat_01:  React.FC = () => {
  const [stars, setStars] = useState<any[]>([]);
  const [planets, setPlanets] = useState<any[]>([]);
  const [skyviewImage, setSkyviewImage] = useState<string | null>(null);
  const [exoplanets, setExoplanets] = useState<any[]>([]);
  const [issPos, setIssPos] = useState<{lat: number; lon: number} | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<any>(null);
  const issMarkerRef = useRef<any>(null);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({x: 0, y: 0});

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [starsRes, planetsRes, skyviewRes, exoRes, issRes] = await Promise.allSettled([
        fetch('/api/weather_and_planetary_intelligence/astronomy/stars'),
        fetch('/api/weather_and_planetary_intelligence/astronomy/planets'),
        fetch('/api/weather_and_planetary_intelligence/astronomy/skyview?ra=83.63&dec=22.0&fov=60&survey=DSS2%20Red'),
        fetch('/api/weather_and_planetary_intelligence/astronomy/exoplanets'),
        fetch('http://api.open-notify.org/iss-now.json')
      ]);
      if (starsRes.status === 'fulfilled' && starsRes.value.ok) {
        const d = await starsRes.value.json();
        setStars(Array.isArray(d) ? d : []);
      }
      if (planetsRes.status === 'fulfilled' && planetsRes.value.ok) {
        const d = await planetsRes.value.json();
        setPlanets(Array.isArray(d) ? d : []);
      }
      if (skyviewRes.status === 'fulfilled' && skyviewRes.value.ok) {
        const d = await skyviewRes.value.json();
        if (d.image_url) setSkyviewImage(d.image_url);
      }
      if (exoRes.status === 'fulfilled' && exoRes.value.ok) {
        const d = await exoRes.value.json();
        setExoplanets(Array.isArray(d) ? d : []);
      }
      if (issRes.status === 'fulfilled' && issRes.value.ok) {
        const d = await issRes.value.json();
        if (d.iss_position) {
          setIssPos({lat: parseFloat(d.iss_position.latitude), lon: parseFloat(d.iss_position.longitude)});
        }
      }
    } catch (e: any) {
      setError(e.message || 'Data acquisition failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const getStarColor = (bpRp: number): string => {
    if (bpRp < 0.5) return '#cce0ff';
    if (bpRp < 1.2) return '#fff5e0';
    return '#ffaa55';
  };

  const projectRA = (ra: number, w: number): number => ((ra / 360) * w + panX) * zoom;
  const projectDec = (dec: number, h: number): number => (((90 - dec) / 180) * h + panY) * zoom;

  const redrawCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0a0e1a';
    ctx.fillRect(0, 0, w, h);
    if (skyviewImage) {
      const img = new Image();
      img.onload = () => { ctx.drawImage(img, 0, 0, w, h); };
      img.src = skyviewImage;
    }
    (Array.isArray(stars) ? stars : []).forEach((s: any) => {
      const x = projectRA(s.ra, w);
      const y = projectDec(s.dec, h);
      if (x < -50 || x > w + 50 || y < -50 || y > h + 50) return;
      const r = Math.max(0.5, 3.5 - (s.mag || 5) * 0.4);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = getStarColor(s.color_index || 0.5);
      ctx.fill();
    });
    (Array.isArray(planets) ? planets : []).forEach((p: any) => {
      const x = projectRA(p.ra, w);
      const y = projectDec(p.dec, h);
      if (x < -50 || x > w + 50 || y < -50 || y > h + 50) return;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '10px monospace';
      ctx.fillText(p.name || '', x + 8, y + 4);
    });
  }, [stars, planets, skyviewImage, zoom, panX, panY]);

  useEffect(() => { redrawCanvas(); }, [redrawCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wheelHandler = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setZoom(z => Math.max(0.1, Math.min(5, z * (e.deltaY < 0 ? 1.1 : 0.9))));
    };
    canvas.addEventListener('wheel', wheelHandler, {passive: false});
    return () => canvas.removeEventListener('wheel', wheelHandler);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    dragStart.current = {x: e.clientX - panX, y: e.clientY - panY};
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPanX(e.clientX - dragStart.current.x);
    setPanY(e.clientY - dragStart.current.y);
  };

  const handleMouseUp = () => setIsDragging(false);

  useEffect(() => {
    if (!mapRef.current || !issPos) return;
    if (issMarkerRef.current) {
      issMarkerRef.current.setLatLng([issPos.lat, issPos.lon]);
    } else {
      issMarkerRef.current = L.marker([issPos.lat, issPos.lon], {interactive: false}).addTo(mapRef.current)
        .bindPopup('ISS Current Position');
    }
  }, [issPos]);

  useEffect(() => {
    if (!mapRef.current) return;
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  const constellationLines = [
    {name: 'Orion', stars: [{ra: 88.79, dec: 7.4}, {ra: 78.63, dec: -8.2}, {ra: 81.28, dec: 6.3}, {ra: 85.19, dec: -1.9}, {ra: 84.05, dec: -1.2}, {ra: 83.0, dec: 0.3}]},
    {name: 'Ursa Major', stars: [{ra: 165.93, dec: 61.75}, {ra: 165.46, dec: 56.38}, {ra: 178.46, dec: 53.69}, {ra: 183.86, dec: 57.03}, {ra: 193.51, dec: 55.96}, {ra: 200.98, dec: 54.93}, {ra: 206.89, dec: 49.31}]},
    {name: 'Cassiopeia', stars: [{ra: 10.12, dec: 56.54}, {ra: 2.29, dec: 59.15}, {ra: 14.25, dec: 60.72}, {ra: 21.45, dec: 60.24}, {ra: 28.6, dec: 63.67}]}
  ];

  return (
    <div className="w-full min-h-screen bg-gray-950 text-white overflow-y-auto" style={{minHeight: '100vh'}}>
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Globe2 size={24} className="text-blue-400" />
            Planetary & Star Map
          </h1>
          <button onClick={fetchData} className="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
            Refresh Data
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
            {error} — <button onClick={fetchData} className="underline">Retry</button>
          </div>
        )}

        {loading && (
          <div className="mb-4 p-3 bg-blue-900/30 border border-blue-700 rounded-lg text-blue-300 text-sm flex items-center gap-2">
            <Loader2 size={16} className="animate-spin" />
            Acquiring deep sky imagery and star catalog...
          </div>
        )}

        {!loading && !skyviewImage && (
          <div className="mb-4 p-2 bg-yellow-900/30 border border-yellow-700 rounded-lg text-yellow-300 text-xs">
            Deep sky imagery unavailable — showing star chart only
          </div>
        )}

        <div className="relative rounded-xl overflow-hidden border border-gray-700 mb-6" style={{height: '500px'}}>
          <canvas
            ref={canvasRef}
            width={1200}
            height={500}
            className="w-full h-full cursor-move"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          />
          <div className="absolute top-3 left-3 bg-black/70 px-3 py-1 rounded text-xs text-gray-300">
            Stars: {(Array.isArray(stars) ? stars.length : 0)} | Planets: {(Array.isArray(planets) ? planets.length : 0)} | Zoom: {zoom.toFixed(1)}x
          </div>
          <div className="absolute bottom-3 right-3 flex flex-col gap-1">
            <button onClick={() => setZoom(z => Math.min(5, z * 1.2))} className="w-8 h-8 bg-gray-800/80 rounded flex items-center justify-center text-lg hover:bg-gray-700">+</button>
            <button onClick={() => setZoom(z => Math.max(0.1, z * 0.8))} className="w-8 h-8 bg-gray-800/80 rounded flex items-center justify-center text-lg hover:bg-gray-700">−</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="bg-gray-900 rounded-xl border border-gray-700 p-4">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <Navigation2 size={18} className="text-green-400" />
              ISS Live Track
            </h2>
            <div ref={(node: HTMLDivElement | null) => {
              if (node && !mapRef.current) {
                mapRef.current = L.map(node, {zoomControl: false, scrollWheelZoom: false}).setView([0, 0], 2);
                L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                  attribution: '©CartoDB', maxZoom: 6
                }).addTo(mapRef.current);
                setTimeout(() => mapRef.current?.invalidateSize(), 150);
              }
            }} style={{height: '250px', width: '100%', borderRadius: '8px'}} />
            {issPos && (
              <div className="mt-2 text-xs text-gray-400">
                Lat: {issPos.lat.toFixed(4)}° | Lon: {issPos.lon.toFixed(4)}°
              </div>
            )}
          </div>

          <div className="bg-gray-900 rounded-xl border border-gray-700 p-4">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <Disc size={18} className="text-amber-400" />
              Solar System Positions
            </h2>
            <div className="space-y-2 max-h-[250px] overflow-y-auto">
              {(Array.isArray(planets) ? planets : []).map((p: any, i: number) => (
                <div key={i} className="flex items-center justify-between p-2 bg-gray-800 rounded-lg">
                  <span className="font-medium text-amber-300">{p.name}</span>
                  <span className="text-xs text-gray-400">
                    RA: {typeof p.ra === 'number' ? p.ra.toFixed(2) : 'N/A'}° | Dec: {typeof p.dec === 'number' ? p.dec.toFixed(2) : 'N/A'}° | Mag: {typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : 'N/A'}
                  </span>
                </div>
              ))}
              {(!Array.isArray(planets) || planets.length === 0) && (
                <div className="text-gray-500 text-sm">No planet data available</div>
              )}
            </div>
          </div>
        </div>

        <div className="bg-gray-900 rounded-xl border border-gray-700 p-4">
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Library size={18} className="text-purple-400" />
            Exoplanet Archive
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[400px] overflow-y-auto">
            {(Array.isArray(exoplanets) ? exoplanets : []).slice(0, 30).map((ex: any, i: number) => (
              <div key={i} className="p-3 bg-gray-800 rounded-lg border border-gray-700 hover:border-purple-500 transition-colors">
                <div className="font-medium text-purple-300 text-sm truncate">{ex.name || 'Unknown'}</div>
                <div className="text-xs text-gray-400 mt-1 space-y-0.5">
                  <div>Host: {ex.host_star || 'N/A'}</div>
                  <div>Radius: {typeof ex.radius_earth === 'number' ? ex.radius_earth.toFixed(2) : 'N/A'} R⊕</div>
                  <div>Distance: {typeof ex.distance_ly === 'number' ? ex.distance_ly.toFixed(1) : 'N/A'} ly</div>
                  <div>Year: {ex.year_discovered || 'N/A'}</div>
                </div>
              </div>
            ))}
            {(!Array.isArray(exoplanets) || exoplanets.length === 0) && (
              <div className="col-span-full text-gray-500 text-sm">Awaiting archive sync...</div>
            )}
          </div>
        </div>

        <div className="mt-6 bg-gray-900 rounded-xl border border-gray-700 p-4">
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Beaker size={18} className="text-cyan-400" />
            AI Analysis
          </h2>
          <button
            onClick={async () => {
              try {
                const res = await fetch('/api/chat/chat', {
                  method: 'POST',
                  headers: {'Content-Type': 'application/json'},
                  body: JSON.stringify({
                    message: `Analyze current astronomical conditions. Stars loaded: ${stars.length}. Planets visible: ${planets.map((p:any)=>p.name).join(', ')}. ISS at: ${issPos ? `${issPos.lat.toFixed(2)},${issPos.lon.toFixed(2)}` : 'unknown'}. Provide a brief celestial observation summary.`,
                    model: 'default'
                  })
                });
                if (res.ok) {
                  const d = await res.json();
                  setSelectedNode(d.response || d.message || 'Analysis complete');
                }
              } catch {}
            }}
            className="px-4 py-2 bg-cyan-600 rounded-lg hover:bg-cyan-700 transition-colors text-sm font-medium"
          >
            Generate Celestial Summary
          </button>
          {selectedNode && (
            <div className="mt-3 p-3 bg-gray-800 rounded-lg text-sm text-gray-300 whitespace-pre-wrap">
              {selectedNode}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default SkymapQwenIsNeverAChat_01;