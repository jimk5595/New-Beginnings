import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EXOPLANETS, HTMLImageElement } from 'lucide-react';



const PlanetaryexplorerstarmapLayoutTo_01:  React.FC = () => {
  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Tonight summary data
  const [planets, setPlanets] = useState<any[]>([]);
  const [moonData, setMoonData] = useState<any>({});
  const [issPasses, setIssPasses] = useState<any[]>([]);
  const [conjunctions, setConjunctions] = useState<any[]>([]);
  const [meteorShowers, setMeteorShowers] = useState<any[]>([]);
  const [specialEvents, setSpecialEvents] = useState<any[]>([]);
  const [personaAnalysis, setPersonaAnalysis] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<any>(null);
  const issMarkerRef = useRef<any>(null);
  const skyviewImageRef = useRef<HTMLImageElement | null>(null);

  const [stars, setStars] = useState<any[]>([]);
  const [skyviewImage, setSkyviewImage] = useState<string | null>(null);
  const [skyviewError, setSkyviewError] = useState<string | null>(null);
  const [survey, setSurvey] = useState<string>('DSS2 Red');
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [exoplanets, setExoplanets] = useState<any[]>([]);
  const [issPos, setIssPos] = useState<{ lat: number; lon: number } | null>(null);
  const [activeTab, setActiveTab] = useState<'tonight' | 'starMap' | 'solarSystem' | 'iss' | 'exoplanets'>('tonight');

  const CONSTELLATIONS = useMemo(() => [
    { name: 'Orion', stars: [
      { name: 'Betelgeuse', ra: 5.92 * 15, dec: 7.4 },
      { name: 'Bellatrix', ra: 5.42 * 15, dec: 6.3 },
      { name: 'Mintaka', ra: 5.53 * 15, dec: 0.3 },
      { name: 'Alnilam', ra: 5.60 * 15, dec: -1.2 },
      { name: 'Alnitak', ra: 5.68 * 15, dec: -1.9 },
      { name: 'Rigel', ra: 5.24 * 15, dec: -8.2 }
    ], lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[2,5]] },
    { name: 'Ursa Major', stars: [
      { name: 'Dubhe', ra: 11.06 * 15, dec: 61.8 },
      { name: 'Merak', ra: 11.03 * 15, dec: 56.4 },
      { name: 'Phecda', ra: 11.9 * 15, dec: 53.7 },
      { name: 'Megrez', ra: 12.26 * 15, dec: 57.0 },
      { name: 'Alioth', ra: 12.9 * 15, dec: 55.96 },
      { name: 'Mizar', ra: 13.4 * 15, dec: 54.9 },
      { name: 'Alkaid', ra: 13.79 * 15, dec: 49.3 }
    ], lines: [[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,6]] },
    { name: 'Cassiopeia', stars: [
      { name: 'Caph', ra: 0.15 * 15, dec: 59.1 },
      { name: 'Schedar', ra: 0.67 * 15, dec: 56.5 },
      { name: 'Gamma Cas', ra: 0.95 * 15, dec: 60.7 },
      { name: 'Ruchbah', ra: 1.43 * 15, dec: 60.2 },
      { name: 'Segin', ra: 1.91 * 15, dec: 63.7 }
    ], lines: [[0,1],[1,2],[2,3],[3,4]] }
  ], []);

  const computeLST = useCallback((userLon: number) => {
    const now = new Date();
    const jd = (now.getTime() / 86400000) + 2440587.5;
    const t = (jd - 2451545.0) / 36525.0;
    let gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t;
    gmst = ((gmst % 360) + 360) % 360;
    return ((gmst + userLon) % 360 + 360) % 360;
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const lst = computeLST(lon);
    const centerRa = lst;
    const centerDec = lat;

    try {
      const [starsRes, planetsRes, exoRes, moonRes, issPassRes, conjRes, meteorRes] = await Promise.allSettled([
        fetch(`/api/weather_and_planetary_intelligence/astronomy/stars?ra=${centerRa}&dec=${centerDec}&fov=90`),
        fetch(`/api/weather_and_planetary_intelligence/astronomy/planets?lat=${lat}&lon=${lon}`),
        fetch(`/api/weather_and_planetary_intelligence/astronomy/exoplanets`),
        fetch(`/api/weather_and_planetary_intelligence/astronomy/moon?lat=${lat}&lon=${lon}`),
        fetch(`/api/weather_and_planetary_intelligence/astronomy/iss-passes?lat=${lat}&lon=${lon}`),
        fetch(`/api/weather_and_planetary_intelligence/astronomy/conjunctions?lat=${lat}&lon=${lon}`),
        fetch(`/api/weather_and_planetary_intelligence/astronomy/meteor-showers`)
      ]);

      if (starsRes.status === 'fulfilled' && starsRes.value.ok) {
        const sd = await starsRes.value.json();
        setStars(Array.isArray(sd.stars) ? sd.stars : []);
      }
      if (planetsRes.status === 'fulfilled' && planetsRes.value.ok) {
        const pd = await planetsRes.value.json();
        setPlanets(Array.isArray(pd.planets) ? pd.planets : []);
        setPersonaAnalysis(typeof pd.persona_analysis === 'string' ? pd.persona_analysis : '');
      }
      if (exoRes.status === 'fulfilled' && exoRes.value.ok) {
        const ed = await exoRes.value.json();
        setExoplanets(Array.isArray(ed.exoplanets) ? ed.exoplanets : []);
      }
      if (moonRes.status === 'fulfilled' && moonRes.value.ok) {
        setMoonData(await moonRes.value.json());
      }
      if (issPassRes.status === 'fulfilled' && issPassRes.value.ok) {
        const ipd = await issPassRes.value.json();
        setIssPasses(Array.isArray(ipd.passes) ? ipd.passes : []);
      }
      if (conjRes.status === 'fulfilled' && conjRes.value.ok) {
        const cd = await conjRes.value.json();
        setConjunctions(Array.isArray(cd.conjunctions) ? cd.conjunctions : []);
      }
      if (meteorRes.status === 'fulfilled' && meteorRes.value.ok) {
        const md = await meteorRes.value.json();
        setMeteorShowers(Array.isArray(md.showers) ? md.showers : []);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load astronomical data');
    } finally {
      setLoading(false);
    }

    // SkyView fetch with fallback chain
    const surveys = ['DSS2 Red', 'DSS2 Blue', '2MASS-K'];
    for (let i = 0; i < surveys.length; i++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const svRes = await fetch(
          `/api/weather_and_planetary_intelligence/astronomy/skyview?ra=${centerRa}&dec=${centerDec}&fov=60&survey=${encodeURIComponent(survey)}`,
          { signal: controller.signal }
        );
        clearTimeout(timeoutId);
        if (svRes.ok) {
          const svData = await svRes.json();
          if (svData.image_url) {
            setSkyviewImage(svData.image_url);
            setSkyviewError(null);
            break;
          } else {
            setSkyviewImage(null);
            setSkyviewError(`Deep sky imagery temporarily unavailable (${surveys[i]} source)`);
          }
        } else {
          setSkyviewError(`SkyView ${surveys[i]} returned ${svRes.status} — showing star chart only`);
        }
      } catch {
        if (i === surveys.length - 1) {
          setSkyviewError('All deep sky imagery sources unavailable — showing synthetic star chart');
        }
      }
    }
  }, [lat, lon, survey, computeLST]);

  const fetchISS = useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/iss');
      if (res.ok) {
        const d = await res.json();
        if (typeof d.lat === 'number' && typeof d.lon === 'number') {
          setIssPos({ lat: d.lat, lon: d.lon });
        }
      }
    } catch { /* silent */ }
  }, []);

  // Geolocation init
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported — using default location');
      fetchAll();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const newLat = pos.coords.latitude;
        const newLon = pos.coords.longitude;
        setLat(newLat);
        setLon(newLon);
      },
      () => {
        setLocationError('📍 Location access denied — using default coordinates');
        setLat(40.7128);
        setLon(-74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  // Data fetch on coords change with timeout guard
  useEffect(() => {
    if (lat === 40.7128 && lon === -74.0060 && !locationError) return;
      setLoading(false);
      setError('Data acquisition timed out after 10 seconds');
    }, 10000);
    fetchAll().finally(() => clearTimeout(t));
    return () => clearTimeout(t);
  }, [lat, lon, survey, fetchAll, locationError]);

  // ISS polling every 5s
  useEffect(() => {
    fetchISS();
    const id = setInterval(fetchISS, 5000);
    return () => clearInterval(id);
  }, [fetchISS]);

  // Canvas rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    const drawFrame = () => {
      ctx.fillStyle = '#0a0e1a';
      ctx.fillRect(0, 0, W, H);

      // Draw SkyView background
      if (skyviewImage && skyviewImageRef.current) {
        try { ctx.drawImage(skyviewImageRef.current, 0, 0, W, H); } catch {}
      }

      // Draw constellation lines
      CONSTELLATIONS?.forEach(c => {
        c.lines?.forEach(([a, b]) => {
          const s1 = c.stars[a];
          const s2 = c.stars[b];
          if (!s1 || !s2) return;
          const x1 = ((s1.ra / 360) * W + panX) * zoom;
          const y1 = (((90 - s1.dec) / 180) * H + panY) * zoom;
          const x2 = ((s2.ra / 360) * W + panX) * zoom;
          const y2 = (((90 - s2.dec) / 180) * H + panY) * zoom;
          ctx.beginPath();
          ctx.strokeStyle = 'rgba(100,150,255,0.35)';
          ctx.lineWidth = 1;
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        });
        // Star labels for constellation principal stars
        c.stars?.forEach(s => {
          const sx = ((s.ra / 360) * W + panX) * zoom;
          const sy = (((90 - s.dec) / 180) * H + panY) * zoom;
          if (sx > -50 && sx < W + 50 && sy > -50 && sy < H + 50) {
            ctx.beginPath();
            ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.fillStyle = 'rgba(200,220,255,0.8)';
            ctx.font = '9px sans-serif';
            ctx.fillText(s.name, sx + 4, sy - 4);
          }
        });
      });

      // Draw Gaia stars
      (Array.isArray(stars) ? stars : []).forEach((s: any) => {
        if (typeof s.ra !== 'number' || typeof s.dec !== 'number') return;
        const mag = typeof s.mag === 'number' ? s.mag : 5;
        const ci = typeof s.color_index === 'number' ? s.color_index : 0.5;
        const px = ((s.ra / 360) * W + panX) * zoom;
        const py = (((90 - s.dec) / 180) * H + panY) * zoom;
        if (px < -10 || px > W + 10 || py < -10 || py > H + 10) return;
        const r = Math.max(0.5, 3.5 - mag * 0.4);
        const color = ci < 0.5 ? '#cce0ff' : ci <= 1.2 ? '#fff5e0' : '#ffaa55';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      });

      // Draw planet discs
      (Array.isArray(planets) ? planets : []).forEach((p: any) => {
        if (typeof p.ra !== 'number' || typeof p.dec !== 'number') return;
        if (px < -20 || px > W + 20 || py < -20 || py > H + 20) return;
        const planetColors: Record<string, string> = {
          Mercury: '#b0b0b0', Venus: '#ffd700', Mars: '#ff4500',
          Jupiter: '#daa520', Saturn: '#f4e5b1', Uranus: '#72d5c8', Neptune: '#3366cc'
        };
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fillStyle = planetColors[p.name] || '#ffffff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(p.name, px + 7, py + 3);
      });
    };

    drawFrame();

    // Load skyview image into ref
    if (skyviewImage) {
      const img = new Image();
      img.onload = () => { skyviewImageRef.current = img; drawFrame(); };
      img.src = skyviewImage;
    } else {
      skyviewImageRef.current = null;
    }
  }, [stars, planets, skyviewImage, zoom, panX, panY, CONSTELLATIONS]);

  // Wheel zoom handler via addEventListener (non-passive)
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

  // Pan handler
  useEffect(() => {
    if (!canvas) return;
    let isDragging = false;
    let lastX = 0, lastY = 0;
    const onMouseDown = (e: MouseEvent) => { isDragging = true; lastX = e.clientX; lastY = e.clientY; };
    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      setPanX(p => p + (e.clientX - lastX));
      setPanY(p => p + (e.clientY - lastY));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMouseUp = () => { isDragging = false; };
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  // ISS Leaflet map
  useEffect(() => {
    if (activeTab !== 'iss' && activeTab !== 'tonight') return;
    const container = document.getElementById('iss-map-container');
    if (!container || mapRef.current) return;
    try {
      const map = L?.map(container, { zoomControl: false, scrollWheelZoom: false }).setView([20, 0], 2);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '©CartoDB ©OSM',
        maxZoom: 6
      }).addTo(map);
      map.setMaxBounds([[-85, -180], [85, 180]]);
      setTimeout(() => map.invalidateSize(), 150);
      mapRef.current = map;
      issMarkerRef.current = L.layerGroup().addTo(map);
    } catch {}
  }, [activeTab]);

  // Update ISS marker
  useEffect(() => {
    if (!mapRef.current || !issMarkerRef.current || !issPos) return;
    issMarkerRef.current.clearLayers();
    const icon = L.divIcon({
      html: '<div style="font-size:20px">🛰️</div>',
      className: '',
      iconSize: [24, 24]
    });
    L.marker([issPos.lat, issPos.lon], { icon, interactive: false }).addTo(issMarkerRef.current);
    mapRef.current.setView([issPos.lat, issPos.lon], 3, { animate: true });
  }, [issPos]);

  // Invalidate size on tab switch
  useEffect(() => {
    if (activeTab === 'iss' || activeTab === 'tonight') {
      setTimeout(() => mapRef.current?.invalidateSize(), 100);
    }
  }, [activeTab]);

  // Debounced skyview refetch on pan/zoom
  useEffect(() => {
    const timer = setTimeout(() => {
      const newRa = ((lst + panX * 0.1) % 360 + 360) % 360;
      const newDec = lat + panY * 0.05;
      fetch(`/api/weather_and_planetary_intelligence/astronomy/skyview?ra=${newRa}&dec=${newDec}&fov=${Math.round(60 / zoom)}&survey=${encodeURIComponent(survey)}`)
        .then(r => r.ok ? r.json() : null)
        .then(d => {
          if (d?.image_url) { setSkyviewImage(d.image_url); setSkyviewError(null); }
        })
        .catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [panX, panY, zoom, lat, lon, survey, computeLST]);

  const getVisibilityLabel = (p: any): string => {
    if (typeof p.altitude_deg === 'number') {
      if (p.altitude_deg > 60) return 'Excellent';
      if (p.altitude_deg > 30) return 'Good';
      if (p.altitude_deg > 10) return 'Low horizon';
      return 'Below horizon';
    }
    return typeof p.visible === 'boolean' ? (p.visible ? 'Visible' : 'Not visible') : 'Unknown';
  };

  const getBestTime = (p: any): string => {
    return typeof p.best_time === 'string' ? p.best_time : typeof p.rise_time === 'string' ? p.rise_time : 'Check rise/set times';
  };

  const tabs: Array<{ key: typeof activeTab; label: string }> = [
    { key: 'tonight', label: 'Tonight Summary' },
    { key: 'starMap', label: 'Star Map' },
    { key: 'solarSystem', label: 'Solar System' },
    { key: 'iss', label: 'ISS Tracker' },
    { key: 'exoplanets', label: 'Exoplanets' }
  ];

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 text-white">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-800/50">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <span>🔭</span> Planetary Explorer & Star Map
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          What's in the sky tonight from {typeof lat === 'number' ? lat.toFixed(2) : ''}°{lat >= 0 ? 'N' : 'S'}, {typeof lon === 'number' ? Math.abs(lon).toFixed(2) : ''}°{lon >= 0 ? 'E' : 'W'}
        </p>
        {locationError && (
          <div className="mt-2 text-xs text-amber-400 bg-amber-900/30 px-3 py-1 rounded inline-block">{locationError}</div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 px-6 pt-3 border-b border-slate-800/50">
        {tabs?.map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === t.key
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800/50 text-slate-400 hover:bg-slate-700/50 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full mb-4"></div>
          <p className="text-slate-400">Acquiring Deep Sky Imagery...</p>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="mx-6 mt-4 p-4 bg-red-900/30 border border-red-700/50 rounded-lg flex items-center justify-between">
          <p className="text-red-300 text-sm">{error}</p>
          <button onClick={fetchAll} className="px-3 py-1 bg-red-700 hover:bg-red-600 rounded text-xs font-medium">Retry</button>
        </div>
      )}

      {/* ═══════════ TONIGHT SUMMARY TAB ═══════════ */}
      {!loading && activeTab === 'tonight' && (
        <div className="p-6 space-y-6">
          {/* Persona Analysis */}
          {personaAnalysis && (
            <div className="bg-indigo-900/30 border border-indigo-700/40 rounded-xl p-5">
              <h3 className="text-indigo-300 font-semibold text-sm mb-2">✦ Bonnie Kensington — Celestial Briefing</h3>
              <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{personaAnalysis}</p>
            </div>
          )}

          {/* Planet Visibility Grid */}
          <div>
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <span>🪐</span> Planets Visible Tonight
            </h2>
            {(Array.isArray(planets) ? planets : []).length === 0 ? (
              <p className="text-slate-500 text-sm">No planetary data available</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {(Array.isArray(planets) ? planets : []).map((p: any, i: number) => (
                  <div key={i} className="bg-slate-800/60 rounded-lg p-4 border border-slate-700/50 hover:border-indigo-500/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-base">{typeof p.name === 'string' ? p.name : 'Unknown'}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        getVisibilityLabel(p) === 'Excellent' ? 'bg-green-800/60 text-green-300' :
                        getVisibilityLabel(p) === 'Good' ? 'bg-blue-800/60 text-blue-300' :
                        getVisibilityLabel(p) === 'Low horizon' ? 'bg-yellow-800/60 text-yellow-300' :
                        'bg-slate-700/60 text-slate-400'
                      }`}>{getVisibilityLabel(p)}</span>
                    </div>
                    <div className="space-y-1 text-xs text-slate-400">
                      <div>Magnitude: {typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : 'N/A'}</div>
                      <div>Rise: {typeof p.rise_time === 'string' ? p.rise_time : 'N/A'}</div>
                      <div>Set: {typeof p.set_time === 'string' ? p.set_time : 'N/A'}</div>
                      <div>Best time: {getBestTime(p)}</div>
                      {typeof p.constellation === 'string' && <div>In {p.constellation}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Moon Phase */}
          <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <span>🌙</span> Moon Phase & Timing
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-500 uppercase">Phase</div>
                <div className="text-lg font-semibold">{typeof moonData.phase === 'string' ? moonData.phase : 'N/A'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase">Illumination</div>
                <div className="text-lg font-semibold">{typeof moonData.illumination === 'number' ? `${moonData.illumination.toFixed(0)}%` : 'N/A'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase">Moonrise</div>
                <div className="text-lg font-semibold">{typeof moonData.moonrise === 'string' ? moonData.moonrise : 'N/A'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase">Moonset</div>
                <div className="text-lg font-semibold">{typeof moonData.moonset === 'string' ? moonData.moonset : 'N/A'}</div>
              </div>
            </div>
          </div>

          {/* Special Events */}
          {(Array.isArray(conjunctions) ? conjunctions : []).length > 0 || (Array.isArray(meteorShowers) ? meteorShowers : []).length > 0 || (Array.isArray(specialEvents) ? specialEvents : []).length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Conjunctions */}
              {(Array.isArray(conjunctions) ? conjunctions : []).length > 0 && (
                <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
                  <h3 className="font-semibold mb-2 text-cyan-300">✨ Conjunctions</h3>
                  {(Array.isArray(conjunctions) ? conjunctions : []).map((c: any, i: number) => (
                    <div key={i} className="text-sm text-slate-300 mb-2 pb-2 border-b border-slate-700/30 last:border-0">
                      <div className="font-medium">{typeof c.title === 'string' ? c.title : `${c.body1 || ''} & ${c.body2 || ''}`}</div>
                      <div className="text-xs text-slate-500">{typeof c.date === 'string' ? c.date : ''} {typeof c.separation_deg === 'number' ? `— ${c.separation_deg.toFixed(1)}° apart` : ''}</div>
                    </div>
                  ))}
                </div>
              )}
              {/* Meteor Showers */}
              {(Array.isArray(meteorShowers) ? meteorShowers : []).length > 0 && (
                <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
                  <h3 className="font-semibold mb-2 text-orange-300">☄️ Active Meteor Showers</h3>
                  {(Array.isArray(meteorShowers) ? meteorShowers : []).map((m: any, i: number) => (
                    <div key={i} className="text-sm text-slate-300 mb-2 pb-2 border-b border-slate-700/30 last:border-0">
                      <div className="font-medium">{typeof m.name === 'string' ? m.name : 'Shower'}</div>
                      <div className="text-xs text-slate-500">
                        Peak: {typeof m.peak_date === 'string' ? m.peak_date : 'N/A'} · ZHR: {typeof m.zhr === 'number' ? m.zhr : 'N/A'}
                      </div>
                      {typeof m.radio === 'string' && <div className="text-xs text-slate-500">Radiant: {m.radio}</div>}
                    </div>
                  ))}
                </div>
              )}
              {/* Special Events */}
              {(Array.isArray(specialEvents) ? specialEvents : []).length > 0 && (
                <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
                  <h3 className="font-semibold mb-2 text-purple-300">⭐ Special Events</h3>
                  {(Array.isArray(specialEvents) ? specialEvents : []).map((ev: any, i: number) => (
                    <div key={i} className="text-sm text-slate-300 mb-2 pb-2 border-b border-slate-700/30 last:border-0">
                      <div className="font-medium">{typeof ev.title === 'string' ? ev.title : 'Event'}</div>
                      <div className="text-xs text-slate-500">{typeof ev.date === 'string' ? ev.date : ''}</div>
                      {typeof ev.description === 'string' && <div className="text-xs text-slate-400 mt-1">{ev.description}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* ISS Visible Passes */}
          <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
            <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <span>🛰️</span> ISS Visible Passes Tonight
            </h2>
            {(Array.isArray(issPasses) ? issPasses : []).length === 0 ? (
              <p className="text-slate-500 text-sm">No predicted ISS passes for your location tonight</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-700/50">
                      <th className="pb-2 pr-4">Time (UTC)</th>
                      <th className="pb-2 pr-4">Duration</th>
                      <th className="pb-2 pr-4">Max Elevation</th>
                      <th className="pb-2 pr-4">Direction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Array.isArray(issPasses) ? issPasses : []).map((pass: any, i: number) => (
                      <tr key={i} className="border-b border-slate-800/50">
                        <td className="py-2 pr-4">{typeof pass.time_utc === 'string' ? pass.time_utc : 'N/A'}</td>
                        <td className="py-2 pr-4">{typeof pass.duration_min === 'number' ? `${pass.duration_min} min` : 'N/A'}</td>
                        <td className="py-2 pr-4">{typeof pass.max_elevation === 'number' ? `${pass.max_elevation.toFixed(0)}°` : 'N/A'}</td>
                        <td className="py-2 pr-4">{typeof pass.direction === 'string' ? pass.direction : 'N/A'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Mini ISS Map */}
          <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
            <h3 className="font-semibold mb-3">Current ISS Position</h3>
            <div id="iss-map-container" style={{ height: '240px', width: '100%', maxHeight: '70vh' }} className="rounded-lg overflow-hidden"></div>
            {issPos && (
              <p className="text-xs text-slate-500 mt-2">
                Lat: {typeof issPos.lat === 'number' ? issPos.lat.toFixed(4) : 'N/A'}° · Lon: {typeof issPos.lon === 'number' ? issPos.lon.toFixed(4) : 'N/A'}°
              </p>
            )}
          </div>
        </div>
      )}

      {/* ═══════════ STAR MAP TAB ═══════════ */}
      {!loading && activeTab === 'starMap' && (
        <div className="p-6 space-y-4">
          {/* Survey Selector */}
          <div className="flex items-center gap-3 flex-wrap">
            <label className="text-sm text-slate-400">Survey:</label>
            <select
              value={survey}
              onChange={(e) => setSurvey(e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="DSS2 Red">DSS2 Red</option>
              <option value="DSS2 Blue">DSS2 Blue</option>
              <option value="2MASS-K">2MASS-K</option>
              <option value="RASS-Int">RASS-Int</option>
            </select>
            <span className="text-xs text-slate-500">Zoom: {zoom.toFixed(1)}x · Stars loaded: {(Array.isArray(stars) ? stars : []).length}</span>
            <button
              onClick={() => { setZoom(1); setPanX(0); setPanY(0); }}
              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded text-xs"
            >
              Reset View
            </button>
          </div>

          {/* Canvas Container */}
          <div className="relative rounded-xl overflow-hidden border border-slate-700/50" style={{ cursor: 'grab' }}>
            <canvas
              ref={canvasRef}
              width={1200}
              height={500}
              style={{ height: '500px', width: '100%' }}
              className="block bg-slate-950"
            />
            {!skyviewImage && !skyviewError && (
              <div className="absolute top-4 left-4 text-xs text-slate-400 bg-slate-900/80 px-2 py-1 rounded">
                Acquiring deep sky imagery...
              </div>
            )}
            {!skyviewImage && skyviewError && (
              <div className="absolute bottom-4 left-4 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded">
                {skyviewError}
              </div>
            )}
            <div className="absolute top-4 right-4 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded">
              Scroll to zoom · Drag to pan
            </div>
          </div>

          {/* Constellation Legend */}
          <div className="flex flex-wrap gap-4 text-xs text-slate-400">
            <span>── Orion</span>
            <span>── Ursa Major</span>
            <span>── Cassiopeia</span>
            <span className="text-blue-300">● Blue-white stars (hot)</span>
            <span className="text-yellow-200">● White-yellow stars (medium)</span>
            <span className="text-orange-400">● Orange-red stars (cool)</span>
          </div>
        </div>
      )}

      {/* ═══════════ SOLAR SYSTEM TAB ═══════════ */}
      {!loading && activeTab === 'solarSystem' && (
        <div className="p-6 space-y-6">
          <h2 className="text-lg font-semibold">Solar System Positions</h2>
          {(Array.isArray(planets) ? planets : []).length === 0 ? (
            <p className="text-slate-500">Planet position data loading...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {(Array.isArray(planets) ? planets : []).map((p: any, i: number) => (
                <div key={i} className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-4 h-4 rounded-full" style={{
                      backgroundColor: p.name === 'Mercury' ? '#b0b0b0' : p.name === 'Venus' ? '#ffd700' :
                        p.name === 'Mars' ? '#ff4500' : p.name === 'Jupiter' ? '#daa520' :
                        p.name === 'Saturn' ? '#f4e5b1' : p.name === 'Uranus' ? '#72d5c8' : '#3366cc'
                    }}></div>
                    <span className="font-bold text-lg">{typeof p.name === 'string' ? p.name : '?'}</span>
                  </div>
                  <div className="space-y-1.5 text-sm text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Magnitude</span>
                      <span>{typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">RA</span>
                      <span>{typeof p.ra === 'number' ? `${p.ra.toFixed(2)}°` : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Dec</span>
                      <span>{typeof p.dec === 'number' ? `${p.dec.toFixed(2)}°` : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Distance</span>
                      <span>{typeof p.distance_au === 'number' ? `${p.distance_au.toFixed(3)} AU` : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Altitude</span>
                      <span>{typeof p.altitude_deg === 'number' ? `${p.altitude_deg.toFixed(1)}°` : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Azimuth</span>
                      <span>{typeof p.azimuth_deg === 'number' ? `${p.azimuth_deg.toFixed(1)}°` : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Rise</span>
                      <span>{typeof p.rise_time === 'string' ? p.rise_time : 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Set</span>
                      <span>{typeof p.set_time === 'string' ? p.set_time : 'N/A'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Magnitude Histogram */}
          {(Array.isArray(planets) ? planets : []).length > 0 && (
            <div className="bg-slate-800/60 rounded-xl p-5 border border-slate-700/50">
              <h3 className="font-semibold mb-3">Planet Brightness Comparison</h3>
              <div style={{ width: '100%', height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(Array.isArray(planets) ? planets : []).filter((p: any) => typeof p.magnitude === 'number').map((p: any) => ({
                    name: p.name,
                    magnitude: Math.abs(p.magnitude)
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} label={{ value: 'Magnitude (lower=brighter)', angle: -90, fill: '#64748b', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 8 }} labelStyle={{ color: '#e2e8f0' }} />
                    <Bar dataKey="magnitude" fill="#818cf8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════ ISS TRACKER TAB ═══════════ */}
      {!loading && activeTab === 'iss' && (
        <div className="p-6 space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span>🛰️</span> International Space Station — Live Ground Track
          </h2>
          <div id="iss-map-container" style={{ height: '400px', width: '100%', maxHeight: '70vh' }} className="rounded-xl overflow-hidden border border-slate-700/50"></div>
          {issPos && (
            <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700/50 flex flex-wrap gap-6 text-sm">
              <div><span className="text-slate-500">Latitude:</span> <span className="font-mono">{typeof issPos.lat === 'number' ? issPos.lat.toFixed(4) : 'N/A'}°</span></div>
              <div><span className="text-slate-500">Longitude:</span> <span className="font-mono">{typeof issPos.lon === 'number' ? issPos.lon.toFixed(4) : 'N/A'}°</span></div>
              <div className="text-slate-500">Updates every 5 seconds</div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════ EXOPLANETS TAB ═══════════ */}
      {!loading && activeTab === 'exoplanets' && (
        <div className="p-6 space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span>🌍</span> NASA Exoplanet Archive — Notable Discoveries
          </h2>
          {(Array.isArray(exoplanets) ? exoplanets : []).length === 0 ? (
            <p className="text-slate-500">Loading exoplanet catalog from NASA TAP service...</p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[600px] overflow-y-auto pr-2">
                {(Array.isArray(exoplanets) ? exoplanets : []).map((ex: any, i: number) => (
                  <div key={i} className="bg-slate-800/60 rounded-lg p-4 border border-slate-700/50 hover:border-emerald-500/50 transition-colors">
                    <div className="font-bold text-emerald-300 mb-1">{typeof ex.name === 'string' ? ex.name : 'Unknown'}</div>
                    <div className="space-y-1 text-xs text-slate-400">
                      {typeof ex.host_star === 'string' && <div>Host: {ex.host_star}</div>}
                      {typeof ex.year_discovered === 'number' && <div>Discovered: {ex.year_discovered}</div>}
                      {typeof ex.radius_earth === 'number' && <div>Radius: {ex.radius_earth.toFixed(2)} R⊕</div>}
                      {typeof ex.mass_earth === 'number' && <div>Mass: {ex.mass_earth.toFixed(2)} M⊕</div>}
                      {typeof ex.orbital_period_days === 'number' && <div>Period: {ex.orbital_period_days.toFixed(1)} days</div>}
                      {typeof ex.distance_ly === 'number' && <div>Distance: {ex.distance_ly.toFixed(1)} ly</div>}
                      {typeof ex.discovered_by === 'string' && <div>By: {ex.discovered_by}</div>}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-600">{(Array.isArray(exoplanets) ? exoplanets : []).length} exoplanets displayed (sorted by radius)</p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
export default PlanetaryexplorerstarmapLayoutTo_01;