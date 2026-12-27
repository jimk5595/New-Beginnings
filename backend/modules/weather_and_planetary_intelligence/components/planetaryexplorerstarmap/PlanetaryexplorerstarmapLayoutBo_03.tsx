import React, { useCallback, useEffect, useState } from 'react';



const PlanetaryexplorerstarmapLayoutBo_03:  React.FC = () => {
  const [planets, setPlanets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [personaAnalysis, setPersonaAnalysis] = useState<string>('');
  const [selectedPlanet, setSelectedPlanet] = useState<any | null>(null);
  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.006);

  const fetchPlanets = React.useCallback(async (userLat: number, userLon: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/astronomy/planets?lat=${userLat}&lon=${userLon}`);
      if (res.ok) {
        const data = await res.json();
        setPlanets(Array.isArray(data.planets) ? data.planets : []);
        setPersonaAnalysis(typeof data.persona_analysis === 'string' ? data.persona_analysis : '');
      } else {
        setError('Planet position data temporarily unavailable');
        setPlanets([]);
      }
    } catch {
      setError('Failed to acquire planetary positions');
      setPlanets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLon = pos.coords.longitude;
        setLat(userLat);
        setLon(userLon);
        fetchPlanets(userLat, userLon);
      },
      () => {
        setLat(40.7128);
        setLon(-74.006);
        fetchPlanets(40.7128, -74.006);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchPlanets]);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(false);
      setError('Data acquisition timed out after 10 seconds');
    }, 10000);
    return () => clearTimeout(t);
  }, []);

  const getPlanetColor = (name: string): string => {
    const colors: Record<string, string> = {
      Mercury: '#b0b0b0', Venus: '#f5c842', Mars: '#e07040',
      Jupiter: '#d4a574', Saturn: '#f0d890', Uranus: '#7de3f4', Neptune: '#4060e0'
    };
    return colors[name] || '#ffffff';
  };

  const getPlanetIcon = (name: string): React.ReactNode => {
    const size = 28;
    const color = getPlanetColor(name);
    return (
      <div style={{ width: size, height: size, borderRadius: '50%', background: `radial-gradient(circle at 35% 35%, ${color}, ${color}88)`, boxShadow: `0 0 8px ${color}66` }} />
    );
  };

  const formatNum = (val: any, decimals: number = 2): string => {
    if (typeof val === 'number') return val.toFixed(decimals);
    return 'N/A';
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen overflow-y-auto bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4" />
          <p className="text-slate-400 text-sm">Computing planetary ephemerides...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 p-4 md:p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-white flex items-center gap-3 mb-1">
          <span className="text-yellow-400">☀</span> Planet Positions
        </h2>
        <p className="text-slate-400 text-sm">Current solar system positions relative to Earth — computed live from orbital mechanics</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button onClick={() => fetchPlanets(lat, lon)} className="px-3 py-1 bg-red-700 text-white text-xs rounded hover:bg-red-600">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
        {(Array.isArray(planets) ? planets : []).map((planet: any) => (
          <div
            key={planet.name || Math.random().toString()}
            onClick={() => setSelectedPlanet(selectedPlanet?.name === planet.name ? null : planet)}
            className={`relative rounded-xl border transition-all cursor-pointer p-4 ${
              selectedPlanet?.name === planet.name
                ? 'bg-slate-800 border-blue-500 shadow-lg shadow-blue-500/10'
                : 'bg-slate-900 border-slate-700 hover:border-slate-500'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              {getPlanetIcon(planet.name)}
              <div>
                <h3 className="text-white font-semibold text-base">{typeof planet.name === 'string' ? planet.name : 'Unknown'}</h3>
                <p className="text-slate-500 text-xs">{typeof planet.type === 'string' ? planet.type : 'Planet'}</p>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Distance from Earth</span>
                <span className="text-white font-mono">{formatNum(planet.distance_au, 3)} AU</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Magnitude</span>
                <span className="text-white font-mono">{formatNum(planet.magnitude, 1)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Right Ascension</span>
                <span className="text-white font-mono">{formatNum(planet.ra, 2)}°</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Declination</span>
                <span className="text-white font-mono">{formatNum(planet.dec, 2)}°</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Rise Time</span>
                <span className="text-emerald-400 font-mono text-xs">{typeof planet.rise_time === 'string' ? planet.rise_time : 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Set Time</span>
                <span className="text-orange-400 font-mono text-xs">{typeof planet.set_time === 'string' ? planet.set_time : 'N/A'}</span>
              </div>
            </div>

            {selectedPlanet?.name === planet.name && (
              <div className="mt-3 pt-3 border-t border-slate-700 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Constellation</span>
                  <span className="text-purple-300 text-xs">{typeof planet.constellation === 'string' ? planet.constellation : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Visible Window</span>
                  <span className="text-cyan-300 text-xs">{typeof planet.visible_window === 'string' ? planet.visible_window : 'Check rise/set'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Azimuth</span>
                  <span className="text-white font-mono text-xs">{formatNum(planet.azimuth, 1)}°</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Altitude</span>
                  <span className="text-white font-mono text-xs">{formatNum(planet.altitude, 1)}°</span>
                </div>
                {typeof planet.phase === 'number' && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Illumination</span>
                    <span className="text-yellow-300 font-mono text-xs">{formatNum(planet.phase * 100, 0)}%</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {planets.length === 0 && !loading && !error && (
        <div className="text-center py-12 text-slate-500">
          <p>No planetary data available. Try refreshing.</p>
          <button onClick={() => fetchPlanets(lat, lon)} className="mt-3 px-4 py-2 bg-blue-700 text-white rounded-lg text-sm hover:bg-blue-600">Refresh Data</button>
        </div>
      )}

      {personaAnalysis && (
        <div className="mt-6 p-4 bg-slate-900 border border-slate-700 rounded-xl">
          <h3 className="text-purple-300 font-semibold text-sm mb-2 flex items-center gap-2">
            <span>🔭</span> Bonnie Kensington — Astronomical Analysis
          </h3>
          <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{personaAnalysis}</p>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-slate-900 border border-slate-700 rounded-xl">
          <h3 className="text-white font-semibold text-sm mb-3">Visibility Summary</h3>
          <div className="space-y-2">
            {(Array.isArray(planets) ? planets : []).filter((p: any) => typeof p.altitude === 'number' && p.altitude > 0).map((p: any) => (
              <div key={`vis-${p.name}`} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: getPlanetColor(p.name) }} />
                  <span className="text-white">{typeof p.name === 'string' ? p.name : '?'}</span>
                </div>
                <span className="text-emerald-400">Above horizon ({formatNum(p.altitude, 1)}°)</span>
              </div>
            ))}
            {(Array.isArray(planets) ? planets : []).filter((p: any) => typeof p.altitude === 'number' && p.altitude <= 0).length === 0 && (
              <p className="text-slate-500 text-xs">No planets currently above the horizon for your location.</p>
            )}
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-700 rounded-xl">
          <h3 className="text-white font-semibold text-sm mb-3">Closest Approaches Today</h3>
          <div className="space-y-2">
            {(Array.isArray(planets) ? planets : [])
              .slice()
              .sort((a: any, b: any) => (typeof a.distance_au === 'number' ? a.distance_au : 999) - (typeof b.distance_au === 'number' ? b.distance_au : 999))
              .slice(0, 4)
              .map((p: any) => (
                <div key={`close-${p.name}`} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: getPlanetColor(p.name) }} />
                    <span className="text-white">{typeof p.name === 'string' ? p.name : '?'}</span>
                  </div>
                  <span className="text-cyan-300 font-mono">{formatNum(p.distance_au, 3)} AU</span>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
export default PlanetaryexplorerstarmapLayoutBo_03;