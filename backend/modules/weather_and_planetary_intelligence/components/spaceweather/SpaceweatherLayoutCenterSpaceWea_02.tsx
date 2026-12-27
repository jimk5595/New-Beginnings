import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MapPinOff } from 'lucide-react';



const SpaceweatherLayoutCenterSpaceWea_02:  React.FC = () => {
  const [spaceData, setSpaceData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const auroraLayerRef = useRef<L.Polygon | null>(null);

  const API_BASE = '/api/weather_and_planetary_intelligence';

  const fetchSpaceWeather = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/space/current`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSpaceData(data);
    } catch (e: any) {
      setError(e.message || 'Failed to fetch space weather data');
      setSpaceData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSpaceWeather();
    const timeout = setTimeout(() => {
      if (loading) {
        setError('Request timed out after 10 seconds');
        setLoading(false);
      }
    }, 10000);
    const interval = setInterval(fetchSpaceWeather, 300000);
    return () => { clearTimeout(timeout); clearInterval(interval); };
  }, [fetchSpaceWeather]);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const map = L?.map(mapRef.current, {
      center: [50, 0],
      zoom: 2,
      minZoom: 2,
      maxZoom: 6,
      zoomControl: true,
      scrollWheelZoom: false
    });
    map.setMaxBounds([[-85, -180], [85, 180]]);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OSM',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);

    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  useEffect(() => {
    if (!map || !markerLayerRef.current) return;

    markerLayerRef.current.clearLayers();
    if (auroraLayerRef.current) {
      map.removeLayer(auroraLayerRef.current);
      auroraLayerRef.current = null;
    }

    if (!spaceData || typeof spaceData.aurora_oval_lat !== 'number') return;

    const ovalLat = spaceData.aurora_oval_lat as number;
    const kpIndex = typeof spaceData.kp_index === 'number' ? spaceData.kp_index : 0;

    let color = '#8b5cf6';
    if (ovalLat < 55) color = '#ef4444';
    else if (ovalLat < 60) color = '#f97316';

    const points: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 5) {
      let lat = ovalLat;
      if (lon >= 240 - 360 && lon <= 300 - 360) {
        lat -= 3;
      }
      if (lon >= -120 && lon <= -60) {
        lat -= 3;
      }
      points.push([lat, lon]);
    }
    for (let lon = 180; lon >= -180; lon -= 5) {
      let lat = ovalLat + 8;
      if (lon >= -120 && lon <= -60) {
        lat += 8;
      }
      points.push([lat, lon]);
    }

    const polygon = L.polygon(points, {
      color: color,
      fillColor: color,
      fillOpacity: 0.2,
      weight: 2,
      opacity: 0.8
    }).addTo(map);
    auroraLayerRef.current = polygon;

    const stations = Array.isArray(spaceData.observation_stations) ? spaceData.observation_stations : [];
    stations?.forEach((st: any) => {
      if (typeof st.lat === 'number' && typeof st.lon === 'number') {
        L.circleMarker([st.lat, st.lon], {
          radius: 5,
          color: '#22d3ee',
          fillColor: '#22d3ee',
          fillOpacity: 0.7,
          weight: 1
        }).bindPopup(`<b>${st.name || 'Station'}</b><br>Kp: ${st.kp ?? '--'}`).addTo(markerLayerRef.current!);
      }
    });
  }, [spaceData]);

  const getKpColor = (kp: number): string => {
    if (kp >= 8) return '#ef4444';
    if (kp >= 6) return '#f97316';
    if (kp >= 4) return '#eab308';
    if (kp >= 2) return '#22c55e';
    return '#3b82f6';
  };

  const getGeomagneticStatus = (): { label: string; color: string } => {
    const kp = spaceData?.kp_index;
    if (typeof kp !== 'number') return { label: 'Unknown', color: '#6b7280' };
    if (kp >= 8) return { label: 'Extreme Storm', color: '#ef4444' };
    if (kp >= 7) return { label: 'Severe Storm', color: '#dc2626' };
    if (kp >= 6) return { label: 'Moderate Storm', color: '#f97316' };
    if (kp >= 4) return { label: 'Active', color: '#eab308' };
    if (kp >= 2) return { label: 'Unsettled', color: '#22c55e' };
    return { label: 'Quiet', color: '#3b82f6' };
  };

  const status = getGeomagneticStatus();

  return (
    <div className="flex flex-col w-full h-full" style={{ minHeight: '100%' }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
        <div className="flex items-center gap-3">
          <Globe2 size={22} className="text-purple-400" />
          <h2 className="text-lg font-semibold text-white tracking-tight">Aurora Oval & Geomagnetic Activity</h2>
        </div>
        <div className="flex items-center gap-3">
          <span
            className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
            style={{ backgroundColor: status.color + '22', color: status.color, border: `1px solid ${status.color}55` }}
          >
            {status.label}
          </span>
          <button
            onClick={fetchSpaceWeather}
            className="p-2 rounded-lg bg-slate-700/50 hover:bg-slate-600/70 text-slate-300 transition-colors"
            title="Refresh"
          >
            <Loader2 size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 p-3 rounded-lg bg-red-900/30 border border-red-700/50 flex items-center justify-between">
          <span className="text-red-300 text-sm">{error}</span>
          <button onClick={fetchSpaceWeather} className="text-xs px-3 py-1 rounded bg-red-700/50 text-red-200 hover:bg-red-600/50">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 px-4 py-3">
        {[
          { label: 'Kp Index', value: typeof spaceData?.kp_index === 'number' ? spaceData.kp_index.toFixed(1) : '--', icon: <SignalMedium size={16} />, color: getKpColor(typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : 0) },
          { label: 'Solar Wind', value: typeof spaceData?.solar_wind_speed === 'number' ? `${Math.round(spaceData.solar_wind_speed)} km/s` : '--', icon: <Wind size={16} />, color: '#22d3ee' },
          { label: 'IMF Bz', value: typeof spaceData?.imf_bz === 'number' ? `${spaceData.imf_bz.toFixed(1)} nT` : '--', icon: <Navigation2 size={16} />, color: typeof spaceData?.imf_bz === 'number' && spaceData.imf_bz < 0 ? '#ef4444' : '#22c55e' },
          { label: 'Plasma Density', value: typeof spaceData?.plasma_density === 'number' ? `${spaceData.plasma_density.toFixed(1)} p/cm³` : '--', icon: <Droplets size={16} />, color: '#a78bfa' },
          { label: 'Radio Flux', value: typeof spaceData?.radio_flux_sfu === 'number' ? `${Math.round(spaceData.radio_flux_sfu)} sfu` : '--', icon: <SignalHigh size={16} />, color: '#fbbf24' },
          { label: 'Aurora Boundary', value: typeof spaceData?.aurora_oval_lat === 'number' ? `${spaceData.aurora_oval_lat.toFixed(1)}°N` : '--', icon: <MapPinOff size={16} />, color: '#8b5cf6' }
        ].map((tile, i) => (
          <div key={i} className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-3 flex flex-col gap-1">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span style={{ color: tile.color }}>{tile.icon}</span>
              {tile.label}
            </div>
            <div className="text-lg font-bold text-white">{tile.value}</div>
          </div>
        ))}
      </div>

      <div className="relative mx-4 rounded-xl overflow-hidden border border-slate-700/40" style={{ height: '480px', width: 'calc(100% - 2rem)', maxHeight: '70vh' }}>
        <div ref={mapRef} style={{ height: '100%', width: '100%' }} />
        {loading && !spaceData && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 z-[1000]">
            <div className="flex flex-col items-center gap-2">
              <Loader2 size={28} className="animate-spin text-purple-400" />
              <span className="text-sm text-slate-400">Loading auroral data...</span>
            </div>
          </div>
        )}
        <div className="absolute bottom-4 left-4 z-[1000] bg-slate-900/90 backdrop-blur-sm rounded-lg p-3 border border-slate-700/50 pointer-events-none">
          <div className="text-xs font-semibold text-slate-300 mb-2">Aurora Visibility</div>
          <div className="flex flex-col gap-1">
            {[
              { color: '#ef4444', label: '< 55° — Strong storm' },
              { color: '#f97316', label: '55–60° — Moderate' },
              { color: '#8b5cf6', label: '> 60° — Quiet conditions' }
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-2 text-xs text-slate-400">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                {item.label}
              </div>
            ))}
          </div>
        </div>
        {spaceData?.aurora_oval_lat != null && (
          <div className="absolute top-3 right-3 z-[1000] bg-slate-900/90 backdrop-blur-sm rounded-lg px-3 py-2 border border-slate-700/50 pointer-events-none">
            <div className="text-xs text-slate-400">Oval Southernmost Lat</div>
            <div className="text-lg font-bold" style={{ color: typeof spaceData.aurora_oval_lat < 55 ? '#ef4444' : typeof spaceData.aurora_oval_lat < 60 ? '#f97316' : '#8b5cf6' }}>
              {typeof spaceData.aurora_oval_lat === 'number' ? spaceData.aurora_oval_lat.toFixed(1) : '--'}°N
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 px-4 py-3 pb-4">
        <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4">
          <div className="flex items-center gap-2 mb-3">
            <SunDim size={16} className="text-yellow-400" />
            <span className="text-sm font-semibold text-slate-200">Solar Activity (24h)</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              { cls: 'X', count: spaceData?.solar_flares_24h?.X ?? 0, color: '#ef4444' },
              { cls: 'M', count: spaceData?.solar_flares_24h?.M ?? 0, color: '#f97316' },
              { cls: 'C', count: spaceData?.solar_flares_24h?.C ?? 0, color: '#eab308' }
            ].map((f, i) => (
              <div key={i} className="text-center">
                <div className="text-2xl font-bold" style={{ color: f.count > 0 ? f.color : '#475569' }}>{f.count}</div>
                <div className="text-xs text-slate-500">{f.cls}-Class</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Disc size={16} className="text-cyan-400" />
            <span className="text-sm font-semibold text-slate-200">CME Detections (7d)</span>
          </div>
          <div className="flex items-end gap-4">
            <div>
              <div className="text-3xl font-bold text-white">{typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : '--'}</div>
              <div className="text-xs text-slate-500">Events</div>
            </div>
            {typeof spaceData?.cme_latest_speed === 'number' && (
              <div>
                <div className="text-xl font-bold text-cyan-300">{Math.round(spaceData.cme_latest_speed)}</div>
                <div className="text-xs text-slate-500">km/s (latest)</div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Gauge size={16} className="text-emerald-400" />
            <span className="text-sm font-semibold text-slate-200">Geomagnetic Assessment</span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Kp Index</span>
              <span className="font-mono font-bold" style={{ color: getKpColor(typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : 0) }}>
                {typeof spaceData?.kp_index === 'number' ? spaceData.kp_index.toFixed(1) : '--'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${typeof spaceData?.kp_index === 'number' ? Math.min(100, (spaceData.kp_index / 9) * 100) : 0}%`,
                  backgroundColor: getKpColor(typeof spaceData?.kp_index === 'number' ? spaceData.kp_index : 0)
                }}
              />
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Bz Component</span>
              <span className={`font-mono font-bold ${typeof spaceData?.imf_bz === 'number' && spaceData.imf_bz < -5 ? 'text-red-400' : typeof spaceData?.imf_bz === 'number' && spaceData.imf_bz < 0 ? 'text-orange-400' : 'text-green-400'}`}>
                {typeof spaceData?.imf_bz === 'number' ? `${spaceData.imf_bz.toFixed(1)} nT` : '--'}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-2">
              {typeof spaceData?.kp_index === 'number' && spaceData.kp_index >= 6
                ? '⚠️ Storm-level geomagnetic activity. HF radio and satellite operations may be impacted.'
                : typeof spaceData?.kp_index === 'number' && spaceData.kp_index >= 4
                ? 'Active conditions. Minor effects on power grids at high latitudes possible.'
                : 'Quiet to unsettled. Aurora visible at high latitudes only.'}
            </div>
          </div>
        </div>
      </div>

      {spaceData?.persona_analysis && (
        <div className="mx-4 mb-4 rounded-xl bg-slate-800/40 border border-slate-700/30 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Beaker size={14} className="text-purple-400" />
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Julian Rourke — Heliospheric Analysis</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
            {typeof spaceData.persona_analysis === 'string' ? spaceData.persona_analysis?.slice(0, 600) : ''}
          </p>
        </div>
      )}
    </div>
  );
};
export default SpaceweatherLayoutCenterSpaceWea_02;