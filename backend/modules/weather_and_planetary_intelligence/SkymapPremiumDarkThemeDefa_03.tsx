import React, { useCallback, useEffect, useRef, useState } from 'react';
const SkymapPremiumDarkThemeDefa_03:  React.FC = () => {
  const [stars, setStars] = useState<any[]>([]);
  const [planets, setPlanets] = useState<any[]>([]);
  const [skyviewImage, setSkyviewImage] = useState<string | null>(null);
  const [skyviewError, setSkyviewError] = useState<string | null>(null);
  const [exoplanets, setExoplanets] = useState<any[]>([]);
  const [issPosition, setIssPosition] = useState<{lat: number; lon: number} | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedConstellation, setSelectedConstellation] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'sky' | 'planets' | 'exoplanets'>('sky');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  const CONSTELLATIONS: Record<string, { stars: { name: string; ra: number; dec: number; mag: number }[]; lines: [number, number][] }> = {
    Orion: {
      stars: [
        { name: 'Betelgeuse', ra: 88.79, dec: 7.41, mag: 0.5 },
        { name: 'Rigel', ra: 78.63, dec: -8.2, mag: 0.13 },
        { name: 'Bellatrix', ra: 81.28, dec: 6.35, mag: 1.64 },
        { name: 'Alnitak', ra: 85.19, dec: -1.94, mag: 1.74 },
        { name: 'Alnilam', ra: 84.05, dec: -1.2, mag: 1.69 },
        { name: 'Mintaka', ra: 83.0, dec: 0.3, mag: 2.25 },
      ],
      lines: [[0, 2], [2, 5], [5, 3], [3, 4], [4, 5], [4, 1], [1, 0]],
    },
    'Ursa Major': {
      stars: [
        { name: 'Dubhe', ra: 165.93, dec: 61.75, mag: 1.81 },
        { name: 'Merak', ra: 165.46, dec: 56.38, mag: 2.34 },
        { name: 'Phecda', ra: 178.46, dec: 53.69, mag: 2.41 },
        { name: 'Megrez', ra: 183.86, dec: 57.03, mag: 3.32 },
        { name: 'Alioth', ra: 193.51, dec: 55.96, mag: 1.76 },
        { name: 'Mizar', ra: 200.98, dec: 54.93, mag: 2.04 },
        { name: 'Alkaid', ra: 206.89, dec: 49.31, mag: 1.85 },
      ],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]],
    },
    Cassiopeia: {
      stars: [
        { name: 'Schedar', ra: 10.13, dec: 56.54, mag: 2.24 },
        { name: 'Caph', ra: 2.29, dec: 59.15, mag: 2.28 },
        { name: 'Gamma Cas', ra: 14.18, dec: 60.72, mag: 2.39 },
        { name: 'Ruchbah', ra: 21.45, dec: 60.24, mag: 2.68 },
        { name: 'Segin', ra: 28.6, dec: 63.67, mag: 3.35 },
      ],
      lines: [[1, 0], [0, 2], [2, 3], [3, 4]],
    },
  };

  const starColorFromIndex = (bp_rp: number): string => {
    if (bp_rp < 0.5) return '#cce0ff';
    if (bp_rp < 1.2) return '#fff5e0';
    return '#ffaa55';
  };

  const fetchAllData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [starsRes, planetsRes, skyviewRes, exoRes, issRes] = await Promise.allSettled([
        fetch('/api/weather_and_planetary_intelligence/astronomy/stars'),
        fetch('/api/weather_and_planetary_intelligence/astronomy/planets'),
        fetch('/api/weather_and_planetary_intelligence/astronomy/skyview?ra=88.79&dec=7.41&fov=60&survey=DSS2%20Red'),
        fetch('/api/weather_and_planetary_intelligence/astronomy/exoplanets'),
        fetch('http://api.open-notify.org/iss-now.json'),
      ]);

      if (starsRes.status === 'fulfilled' && starsRes.value.ok) {
        const d = await starsRes.value.json();
        setStars(Array.isArray(d) ? d : Array.isArray(d?.stars) ? d.stars : []);
      }
      if (planetsRes.status === 'fulfilled' && planetsRes.value.ok) {
        const d = await planetsRes.value.json();
        setPlanets(Array.isArray(d) ? d : Array.isArray(d?.planets) ? d.planets : []);
      }
      if (skyviewRes.status === 'fulfilled' && skyviewRes.value.ok) {
        const d = await skyviewRes.value.json();
        if (d.image_url) {
          setSkyviewImage(d.image_url);
          setSkyviewError(null);
        } else {
          setSkyviewImage(null);
          setSkyviewError('Deep sky imagery temporarily unavailable');
        }
      } else {
        setSkyviewError('Deep sky imagery source unreachable');
      }
      if (exoRes.status === 'fulfilled' && exoRes.value.ok) {
        const d = await exoRes.value.json();
        setExoplanets(Array.isArray(d) ? d : Array.isArray(d?.exoplanets) ? d.exoplanets : []);
      }
      if (issRes.status === 'fulfilled' && issRes.value.ok) {
        const d = await issRes.value.json();
        if (d?.iss_position) {
          setIssPosition({ lat: parseFloat(d.iss_position.latitude), lon: parseFloat(d.iss_position.longitude) });
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load astronomical data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAllData(); }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      fetch('http://api.open-notify.org/iss-now.json')
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d?.iss_position) setIssPosition({ lat: parseFloat(d.iss_position.latitude), lon: parseFloat(d.iss_position.longitude) }); })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (skyviewImage) {
      const img = new Image();
      img.onload = () => { ctx.drawImage(img, 0, 0, w, h); };
      img.src = skyviewImage;
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0a0e1a');
      grad.addColorStop(1, '#141b2d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    const projectRA = (ra: number): number => ((ra / 360) * w + panX) * zoom;
    const projectDec = (dec: number): number => (((90 - dec) / 180) * h + panY) * zoom;

    Object.entries(CONSTELLATIONS).forEach(([name, con]) => {
      const isSelected = selectedConstellation === name;
      ctx.strokeStyle = isSelected ? 'rgba(96, 165, 250, 0.8)' : 'rgba(96, 165, 250, 0.3)';
      ctx.lineWidth = isSelected ? 1.5 : 0.8;
      con.lines.forEach(([i, j]) => {
        const s1 = con.stars[i];
        const s2 = con.stars[j];
        ctx.beginPath();
        ctx.moveTo(projectRA(s1.ra), projectDec(s1.dec));
        ctx.lineTo(projectRA(s2.ra), projectDec(s2.dec));
        ctx.stroke();
      });
      con.stars.forEach(s => {
        const cx = projectRA(s.ra);
        const cy = projectDec(s.dec);
        const r = Math.max(2, 5 - s.mag * 0.8);
        ctx.beginPath();
        ctx.arc(cx, cy, r * zoom, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        if (isSelected || zoom > 1.5) {
          ctx.font = `${Math.round(10 * zoom)}px sans-serif`;
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(s.name, cx + 6, cy - 4);
        }
      });
      const midStar = con.stars[Math.floor(con.stars.length / 2)];
      const lx = projectRA(midStar.ra);
      const ly = projectDec(midStar.dec) - 20 * zoom;
      ctx.font = `bold ${Math.round(11 * zoom)}px sans-serif`;
      ctx.fillStyle = isSelected ? '#60a5fa' : '#64748b';
      ctx.textAlign = 'center';
      ctx.fillText(name, lx, ly);
      ctx.textAlign = 'start';
    });

    planets.forEach(p => {
      const px = projectRA(p.ra);
      const py = projectDec(p.dec);
      const size = Math.max(3, 8 - (p.magnitude || 0) * 0.5) * zoom;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      const planetColors: Record<string, string> = { Mercury: '#a0a0a0', Venus: '#ffd700', Mars: '#ff6b4a', Jupiter: '#daa520', Saturn: '#f4d03f', Uranus: '#7ec8e3', Neptune: '#4169e1' };
      ctx.fillStyle = planetColors[p.name] || '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = `${Math.round(11 * zoom)}px sans-serif`;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(p.name, px + size + 4, py + 4);
    });

    stars.slice(0, 500).forEach(s => {
      const sx = projectRA(s.ra);
      const sy = projectDec(s.dec);
      if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) return;
      const r = Math.max(0.5, 3.5 - (s.mag || 5) * 0.4) * zoom;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = starColorFromIndex(s.color_index || 0.5);
      ctx.globalAlpha = Math.min(1, 0.4 + (6 - (s.mag || 5)) * 0.15);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }, [stars, planets, skyviewImage, panX, panY, zoom, selectedConstellation]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      if (containerRef.current) {
        canvas.width = containerRef.current.clientWidth;
        canvas.height = Math.min(500, window.innerHeight * 0.5);
      }
      drawCanvas();
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [drawCanvas]);

  useEffect(() => { drawCanvas(); }, [drawCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wheelHandler = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setZoom(z => Math.max(0.3, Math.min(4, z * (e.deltaY < 0 ? 1.12 : 0.89))));
    };
    canvas.addEventListener('wheel', wheelHandler, { passive: false });
    return () => canvas.removeEventListener('wheel', wheelHandler);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsPanning(true);
    panStartRef.current = { x: e.clientX - panX, y: e.clientY - panY };
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPanX(e.clientX - panStartRef.current.x);
    setPanY(e.clientY - panStartRef.current.y);
  };
  const handleMouseUp = () => setIsPanning(false);

  const handleConstellationClick = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = (e.clientX - rect.left - panX) / zoom;
    const my = (e.clientY - rect.top - panY) / zoom;
    const w = rect.width;
    const h = rect.height;
    let found: string | null = null;
    Object.entries(CONSTELLATIONS).forEach(([name, con]) => {
      con.stars.forEach(s => {
        const sx = (s.ra / 360) * w;
        const sy = ((90 - s.dec) / 180) * h;
        if (Math.abs(mx - sx) < 20 && Math.abs(my - sy) < 20) found = name;
      });
    });
    setSelectedConstellation(prev => prev === found ? null : found);
  };

  const formatMag = (mag: number | undefined): string => {
    if (typeof mag !== 'number') return 'N/A';
    return mag.toFixed(2);
  };

  const formatDistance = (d: any): string => {
    if (typeof d === 'number') return `${d.toFixed(1)} light-years`;
    return 'Unknown distance';
  };

  return (
    <div className="w-full min-h-screen bg-gradient-to-b from-[#0a0e1a] via-[#0f1629] to-[#0a0e1a] text-slate-200 overflow-y-auto">
      {/* Header */}
      <div className="w-full px-4 sm:px-6 py-5 border-b border-slate-800/50">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Planetary & Star Map</h1>
            <p className="text-sm text-slate-400 mt-1">Real-time celestial observation with ESA Gaia DR3 star catalog, NASA SkyView imagery, and live planetary positions</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={fetchAllData} className="px-3 py-1.5 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-300 text-xs font-medium hover:bg-blue-600/30 transition-colors">
              Refresh All Data
            </button>
            <span className="text-xs text-slate-500">{stars.length > 0 ? `${stars.length} stars loaded` : 'Awaiting star catalog'}</span>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-lg bg-red-900/20 border border-red-700/30 text-red-300 text-sm">
          <strong>Data Issue:</strong> {error}. Some panels may show limited information.
        </div>
      )}
      {skyviewError && !loading && (
        <div className="mx-4 sm:mx-6 mt-3 p-2 rounded-lg bg-amber-900/20 border border-amber-700/30 text-amber-300 text-xs">
          {skyviewError} — showing synthetic star chart only
        </div>
      )}

      {/* Tab Navigation */}
      <div className="px-4 sm:px-6 pt-4 flex gap-1">
        {(['sky', 'planets', 'exoplanets'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${activeTab === tab ? 'bg-slate-800 text-white border border-b-0 border-slate-700' : 'bg-transparent text-slate-500 hover:text-slate-300'}`}
          >
            {tab === 'sky' ? 'Star Chart' : tab === 'planets' ? 'Solar System' : 'Exoplanet Archive'}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div className="px-4 sm:px-6 pb-8">
        {activeTab === 'sky' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
            {/* Canvas Container */}
            <div ref={containerRef} className="relative w-full" style={{ height: '500px', maxHeight: '70vh' }}>
              {loading && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 z-20">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent mx-auto mb-3"></div>
                    <p className="text-sm text-slate-400">Acquiring Deep Sky Imagery...</p>
                  </div>
                </div>
              )}
              {!loading && !skyviewImage && (
                <div className="absolute bottom-3 left-3 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded z-10">
                  Deep sky imagery unavailable — showing star chart only
                </div>
              )}
              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onClick={handleConstellationClick}
                className="w-full h-full cursor-crosshair"
                style={{ display: 'block' }}
              />
              {/* Zoom Controls */}
              <div className="absolute top-3 right-3 flex flex-col gap-1 z-10">
                <button onClick={() => setZoom(z => Math.min(4, z * 1.3))} className="w-8 h-8 rounded bg-slate-800/80 border border-slate-700 text-slate-300 text-lg flex items-center justify-center hover:bg-slate-700">+</button>
                <button onClick={() => setZoom(z => Math.max(0.3, z * 0.7))} className="w-8 h-8 rounded bg-slate-800/80 border border-slate-700 text-slate-300 text-lg flex items-center justify-center hover:bg-slate-700">−</button>
                <button onClick={() => { setZoom(1); setPanX(0); setPanY(0); }} className="w-8 h-8 rounded bg-slate-800/80 border border-slate-700 text-slate-400 text-xs flex items-center justify-center hover:bg-slate-700">⟲</button>
              </div>
              {/* Legend */}
              <div className="absolute bottom-3 right-3 bg-slate-900/90 border border-slate-700/50 rounded-lg p-3 z-10 text-xs space-y-1">
                <p className="text-slate-400 font-semibold mb-1">Star Colors</p>
                <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#cce0ff]"></span><span className="text-slate-300">Blue-white (hot)</span></div>
                <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#fff5e0]"></span><span className="text-slate-300">White-yellow (medium)</span></div>
                <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#ffaa55]"></span><span className="text-slate-300">Orange-red (cool)</span></div>
              </div>
            </div>

            {/* Constellation Detail Panel */}
            {selectedConstellation && CONSTELLATIONS[selectedConstellation] && (
              <div className="border-t border-slate-800 p-4 bg-slate-800/30">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-semibold text-blue-300">{selectedConstellation}</h3>
                  <button onClick={() => setSelectedConstellation(null)} className="text-slate-500 hover:text-slate-300 text-sm">Close ✕</button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {(Array.isArray(CONSTELLATIONS[selectedConstellation]?.stars) ? CONSTELLATIONS[selectedConstellation].stars : []).map((s: any) => (
                    <div key={s.name} className="bg-slate-800/50 rounded-lg p-3 border border-slate-700/30">
                      <p className="text-sm font-medium text-white">{s.name}</p>
                      <p className="text-xs text-slate-400 mt-1">Magnitude: {formatMag(s.mag)}</p>
                      <p className="text-xs text-slate-500">RA: {s.ra.toFixed(1)}° · Dec: {s.dec.toFixed(1)}°</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Instructions */}
            <div className="border-t border-slate-800/50 px-4 py-3 flex flex-wrap gap-4 text-xs text-slate-500">
              <span>🖱️ Drag to pan</span>
              <span>🔍 Scroll to zoom</span>
              <span>👆 Click stars to identify constellation</span>
              <span>Zoom: {zoom.toFixed(1)}x</span>
            </div>
          </div>
        )}

        {activeTab === 'planets' && (
          <div className="space-y-4 mt-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
              <h2 className="text-lg font-semibold text-white mb-1">Current Solar System Positions</h2>
              <p className="text-sm text-slate-400 mb-4">Real-time Right Ascension and Declination for all visible planets, computed from orbital mechanics</p>
              {planets.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <p>{loading ? 'Computing planetary positions...' : 'Planet data unavailable — check connection'}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {(Array.isArray(planets) ? planets : []).map((p: any) => (
                    <div key={p.name} className="bg-slate-800/40 rounded-lg p-4 border border-slate-700/30 hover:border-slate-600/50 transition-colors">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-lg">{p.symbol || '●'}</span>
                        <span className="font-semibold text-white">{p.name}</span>
                      </div>
                      <div className="space-y-1 text-xs">
                        <p className="text-slate-300">Right Ascension: <span className="text-blue-300">{typeof p.ra === 'number' ? p.ra.toFixed(2) + '°' : 'N/A'}</span></p>
                        <p className="text-slate-300">Declination: <span className="text-blue-300">{typeof p.dec === 'number' ? p.dec.toFixed(2) + '°' : 'N/A'}</span></p>
                        <p className="text-slate-300">Apparent Magnitude: <span className="text-amber-300">{typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : 'N/A'}</span></p>
                        {p.rise_time && <p className="text-slate-400">Rise: {p.rise_time}</p>}
                        {p.set_time && <p className="text-slate-400">Set: {p.set_time}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ISS Live Track */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
              <h2 className="text-lg font-semibold text-white mb-1">International Space Station — Live Position</h2>
              <p className="text-sm text-slate-400 mb-3">Real-time ground track updated every 5 seconds from open-notify.org API</p>
              {issPosition ? (
                <div className="flex flex-wrap gap-4">
                  <div className="bg-slate-800/40 rounded-lg p-4 border border-slate-700/30 min-w-[200px]">
                    <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Current Coordinates</p>
                    <p className="text-lg font-mono text-emerald-300">{issPosition.lat.toFixed(4)}°, {issPosition.lon.toFixed(4)}°</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {issPosition.lat >= 0 ? 'Northern Hemisphere' : 'Southern Hemisphere'}, {issPosition.lon >= 0 ? 'Eastern' : 'Western'} Hemisphere
                    </p>
                  </div>
                  <div className="bg-slate-800/40 rounded-lg p-4 border border-slate-700/30 min-w-[200px]">
                    <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Orbital Context</p>
                    <p className="text-sm text-slate-300">The ISS orbits Earth approximately every 90 minutes at an altitude of ~408 km, traveling at 27,600 km/h</p>
                  </div>
                </div>
              ) : (
                <p className="text-slate-500 text-sm">{loading ? 'Acquiring ISS telemetry...' : 'ISS position data unavailable'}</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'exoplanets' && (
          <div className="mt-2 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
              <h2 className="text-lg font-semibold text-white mb-1">NASA Exoplanet Archive</h2>
              <p className="text-sm text-slate-400 mb-4">Confirmed exoplanets sorted by radius — sourced from NASA Exoplanet Archive TAP service</p>
              {exoplanets.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <p>{loading ? 'Querying NASA archive...' : 'No exoplanet data available — archive may be unreachable'}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700/50 text-left">
                        <th className="py-2 px-3 text-slate-400 font-medium">Planet Name</th>
                        <th className="py-2 px-3 text-slate-400 font-medium">Host Star</th>
                        <th className="py-2 px-3 text-slate-400 font-medium">Radius (Earth)</th>
                        <th className="py-2 px-3 text-slate-400 font-medium">Mass (Earth)</th>
                        <th className="py-2 px-3 text-slate-400 font-medium">Orbital Period</th>
                        <th className="py-2 px-3 text-slate-400 font-medium">Distance</th>
                        <th className="py-2 px-3 text-slate-400 font-medium">Year</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(exoplanets) ? exoplanets : []).slice(0, 50).map((ep: any, i: number) => (
                        <tr key={i} className="border-b border-slate-800/30 hover:bg-slate-800/20">
                          <td className="py-2 px-3 text-white font-medium">{ep.name || 'Unknown'}</td>
                          <td className="py-2 px-3 text-slate-300">{ep.host_star || '—'}</td>
                          <td className="py-2 px-3 text-blue-300">{typeof ep.radius_earth === 'number' ? ep.radius_earth.toFixed(2) + ' R⊕' : '—'}</td>
                          <td className="py-2 px-3 text-purple-300">{typeof ep.mass_earth === 'number' ? ep.mass_earth.toFixed(1) + ' M⊕' : '—'}</td>
                          <td className="py-2 px-3 text-slate-300">{typeof ep.orbital_period_days === 'number' ? ep.orbital_period_days.toFixed(1) + ' days' : '—'}</td>
                          <td className="py-2 px-3 text-emerald-300">{formatDistance(ep.distance_ly)}</td>
                          <td className="py-2 px-3 text-slate-400">{ep.year_discovered || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {exoplanets.length > 50 && (
                    <p className="text-xs text-slate-500 mt-3 text-center">Showing first 50 of {exoplanets.length} results</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
export default SkymapPremiumDarkThemeDefa_03;