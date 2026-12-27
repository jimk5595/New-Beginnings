import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OpenStreetMap } from 'lucide-react';



const PlanetaryexplorerstarmapLayoutCe_02:  React.FC = () => {
  const API = '/api/weather_and_planetary_intelligence';

  interface Star { ra: number; dec: number; mag: number; color_index: number }
  interface Planet { name: string; ra: number; dec: number; magnitude: number; symbol: string; rise_time: string; set_time: string }
  interface Exoplanet { name: string; host_star: string; year_discovered: number; radius_earth: number; mass_earth: number; orbital_period_days: number; distance_ly: number; discovered_by: string }
  interface ISSData { lat: number; lon: number; timestamp: string }

  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [stars, setStars] = useState<Star[]>([]);
  const [planets, setPlanets] = useState<Planet[]>([]);
  const [exoplanets, setExoplanets] = useState<Exoplanet[]>([]);
  const [issData, setISSData] = useState<ISSData | null>(null);
  const [skyviewImage, setSkyviewImage] = useState<string | null>(null);
  const [skyviewError, setSkyviewError] = useState<string | null>(null);
  const [survey, setSurvey] = useState<string>('DSS2 Red');
  const [fov, setFov] = useState<number>(60);
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [showConstellations, setShowConstellations] = useState<boolean>(true);
  const [showConstellationNames, setShowConstellationNames] = useState<boolean>(true);
  const [showPlanetLabels, setShowPlanetLabels] = useState<boolean>(true);
  const [timeOffset, setTimeOffset] = useState<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<any>(null);
  const issMarkerRef = useRef<any>(null);
  const isPanning = useRef<boolean>(false);
  const lastMousePos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const skyviewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const CONSTELLATIONS = useMemo(() => [
    { name: 'Orion', stars: [
      { name: 'Betelgeuse', ra: 5.92 * 15, dec: 7.4 },
      { name: 'Rigel', ra: 5.24 * 15, dec: -8.2 },
      { name: 'Bellatrix', ra: 5.42 * 15, dec: 6.3 },
      { name: 'Alnitak', ra: 5.68 * 15, dec: -1.9 },
      { name: 'Alnilam', ra: 5.60 * 15, dec: -1.2 },
      { name: 'Mintaka', ra: 5.53 * 15, dec: 0.3 }
    ], lines: [[0,3],[3,4],[4,5],[5,2],[2,0],[3,1]] },
    { name: 'Ursa Major', stars: [
      { name: 'Dubhe', ra: 11.06 * 15, dec: 61.8 },
      { name: 'Merak', ra: 11.03 * 15, dec: 56.4 },
      { name: 'Phecda', ra: 11.9 * 15, dec: 53.7 },
      { name: 'Megrez', ra: 12.26 * 15, dec: 57.0 },
      { name: 'Alioth', ra: 12.9 * 15, dec: 55.96 },
      { name: 'Mizar', ra: 13.4 * 15, dec: 54.9 },
      { name: 'Alkaid', ra: 13.79 * 15, dec: 49.3 }
    ], lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]] },
    { name: 'Cassiopeia', stars: [
      { name: 'Schedar', ra: 0.67 * 15, dec: 56.5 },
      { name: 'Caph', ra: 0.15 * 15, dec: 59.1 },
      { name: 'Cih', ra: 0.95 * 15, dec: 60.7 },
      { name: 'Ruchbah', ra: 1.43 * 15, dec: 60.2 },
      { name: 'Segin', ra: 1.91 * 15, dec: 63.7 }
    ], lines: [[0,1],[1,2],[2,3],[3,4]] }
  ], []);

  const computeLST = useCallback((longitude: number): number => {
    const now = new Date();
    const jd = now.getTime() / 86400000 + 2440587.5;
    const t = (jd - 2451545.0) / 36525.0;
    const lst = (280.46061837 + 360.98564736629 * (jd - 2451545.0) + longitude) % 360;
    return lst < 0 ? lst + 360 : lst;
  }, []);

  const projectToCanvas = useCallback((ra: number, dec: number, cw: number, ch: number): { x: number; y: number } => {
    const x = ((ra / 360) * cw + panX) * zoom;
    const y = (((90 - dec) / 180) * ch + panY) * zoom;
    return { x, y };
  }, [panX, panY, zoom]);

  const getStarColor = useCallback((bp_rp: number): string => {
    if (bp_rp < 0.5) return '#cce0ff';
    if (bp_rp < 1.2) return '#fff5e0';
    return '#ffaa55';
  }, []);

  const fetchStars = useCallback(async () => {
    try {
      const res = await fetch(`${API}/astronomy/stars`);
      if (res.ok) {
        const data = await res.json();
        setStars(Array.isArray(data.stars) ? data.stars : []);
      } else {
        setStars([]);
      }
    } catch {
      setStars([]);
    }
  }, [API]);

  const fetchPlanets = useCallback(async () => {
    try {
      if (res.ok) {
        setPlanets(Array.isArray(data.planets) ? data.planets : []);
      } else {
        setPlanets([]);
      }
    } catch {
      setPlanets([]);
    }
  }, [API, lat, lon]);

  const fetchExoplanets = useCallback(async () => {
    try {
      if (res.ok) {
        setExoplanets(Array.isArray(data.exoplanets) ? data.exoplanets : []);
      } else {
        setExoplanets([]);
      }
    } catch {
      setExoplanets([]);
    }
  }, [API]);

  const fetchSkyview = useCallback(async (ra: number, dec: number, fovDeg: number, svy: string) => {
    try {
      if (res.ok) {
        if (data.image_url) {
          setSkyviewImage(data.image_url);
          setSkyviewError(null);
        } else {
          setSkyviewImage(null);
          setSkyviewError('Deep sky imagery temporarily unavailable');
        }
      } else {
        setSkyviewImage(null);
        setSkyviewError('SkyView service unavailable');
      }
    } catch {
      setSkyviewImage(null);
      setSkyviewError('SkyView connection failed');
    }
  }, [API]);

  const fetchISS = useCallback(async () => {
    try {
      if (res.ok) {
        setISSData({ lat: data.lat, lon: data.lon, timestamp: data.timestamp });
      }
    } catch {}
  }, [API]);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported — using default location');
      setLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLon = pos.coords.longitude;
        setLat(userLat);
        setLon(userLon);
        setLocationError(null);
      },
      () => {
        setLocationError('Location access denied — using default coordinates');
        setLat(40.7128);
        setLon(-74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setLoading(false);
      setError('Data acquisition timed out after 10 seconds');
    }, 10000);

    const loadAll = async () => {
      await Promise.all([fetchStars(), fetchPlanets(), fetchExoplanets()]);
      const centerRa = computeLST(lon);
      const centerDec = lat;
      await fetchSkyview(centerRa, centerDec, fov, survey);
      setLoading(false);
    };

    loadAll().finally(() => clearTimeout(timeout));
    return () => clearTimeout(timeout);
  }, [lat, lon, fov, survey, fetchStars, fetchPlanets, fetchExoplanets, fetchSkyview, computeLST]);

  useEffect(() => {
    fetchISS();
    const interval = setInterval(fetchISS, 5000);
    return () => clearInterval(interval);
  }, [fetchISS]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      ctx.fillStyle = '#0a0e1a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (skyviewImage) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          drawOverlays(ctx, canvas);
        };
        img.src = skyviewImage;
      } else {
        drawOverlays(ctx, canvas);
      }
    };

    const drawOverlays = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      if (showConstellations) {
        ctx.strokeStyle = 'rgba(100, 150, 255, 0.4)';
        ctx.lineWidth = 1;
        CONSTELLATIONS?.forEach(constellation => {
          constellation.lines?.forEach(([i, j]) => {
            const s1 = constellation.stars[i];
            const s2 = constellation.stars[j];
            const p1 = projectToCanvas(s1.ra, s1.dec, canvas.width, canvas.height);
            const p2 = projectToCanvas(s2.ra, s2.dec, canvas.width, canvas.height);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          });
          if (showConstellationNames && constellation.stars.length > 0) {
            const midIdx = Math.floor(constellation.stars.length / 2);
            const mid = constellation.stars[midIdx];
            const p = projectToCanvas(mid.ra, mid.dec, canvas.width, canvas.height);
            ctx.fillStyle = 'rgba(150, 200, 255, 0.7)';
            ctx.font = '12px sans-serif';
            ctx.fillText(constellation.name, p.x + 10, p.y);
          }
        });
      }

      (Array.isArray(stars) ? stars : []).forEach(star => {
        const r = Math.max(0.5, 3.5 - star.mag * 0.4);
        ctx.fillStyle = getStarColor(star.color_index);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      });

      if (showPlanetLabels) {
        planets?.forEach(planet => {
          ctx.fillStyle = '#ffcc00';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '11px sans-serif';
          ctx.fillText(planet.name, p.x + 8, p.y);
        });
      }
    };

    draw();
  }, [stars, planets, skyviewImage, showConstellations, showConstellationNames, showPlanetLabels, projectToCanvas, getStarColor, CONSTELLATIONS]);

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

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    isPanning.current = true;
    lastMousePos.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isPanning.current) return;
    const dx = e.clientX - lastMousePos.current.x;
    const dy = e.clientY - lastMousePos.current.y;
    setPanX(px => px + dx);
    setPanY(py => py + dy);
    lastMousePos.current = { x: e.clientX, y: e.clientY };

    if (skyviewDebounceRef.current) clearTimeout(skyviewDebounceRef.current);
    skyviewDebounceRef.current = setTimeout(() => {
      fetchSkyview(centerRa, centerDec, fov, survey);
    }, 500);
  }, [computeLST, lon, lat, panX, panY, fov, survey, fetchSkyview]);

  const handleMouseUp = useCallback(() => {
    isPanning.current = false;
  }, []);

  useEffect(() => {
    if (!mapRef.current || !issData) return;
    if (issMarkerRef.current) {
      issMarkerRef.current.setLatLng([issData.lat, issData.lon]);
    } else {
      const icon = L.divIcon({ html: '🛰️', className: '', iconSize: [24, 24] });
      issMarkerRef.current = L.marker([issData.lat, issData.lon], { icon, interactive: false }).addTo(mapRef.current);
    }
  }, [issData]);

  const initMap = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    mapRef.current = L?.map(node, { zoomControl: false, scrollWheelZoom: false }).setView([20, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(mapRef.current);
    setTimeout(() => mapRef.current?.invalidateSize(), 150);
  }, []);

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-white">
      <div className="max-w-7xl mx-auto p-6">
        <header className="mb-6">
          <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
            <span>🔭</span>
            <span>Planetary Explorer & Star Map</span>
          </h1>
          <p className="text-slate-400">Real-time astronomical view from your location</p>
          {locationError && (
            <div className="mt-2 text-sm text-yellow-400 bg-yellow-900/20 px-3 py-2 rounded">
              ⚠️ {locationError}
            </div>
          )}
        </header>

        {error && (
          <div className="mb-4 p-4 bg-red-900/30 border border-red-500 rounded-lg">
            <p className="text-red-400">{error}</p>
            <button onClick={() => window.location.reload()} className="mt-2 px-4 py-2 bg-red-600 hover:bg-red-700 rounded">
              Retry
            </button>
          </div>
        )}

        <div className="mb-6 flex flex-wrap gap-3 items-center">
          <select value={survey} onChange={(e) => setSurvey(e.target.value)} className="bg-slate-800 border border-slate-600 rounded px-3 py-2 text-sm">
            <option>DSS2 Red</option>
            <option>DSS2 Blue</option>
            <option>2MASS-K</option>
            <option>RASS-Int</option>
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showConstellations} onChange={(e) => setShowConstellations(e.target.checked)} />
            Constellations
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showConstellationNames} onChange={(e) => setShowConstellationNames(e.target.checked)} />
            Names
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showPlanetLabels} onChange={(e) => setShowPlanetLabels(e.target.checked)} />
            Planet Labels
          </label>
          <div className="flex items-center gap-2 text-sm">
            <span>Time:</span>
            <input type="range" min="-12" max="12" step="1" value={timeOffset} onChange={(e) => setTimeOffset(Number(e.target.value))} className="w-32" />
            <span>{timeOffset > 0 ? `+${timeOffset}` : timeOffset}h</span>
          </div>
        </div>

        <div className="relative mb-8 bg-slate-900 rounded-lg overflow-hidden border border-slate-700">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 z-10">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-3"></div>
                <p className="text-slate-400">Acquiring Deep Sky Imagery...</p>
              </div>
            </div>
          )}
          {!loading && !skyviewImage && (
            <div className="absolute bottom-4 left-4 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded z-10">
              Deep sky imagery unavailable — showing star chart only
            </div>
          )}
          <canvas
            ref={canvasRef}
            width={1200}
            height={500}
            style={{ height: '500px', width: '100%', cursor: isPanning.current ? 'grabbing' : 'grab' }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          />
        </div>

        <section className="mb-8">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <span>🪐</span>
            <span>Solar System Positions</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {(Array.isArray(planets) ? planets : []).map((planet, idx) => (
              <div key={idx} className="bg-slate-900 border border-slate-700 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-2xl">{planet.symbol}</span>
                  <h3 className="font-semibold">{planet.name}</h3>
                </div>
                <div className="text-sm text-slate-400 space-y-1">
                  <div>RA: {typeof planet.ra === 'number' ? planet.ra.toFixed(2) : 'N/A'}°</div>
                  <div>Dec: {typeof planet.dec === 'number' ? planet.dec.toFixed(2) : 'N/A'}°</div>
                  <div>Magnitude: {typeof planet.magnitude === 'number' ? planet.magnitude.toFixed(1) : 'N/A'}</div>
                  <div>Rise: {planet.rise_time}</div>
                  <div>Set: {planet.set_time}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <span>🛰️</span>
            <span>ISS Live Track</span>
          </h2>
          <div className="bg-slate-900 border border-slate-700 rounded-lg p-4">
            {issData ? (
              <>
                <div className="mb-3 text-sm text-slate-400">
                  <div>Latitude: {typeof issData.lat === 'number' ? issData.lat.toFixed(4) : 'N/A'}°</div>
                  <div>Longitude: {typeof issData.lon === 'number' ? issData.lon.toFixed(4) : 'N/A'}°</div>
                  <div>Updated: {issData.timestamp}</div>
                </div>
                <div ref={initMap} style={{ height: '240px', width: '100%', maxHeight: '70vh' }} className="rounded border border-slate-600"></div>
              </>
            ) : (
              <p className="text-slate-500">Awaiting ISS telemetry...</p>
            )}
          </div>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <span>🌍</span>
            <span>Exoplanet Archive</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-96 overflow-y-auto">
            {(Array.isArray(exoplanets) ? exoplanets : []).slice(0, 30).map((exo, idx) => (
              <div key={idx} className="bg-slate-900 border border-slate-700 rounded-lg p-4">
                <h3 className="font-semibold text-blue-400 mb-2">{exo.name}</h3>
                <div className="text-sm text-slate-400 space-y-1">
                  <div>Host Star: {exo.host_star}</div>
                  <div>Discovered: {typeof exo.year_discovered === 'number' ? exo.year_discovered : 'N/A'}</div>
                  <div>Radius: {typeof exo.radius_earth === 'number' ? exo.radius_earth.toFixed(2) : 'N/A'} R⊕</div>
                  <div>Mass: {typeof exo.mass_earth === 'number' ? exo.mass_earth.toFixed(2) : 'N/A'} M⊕</div>
                  <div>Orbital Period: {typeof exo.orbital_period_days === 'number' ? exo.orbital_period_days.toFixed(1) : 'N/A'} days</div>
                  <div>Distance: {typeof exo.distance_ly === 'number' ? exo.distance_ly.toFixed(1) : 'N/A'} ly</div>
                  <div className="text-xs text-slate-500 mt-2">By: {exo.discovered_by}</div>
                </div>
              </div>
            ))}
          </div>
          {(!Array.isArray(exoplanets) || exoplanets.length === 0) && (
            <p className="text-slate-500 text-center py-8">No exoplanet data available</p>
          )}
        </section>
      </div>
    </div>
  );
};
export default PlanetaryexplorerstarmapLayoutCe_02;