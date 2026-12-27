import React, { useCallback, useEffect, useRef, useState } from 'react';



const PlanetaryexplorerstarmapQwenBUse_08:  React.FC = () => {
  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [stars, setStars] = useState<any[]>([]);
  const [planets, setPlanets] = useState<any[]>([]);
  const [exoplanets, setExoplanets] = useState<any[]>([]);
  const [issData, setIssData] = useState<any>({});
  const [skyviewImage, setSkyviewImage] = useState<string | null>(null);
  const [skyviewError, setSkyviewError] = useState<string | null>(null);
  const [survey, setSurvey] = useState<string>('DSS2 Red');
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [personaAnalysis, setPersonaAnalysis] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const issMapRef = useRef<any>(null);
  const issMarkerRef = useRef<any>(null);
  const isDragging = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const coordsRef = useRef({ lat: 40.7128, lon: -74.0060 });
  const skyviewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const CONSTELLATIONS = [
    { name: 'Orion', stars: [{name:'Betelgeuse',ra:5.92,dec:7.4},{name:'Bellatrix',ra:5.42,dec:6.3},{name:'Mintaka',ra:5.53,dec:0.3},{name:'Alnilam',ra:5.60,dec:-1.2},{name:'Alnitak',ra:5.68,dec:-1.9},{name:'Rigel',ra:5.24,dec:-8.2}], lines:[[0,1],[1,2],[2,3],[3,4],[4,5],[2,5]] },
    { name: 'Ursa Major', stars: [{name:'Dubhe',ra:11.06,dec:61.8},{name:'Merak',ra:11.03,dec:56.4},{name:'Phecda',ra:11.9,dec:53.7},{name:'Megrez',ra:12.26,dec:57.0},{name:'Alioth',ra:12.9,dec:55.96},{name:'Mizar',ra:13.4,dec:54.9},{name:'Alkaid',ra:13.79,dec:49.3}], lines:[[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,6]] },
    { name: 'Cassiopeia', stars: [{name:'Caph',ra:0.15,dec:59.1},{name:'Schedar',ra:0.67,dec:56.5},{name:'Gamma Cas',ra:0.95,dec:60.7},{name:'Ruchbah',ra:1.43,dec:60.2},{name:'Segin',ra:1.91,dec:63.7}], lines:[[0,1],[1,2],[2,3],[3,4]] }
  ];

  const computeLST = (observerLon: number) => {
    const now = new Date();
    const jd = now.getTime() / 86400000 + 2440587.5;
    const t = (jd - 2451545.0) / 36525.0;
    let lst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t;
    lst = ((lst % 360) + 360) % 360;
    lst = ((lst + observerLon) % 360 + 360) % 360;
    return lst;
  };

  const projectStar = (ra: number, dec: number, cw: number, ch: number) => {
    const raDeg = typeof ra === 'number' ? (ra > 180 ? ra : ra * 15) : 0;
    const x = ((raDeg / 360) * cw + panX) * zoom;
    const y = (((90 - dec) / 180) * ch + panY) * zoom;
    return { x, y };
  };

  const fetchAll = useCallback(async (targetLat?: number, targetLon?: number) => {
    const useLat = targetLat ?? coordsRef.current.lat;
    const useLon = targetLon ?? coordsRef.current.lon;
    setLoading(true);
    setError(null);
    try {
      const base = '/api/weather_and_planetary_intelligence';
      const [starsRes, planetsRes, exoRes] = await Promise.allSettled([
        fetch(`${base}/astronomy/stars`),
        fetch(`${base}/astronomy/planets?lat=${useLat}&lon=${useLon}`),
        fetch(`${base}/astronomy/exoplanets`)
      ]);
      if (starsRes.status === 'fulfilled' && starsRes.value.ok) {
        const d = await starsRes.value.json();
        setStars(Array.isArray(d.stars) ? d.stars : Array.isArray(d) ? d : []);
      } else { setStars([]); }
      if (planetsRes.status === 'fulfilled' && planetsRes.value.ok) {
        setPlanets(Array.isArray(d.planets) ? d.planets : []);
        if (d.persona_analysis) setPersonaAnalysis(d.persona_analysis);
      } else { setPlanets([]); }
      if (exoRes.status === 'fulfilled' && exoRes.value.ok) {
        setExoplanets(Array.isArray(d.exoplanets) ? d.exoplanets : Array.isArray(d) ? d : []);
      } else { setExoplanets([]); }
      const lst = computeLST(useLon);
      await fetchSkyview(lst, useLat, 60.0, survey);
    } catch (e: any) {
      setError(e?.message || 'Data acquisition failed');
    } finally {
      setLoading(false);
    }
  }, [survey]);

  const fetchSkyview = async (centerRa: number, centerDec: number, fov: number, sv: string) => {
    setSkyviewError(null);
    const sources = [
      `${base}/astronomy/skyview?ra=${centerRa}&dec=${centerDec}&fov=${fov}&survey=${encodeURIComponent(sv)}`,
      `${base}/astronomy/skyview?ra=${centerRa}&dec=${centerDec}&fov=${fov}&survey=DSS2%20Blue`,
    ];
    for (let i = 0; i < sources.length; i++) {
      try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(sources[i], { signal: controller.signal });
        clearTimeout(tid);
        if (res.ok) {
          const data = await res.json();
          if (data.image_url && data.image_url.startsWith('data:image')) {
            setSkyviewImage(data.image_url);
            return;
          }
        }
      } catch {}
    }
    setSkyviewImage(null);
    setSkyviewError(`Deep sky imagery unavailable — attempted ${sources.length} sources`);
  };

  const fetchISS = useCallback(async () => {
    try {
      if (res.ok) {
        setIssData(d);
        if (issMarkerRef.current && issMapRef.current) {
          const la = parseFloat(d.latitude || d.lat || 0);
          const lo = parseFloat(d.longitude || d.lon || 0);
          if (la && lo) issMarkerRef.current.setLatLng([la, lo]);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: la, lon: lo };
        setLat(la);
        setLon(lo);
        fetchAll(la, lo);
      },
      () => {
        coordsRef.current = { lat: 40.7128, lon: -74.0060 };
        setLat(40.7128);
        setLon(-74.0060);
        setLocationError('Location access denied — using default coordinates');
        fetchAll(40.7128, -74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    return () => clearTimeout(t);
  }, [loading]);

  useEffect(() => {
    fetchISS();
    const id = setInterval(fetchISS, 5000);
    return () => clearInterval(id);
  }, [fetchISS]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;

    const draw = () => {
      ctx.fillStyle = '#0a0e1a';
      ctx.fillRect(0, 0, cw, ch);

      if (skyviewImage) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, cw, ch);
          drawOverlays(ctx, cw, ch);
        };
        img.src = skyviewImage;
      } else {
        drawOverlays(ctx, cw, ch);
      }
    };

    const drawOverlays = (c: CanvasRenderingContext2D, w: number, h: number) => {
      // Constellation lines
      CONSTELLATIONS?.forEach(con => {
        con.lines?.forEach(([a, b]) => {
          const s1 = con.stars[a];
          const s2 = con.stars[b];
          const p1 = projectStar(s1.ra, s1.dec, w, h);
          const p2 = projectStar(s2.ra, s2.dec, w, h);
          c.beginPath();
          c.strokeStyle = 'rgba(100,150,255,0.35)';
          c.lineWidth = 1;
          c.moveTo(p1.x, p1.y);
          c.lineTo(p2.x, p2.y);
          c.stroke();
        });
        con.stars?.forEach(s => {
          const p = projectStar(s.ra, s.dec, w, h);
          c.beginPath();
          c.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
          c.fillStyle = '#8bb8ff';
          c.fill();
          c.fillStyle = '#94a3b8';
          c.font = '9px sans-serif';
          c.fillText(s.name, p.x + 4, p.y - 4);
        });
      });

      // Gaia stars
      (Array.isArray(stars) ? stars : []).forEach((s: any) => {
        const ra = typeof s.ra === 'number' ? s.ra : 0;
        const dec = typeof s.dec === 'number' ? s.dec : 0;
        const mag = typeof s.mag === 'number' ? s.mag : 5;
        const bp_rp = typeof s.color_index === 'number' ? s.color_index : 0.5;
        if (p.x < -50 || p.x > w + 50 || p.y < -50 || p.y > h + 50) return;
        const r = Math.max(0.5, 3.5 - mag * 0.4);
        const color = bp_rp < 0.5 ? '#cce0ff' : bp_rp <= 1.2 ? '#fff5e0' : '#ffaa55';
        c.beginPath();
        c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fillStyle = color;
        c.fill();
      });

      // Planets
      (Array.isArray(planets) ? planets : []).forEach((p: any) => {
        const pos = projectStar(ra, dec, w, h);
        if (pos.x < -50 || pos.x > w + 50 || pos.y < -50 || pos.y > h + 50) return;
        const planetColors: Record<string, string> = { Mercury:'#b0b0b0', Venus:'#ffd700', Mars:'#ff4500', Jupiter:'#daa520', Saturn:'#f4a460', Uranus:'#4fc3f7', Neptune:'#1565c0' };
        c.beginPath();
        c.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
        c.fillStyle = planetColors[p.name] || '#ffffff';
        c.fill();
        c.strokeStyle = '#ffffff44';
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = '#e2e8f0';
        c.font = 'bold 10px sans-serif';
        c.fillText(p.name, pos.x + 8, pos.y + 4);
      });
    };

    draw();
  }, [stars, planets, skyviewImage, zoom, panX, panY]);

  useEffect(() => {
    if (!canvas) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setZoom(z => Math.max(0.1, Math.min(3, z * (e.deltaY < 0 ? 1.1 : 0.9))));
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    lastMousePos.current = { x: e.clientX, y: e.clientY };
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastMousePos.current.x;
    const dy = e.clientY - lastMousePos.current.y;
    setPanX(px => px + dx);
    setPanY(py => py + dy);
    lastMousePos.current = { x: e.clientX, y: e.clientY };
    if (skyviewDebounceRef.current) clearTimeout(skyviewDebounceRef.current);
    skyviewDebounceRef.current = setTimeout(() => {
      fetchSkyview(lst, coordsRef.current.lat, 60.0 / zoom, survey);
    }, 500);
  };
  const handleMouseUp = () => { isDragging.current = false; };

  useEffect(() => {
    if (!issMapRef.current) return;
    const container = document.getElementById('iss-map-container');
    if (!container) return;
    const map = (window as any).L?.map(container, { zoomControl: false, scrollWheelZoom: false }).setView([20, 0], 2);
    (window as any).L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB', maxHeight: '70vh'
    }).addTo(map);
    const icon = (window as any).L.divIcon({ html: '<div style="font-size:24px">🛰️</div>', className: '', iconSize: [30, 30] });
    const marker = (window as any).L.marker([0, 0], { icon, interactive: false }).addTo(map);
    issMapRef.current = map;
    issMarkerRef.current = marker;
    setTimeout(() => map.invalidateSize(), 150);
    return () => { map.remove(); issMapRef.current = null; issMarkerRef.current = null; };
  }, []);

  const surveys = ['DSS2 Red', 'DSS2 Blue', '2MASS-K', 'RASS-Int'];

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400 text-lg">Acquiring Deep Sky Imagery...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100 p-4 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Telescope size={28} className="text-blue-400" />
            Planetary Explorer & Star Map
          </h1>
          <p className="text-sm text-slate-400 mt-1">Real-time celestial observations • ESA Gaia DR3 • NASA SkyView</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={survey}
            onChange={(e) => { setSurvey(e.target.value); const lst = computeLST(lon); fetchSkyview(lst, lat, 60.0, e.target.value); }}
            className="bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-sm text-slate-200"
          >
            {(Array.isArray(surveys) ? surveys : []).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <button onClick={() => fetchAll()} className="bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded text-sm font-medium">
            Refresh All
          </button>
        </div>
      </div>

      {/* Location Error Banner */}
      {locationError && (
        <div className="bg-amber-900/30 border border-amber-700 rounded-lg px-4 py-2 text-amber-300 text-sm">
          📍 {locationError}
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button onClick={() => fetchAll()} className="bg-red-700 hover:bg-red-600 px-3 py-1 rounded text-xs font-medium">Retry</button>
        </div>
      )}

      {/* Star Map Canvas */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
        <canvas
          ref={canvasRef}
          width={1200}
          height={500}
          style={{ height: '500px', width: '100%', cursor: isDragging.current ? 'grabbing' : 'grab' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
        {!skyviewImage && !skyviewError && (
          <div className="absolute bottom-4 left-4 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded">Loading deep sky imagery...</div>
        )}
        {!loading && !skyviewImage && skyviewError && (
          <div className="absolute bottom-4 left-4 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded">
            Deep sky imagery unavailable — showing star chart only
          </div>
        )}
        <div className="absolute top-3 right-3 flex flex-col gap-1">
          <button onClick={() => setZoom(z => Math.min(3, z * 1.2))} className="bg-slate-800/90 hover:bg-slate-700 w-8 h-8 rounded flex items-center justify-center text-lg font-bold">+</button>
          <button onClick={() => setZoom(z => Math.max(0.1, z / 1.2))} className="bg-slate-800/90 hover:bg-slate-700 w-8 h-8 rounded flex items-center justify-center text-lg font-bold">−</button>
          <button onClick={() => { setZoom(1); setPanX(0); setPanY(0); }} className="bg-slate-800/90 hover:bg-slate-700 w-8 h-8 rounded flex items-center justify-center text-xs">⟲</button>
        </div>
        <div className="absolute top-3 left-3 text-xs text-slate-400 bg-slate-900/70 px-2 py-1 rounded">
          Zoom: {typeof zoom === 'number' ? zoom.toFixed(1) : '1.0'}× • Stars: {(Array.isArray(stars) ? stars : []).length} • Planets: {(Array.isArray(planets) ? planets : []).length}
        </div>
      </div>

      {/* Solar System Positions */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 p-5">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
          <Globe2 size={20} className="text-amber-400" />
          Solar System Positions
        </h2>
        {(Array.isArray(planets) ? planets : []).length === 0 ? (
          <p className="text-slate-500 text-sm">Planet position data loading...</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {(Array.isArray(planets) ? planets : []).map((p: any, i: number) => (
              <div key={i} className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50 hover:border-blue-600/50 transition-colors">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: p.name === 'Mercury' ? '#b0b0b0' : p.name === 'Venus' ? '#ffd700' : p.name === 'Mars' ? '#ff4500' : p.name === 'Jupiter' ? '#daa520' : p.name === 'Saturn' ? '#f4a460' : p.name === 'Uranus' ? '#4fc3f7' : '#1565c0' }}></div>
                  <span className="font-semibold text-sm">{p.name}</span>
                </div>
                <div className="space-y-1 text-xs text-slate-400">
                  <div>RA: {typeof p.ra === 'number' ? p.ra.toFixed(2) : 'N/A'}°</div>
                  <div>Dec: {typeof p.dec === 'number' ? p.dec.toFixed(2) : 'N/A'}°</div>
                  <div>Mag: {typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : 'N/A'}</div>
                  <div>Rise: {p.rise_time || 'N/A'}</div>
                  <div>Set: {p.set_time || 'N/A'}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {personaAnalysis && (
          <div className="mt-4 bg-slate-800/40 rounded-lg p-4 border border-slate-700/50">
            <div className="flex items-center gap-2 mb-2">
              <Star size={14} className="text-purple-400" />
              <span className="text-xs font-semibold text-purple-300 uppercase tracking-wide">Bonnie Kensington — Astronomical Analysis</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{personaAnalysis}</p>
          </div>
        )}
      </div>

      {/* ISS Live Track */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 p-5">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
          <Satellite size={20} className="text-cyan-400" />
          ISS Live Ground Track
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <div id="iss-map-container" style={{ height: '240px', width: '100%', maxHeight: '70vh' }} className="rounded-lg border border-slate-700"></div>
          </div>
          <div className="space-y-3">
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50">
              <div className="text-xs text-slate-500 mb-1">Current Position</div>
              <div className="text-sm text-slate-200">
                Lat: {typeof issData.latitude === 'string' || typeof issData.latitude === 'number' ? issData.latitude : 'N/A'}°<br/>
                Lon: {typeof issData.longitude === 'string' || typeof issData.longitude === 'number' ? issData.longitude : 'N/A'}°
              </div>
            </div>
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50">
              <div className="text-xs text-slate-500 mb-1">Velocity</div>
              <div className="text-sm text-slate-200">{typeof issData.velocity === 'number' ? issData.velocity.toFixed(0) : 'N/A'} km/h</div>
            </div>
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50">
              <div className="text-xs text-slate-500 mb-1">Altitude</div>
              <div className="text-sm text-slate-200">{typeof issData.altitude === 'number' ? issData.altitude.toFixed(1) : 'N/A'} km</div>
            </div>
            <div className="bg-slate-800/60 rounded-lg p-3 border border-slate-700/50">
              <div className="text-xs text-slate-500 mb-1">Last Update</div>
              <div className="text-sm text-slate-200">{issData.timestamp_utc || 'Awaiting telemetry'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Exoplanet Archive */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 p-5">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
          <Orbit size={20} className="text-green-400" />
          Exoplanet Archive — NASA TAP Service
        </h2>
        {(Array.isArray(exoplanets) ? exoplanets : []).length === 0 ? (
          <p className="text-slate-500 text-sm">No exoplanet data available — archive may be syncing.</p>
        ) : (
          <div className="max-h-[500px] overflow-y-auto space-y-2 pr-2">
            {(Array.isArray(exoplanets) ? exoplanets : []).map((exo: any, i: number) => (
              <div key={i} className="bg-slate-800/50 rounded-lg p-3 border border-slate-700/40 hover:border-green-600/40 transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold text-sm text-green-300">{exo.name || 'Unknown'}</span>
                    <span className="text-xs text-slate-500 ml-2">Host: {exo.host_star || 'N/A'}</span>
                  </div>
                  <span className="text-xs bg-slate-700/50 px-2 py-0.5 rounded text-slate-400">
                    {typeof exo.year_discovered === 'number' ? exo.year_discovered : 'N/A'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400">
                  <span>Radius: {typeof exo.radius_earth === 'number' ? exo.radius_earth.toFixed(2) : 'N/A'} R⊕</span>
                  <span>Mass: {typeof exo.mass_earth === 'number' ? exo.mass_earth.toFixed(1) : 'N/A'} M⊕</span>
                  <span>Period: {typeof exo.orbital_period_days === 'number' ? exo.orbital_period_days.toFixed(2) : 'N/A'} days</span>
                  <span>Distance: {typeof exo.distance_ly === 'number' ? exo.distance_ly.toFixed(1) : 'N/A'} ly</span>
                  <span className="text-slate-500">{exo.discovered_by || ''}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Magnitude Distribution Chart */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 p-5">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
          <BarChart2 size={20} className="text-indigo-400" />
          Star Magnitude Distribution (Gaia DR3)
        </h2>
        {(() => {
          const validStars = (Array.isArray(stars) ? stars : []).filter((s: any) => typeof s.mag === 'number');
          if (validStars.length === 0) return <p className="text-slate-500 text-sm">No magnitude data available for histogram.</p>;
          const bins: Record<string, number> = {};
          validStars?.forEach((s: any) => {
            const bin = Math.floor(s.mag);
            const label = `${bin}–${bin + 1}`;
            bins[label] = (bins[label] || 0) + 1;
          });
          const chartData = Object.entries(bins).sort((a, b) => a[0].localeCompare(b[0])).map(([label, count]) => ({ label, count }));
          if (chartData.length === 0) return <p className="text-slate-500 text-sm">Insufficient data for chart.</p>;
          return (
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8 }} labelStyle={{ color: '#e2e8f0' }} />
                  <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          );
        })()}
      </div>

      {/* Footer info */}
      <div className="text-center text-xs text-slate-600 pb-4 border-t border-slate-800 pt-4">
        Data sources: ESA Gaia DR3 • NASA SkyView • NASA Exoplanet Archive • Open-Notify ISS API • ephem planetary positions
      </div>
    </div>
  );
};
export default PlanetaryexplorerstarmapQwenBUse_08;