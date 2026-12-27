import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OpenStreetMap } from 'lucide-react';



const PlanetaryexplorerstarmapLayoutBo_04:  React.FC = () => {
  const [issPosition, setIssPosition] = useState<{ lat: number; lon: number } | null>(null);
  const [issData, setIssData] = useState<any>({});
  const [crewData, setCrewData] = useState<any[]>([]);
  const [nextPass, setNextPass] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<string>('');
  const mapRef = useRef<HTMLDivElement | null>(null);
  const markerLayerRef = useRef<any>(null);
  const issMarkerRef = useRef<any>(null);

  const fetchISSPosition = useCallback(async () => {
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/iss');
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          setIssPosition({ lat: data.latitude, lon: data.longitude });
          setIssData(data);
          setLastUpdate(data.timestamp || new Date().toISOString());
        }
      } else {
        setError('ISS tracking temporarily unavailable');
      }
    } catch (err) {
      console.error('ISS fetch error:', err);
      setError('ISS tracking connection failed');
    }
  }, []);

  const fetchCrewInfo = useCallback(async () => {
    try {
      if (res.ok) {
        if (Array.isArray(data.crew)) {
          setCrewData(data.crew);
        }
      }
    } catch (err) {
      console.error('Crew fetch error:', err);
    }
  }, []);

  const fetchNextPass = useCallback(async (lat: number, lon: number) => {
    try {
      if (res.ok) {
        setNextPass(data);
      }
    } catch (err) {
      console.error('Pass prediction error:', err);
    }
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setLoading(false);
      setError('ISS data acquisition timed out after 10 seconds');
    }, 10000);

    const loadAll = async () => {
      await Promise.all([fetchISSPosition(), fetchCrewInfo()]);
      setLoading(false);
      clearTimeout(timeout);
    };

    loadAll();
    return () => clearTimeout(timeout);
  }, [fetchISSPosition, fetchCrewInfo]);

  useEffect(() => {
    if (!navigator.geolocation) {
      fetchNextPass(40.7128, -74.0060);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        fetchNextPass(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        fetchNextPass(40.7128, -74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchNextPass]);

  useEffect(() => {
    const interval = setInterval(fetchISSPosition, 5000);
    return () => clearInterval(interval);
  }, [fetchISSPosition]);

  useEffect(() => {
    if (!mapRef.current || !issPosition) return;

    if (!(window as any).L) return;
    const L = (window as any).L;

    const map = L?.map(mapRef.current, {
      zoomControl: false,
      scrollWheelZoom: false
    }).setView([issPosition.lat, issPosition.lon], 3);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 5
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);

    const issIcon = L.divIcon({
      html: '<div style="font-size: 24px;">🛰️</div>',
      className: '',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    issMarkerRef.current = L.marker([issPosition.lat, issPosition.lon], {
      icon: issIcon,
      interactive: false
    }).addTo(markerLayerRef.current);

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      if (map) map.remove();
    };
  }, [issPosition]);

  useEffect(() => {
    if (!issMarkerRef.current || !issPosition) return;
    issMarkerRef.current.setLatLng([issPosition.lat, issPosition.lon]);
  }, [issPosition]);

  if (loading) {
    return (
      <div className="w-full min-h-screen overflow-y-auto bg-slate-950 p-6">
        <div className="flex items-center justify-center h-96">
          <div className="text-slate-400 text-lg">Acquiring ISS telemetry...</div>
        </div>
      </div>
    );
  }

  if (error && !issPosition) {
    return (
      <div className="w-full min-h-screen overflow-y-auto bg-slate-950 p-6">
        <div className="bg-slate-900 border border-red-500/30 rounded-lg p-6 max-w-2xl mx-auto">
          <h3 className="text-red-400 text-xl font-semibold mb-3">Module View Error</h3>
          <code className="block bg-slate-950 p-3 rounded text-sm text-slate-300 mb-4">{error}</code>
          <button
            onClick={() => {
              setError(null);
              setLoading(true);
              fetchISSPosition();
            }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="text-4xl">🛰️</div>
          <div>
            <h2 className="text-2xl font-bold text-white">International Space Station Tracker</h2>
            <p className="text-slate-400 text-sm">Live orbital position • Updated every 5 seconds</p>
          </div>
        </div>

        {error && (
          <div className="bg-yellow-900/20 border border-yellow-500/30 rounded-lg p-3 text-yellow-300 text-sm">
            ⚠️ {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="bg-slate-800 px-4 py-3 border-b border-slate-700">
              <h3 className="text-white font-semibold">Ground Track Position</h3>
            </div>
            <div ref={mapRef} style={{ height: '480px', width: '100%' }}></div>
          </div>

          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
              <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
                <span>📍</span> Current Position
              </h3>
              {issPosition && (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Latitude:</span>
                    <span className="text-white font-mono">{typeof issPosition.lat === 'number' ? issPosition.lat.toFixed(4) : 'N/A'}°</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Longitude:</span>
                    <span className="text-white font-mono">{typeof issPosition.lon === 'number' ? issPosition.lon.toFixed(4) : 'N/A'}°</span>
                  </div>
                  {typeof issData.altitude === 'number' && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Altitude:</span>
                      <span className="text-white font-mono">{issData.altitude.toFixed(1)} km</span>
                    </div>
                  )}
                  {typeof issData.velocity === 'number' && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Velocity:</span>
                      <span className="text-white font-mono">{issData.velocity.toFixed(1)} km/s</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-700">
                    <span className="text-slate-500 text-xs">Last update: {lastUpdate}</span>
                  </div>
                </div>
              )}
            </div>

            {nextPass && nextPass.visible && (
              <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4">
                <h3 className="text-blue-300 font-semibold mb-2 flex items-center gap-2">
                  <span>👁️</span> Next Visible Pass
                </h3>
                <div className="space-y-1 text-sm">
                  {nextPass.start_time && (
                    <div className="text-white">{nextPass.start_time}</div>
                  )}
                  {nextPass.duration && (
                    <div className="text-slate-300">Duration: {nextPass.duration} minutes</div>
                  )}
                  {nextPass.max_elevation && (
                    <div className="text-slate-300">Max elevation: {typeof nextPass.max_elevation === 'number' ? nextPass.max_elevation.toFixed(0) : 'N/A'}°</div>
                  )}
                </div>
              </div>
            )}

            {crewData.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
                  <span>👨‍🚀</span> Current Crew ({crewData.length})
                </h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {(Array.isArray(crewData) ? crewData : []).map((member, idx) => (
                    <div key={idx} className="bg-slate-800 rounded p-2 text-sm">
                      <div className="text-white font-medium">{member.name || `Crew Member ${idx + 1}`}</div>
                      {member.role && <div className="text-slate-400 text-xs">{member.role}</div>}
                      {member.spacecraft && (
                        <div className="text-slate-500 text-xs mt-1">Vessel: {member.spacecraft}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
          <h3 className="text-white font-semibold mb-3">Orbital Statistics</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div className="bg-slate-800 rounded p-3">
              <div className="text-slate-400 mb-1">Orbital Period</div>
              <div className="text-white text-lg font-semibold">~92 min</div>
            </div>
            <div className="bg-slate-800 rounded p-3">
              <div className="text-slate-400 mb-1">Orbits per Day</div>
              <div className="text-white text-lg font-semibold">~15.5</div>
            </div>
            <div className="bg-slate-800 rounded p-3">
              <div className="text-slate-400 mb-1">Inclination</div>
              <div className="text-white text-lg font-semibold">51.6°</div>
            </div>
            <div className="bg-slate-800 rounded p-3">
              <div className="text-slate-400 mb-1">Launch Date</div>
              <div className="text-white text-lg font-semibold">Nov 1998</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default PlanetaryexplorerstarmapLayoutBo_04;