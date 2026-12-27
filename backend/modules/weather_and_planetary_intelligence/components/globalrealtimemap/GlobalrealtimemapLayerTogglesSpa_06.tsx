import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GlobalRealTimeMap, OpenStreetMap } from 'lucide-react';



const GlobalrealtimemapLayerTogglesSpa_06:  React.FC = () => {
  const mapRef = useRef<any>(null);
  const coordsRef = useRef<{ lat: number; lon: number }>({ lat: 40.7128, lon: -74.0060 });
  const markerLayersRef = useRef<Record<string, any>>({});
  const issMarkerRef = useRef<any>(null);

  const [lat, setLat] = useState<number>(40.7128);
  const [lon, setLon] = useState<number>(-74.0060);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  // Layer toggle states
  const [showSolar, setShowSolar] = useState<boolean>(true);
  const [showAurora, setShowAurora] = useState<boolean>(true);
  const [showISS, setShowISS] = useState<boolean>(true);
  const [showPlanets, setShowPlanets] = useState<boolean>(false);

  // Data states
  const [spaceData, setSpaceData] = useState<any>(null);
  const [issPosition, setIssPosition] = useState<{ lat: number; lon: number } | null>(null);
  const [planetPositions, setPlanetPositions] = useState<any[]>([]);
  const [auroraOvalLat, setAuroraOvalLat] = useState<number>(66.5);
  const [kpIndex, setKpIndex] = useState<number | null>(null);
  const [solarWindSpeed, setSolarWindSpeed] = useState<number | null>(null);
  const [bzValue, setBzValue] = useState<number | null>(null);
  const [radioFlux, setRadioFlux] = useState<number | null>(null);
  const [solarFlares, setSolarFlares] = useState<{ X: number; M: number; C: number }>({ X: 0, M: 0, C: 0 });
  const [selectedEvent, setSelectedEvent] = useState<any>(null);

  const MODULE = 'weather_and_planetary_intelligence';

  const fetchAll = React.useCallback(async (targetLat: number, targetLon: number) => {
    setLoading(true);
    setError(null);
    try {
      const [spaceRes, issRes, planetRes] = await Promise.all([
        fetch(`/api/${MODULE}/space/current`),
        fetch(`http://api.open-notify.org/iss-now.json`),
        fetch(`/api/${MODULE}/astronomy/planets?lat=${targetLat}&lon=${targetLon}`)
      ]);

      if (spaceRes.ok) {
        const sd = await spaceRes.json();
        setSpaceData(sd);
        if (typeof sd.kp_index === 'number') setKpIndex(sd.kp_index);
        if (typeof sd.solar_wind_speed === 'number') setSolarWindSpeed(sd.solar_wind_speed);
        if (typeof sd.bz_gsm === 'number' || typeof sd.imf_bz === 'number') setBzValue(sd.bz_gsm ?? sd.imf_bz);
        if (typeof sd.radio_flux_sfu === 'number') setRadioFlux(sd.radio_flux_sfu);
        if (sd.solar_flares_24h) setSolarFlares(sd.solar_flares_24h);
        if (typeof sd.aurora_oval_lat === 'number') setAuroraOvalLat(sd.aurora_oval_lat);
      } else {
        setError('Space weather data temporarily unavailable');
      }

      if (issRes.ok) {
        const issData = await issRes.json();
        const iLat = parseFloat(issData?.iss_position?.latitude ?? 0);
        const iLon = parseFloat(issData?.iss_position?.longitude ?? 0);
        if (!isNaN(iLat) && !isNaN(iLon)) setIssPosition({ lat: iLat, lon: iLon });
      }

      if (planetRes.ok) {
        const pd = await planetRes.json();
        if (Array.isArray(pd.planets)) setPlanetPositions(pd.planets);
      }

      setLastUpdated(new Date().toLocaleTimeString());
    } catch (e) {
      setError('Network error — retry available');
    } finally {
      setLoading(false);
    }
  }, []);

  // Geolocation init with timeout
  useEffect(() => {
    if (!navigator.geolocation) {
      fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        coordsRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setLat(pos.coords.latitude);
        setLon(pos.coords.longitude);
        fetchAll(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocationError('📍 Location access denied — using default coordinates.');
        fetchAll(coordsRef.current.lat, coordsRef.current.lon);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchAll]);

  // Timeout guard for loading skeleton resolution
  useEffect(() => {
    const t = setTimeout(() => {
      if (loading) {
        setLoading(false);
        setError('Data acquisition timed out — tap Retry.');
      }
    }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  // Auto-refresh every 60s for ISS, 300s for space weather
  useEffect(() => {
    const issInterval = setInterval(async () => {
      try {
        const r = await fetch('http://api.open-notify.org/iss-now.json');
        if (r.ok) {
          const d = await r.json();
          if (!isNaN(iLat) && !isNaN(iLon)) setIssPosition({ lat: iLat, lon: iLon });
        }
      } catch {}
    }, 5000);
    const spaceInterval = setInterval(() => fetchAll(coordsRef.current.lat, coordsRef.current.lon), 300000);
    return () => { clearInterval(issInterval); clearInterval(spaceInterval); };
  }, [fetchAll]);

  // Map callback ref
  const mapCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || mapRef.current) return;
    const { lat: cLat, lon: cLon } = coordsRef.current;
    const map = L?.map(node, { zoomControl: true, scrollWheelZoom: false, minZoom: 2, maxZoom: 10 }).setView([cLat, cLon], 3);
    map.setMaxBounds([[-85, -180], [85, 180]]);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '©CartoDB ©OpenStreetMap contributors',
      zIndex: 100
    }).addTo(map);
    markerLayersRef.current = {
      solar: L.layerGroup().addTo(map),
      aurora: L.layerGroup().addTo(map),
      iss: L.layerGroup().addTo(map),
      planets: L.layerGroup()
    };
    setTimeout(() => map.invalidateSize(), 150);
    mapRef.current = map;
  }, []);

  // Re-center on state change
  useEffect(() => {
    if (mapRef.current && lat !== 0 && lon !== 0) {
      mapRef.current.setView([lat, lon], mapRef.current.getZoom());
    }
  }, [lat, lon]);

  // Visibility guard
  useEffect(() => {
    if (mapRef.current) setTimeout(() => mapRef.current?.invalidateSize(), 100);
  });

  // Aurora oval rendering
  useEffect(() => {
    const layer = markerLayersRef.current.aurora;
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showAurora) return;

    const color = auroraOvalLat < 55 ? '#ef4444' : auroraOvalLat < 60 ? '#f97316' : '#8b5cf6';
    const points: [number, number][] = [];
    for (let lng = -180; lng <= 180; lng += 5) {
      let latOffset = 0;
      if (lng >= -120 && lng <= -60) latOffset = -3;
      points.push([auroraOvalLat + latOffset, lng]);
    }
    // Close the ring going south
    for (let lng = 180; lng >= -180; lng -= 5) {
      let latOffset = 0;
      if (lng >= -120 && lng <= -60) latOffset = -3;
      points.push([auroraOvalLat - 8 + latOffset, lng]);
    }
    if (points.length > 2) {
      L.polygon(points, { color, fillColor: color, fillOpacity: 0.15, weight: 2 }).addTo(layer);
    }
    console.log('[GlobalRealTimeMap] aurora oval plotted at lat:', auroraOvalLat);
  }, [auroraOvalLat, showAurora]);

  // ISS marker rendering
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showISS || !issPosition) return;

    const issIcon = L.divIcon({
      html: '<div style="font-size:22px;line-height:1;">🛰️</div>',
      className: '',
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    const marker = L.marker([issPosition.lat, issPosition.lon], { icon: issIcon, interactive: false }).addTo(layer);
    marker.bindPopup(`<b>International Space Station</b><br/>Lat: ${issPosition.lat.toFixed(4)}°<br/>Lon: ${issPosition.lon.toFixed(4)}°<br/>Altitude: ~408 km<br/>Speed: 27,600 km/h`);
    issMarkerRef.current = marker;
    console.log('[GlobalRealTimeMap] ISS marker plotted');
  }, [issPosition, showISS]);

  // Solar activity indicators
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showSolar) return;

    // Sub-solar point indicator
    const now = new Date();
    const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
    const subSolarLon = -((utcHours - 12) * 15);
    const normalizedLon = ((subSolarLon + 540) % 360) - 180;

    L.circleMarker([0, normalizedLon], {
      radius: 12,
      color: '#fbbf24',
      fillColor: '#f59e0b',
      fillOpacity: 0.7,
      weight: 2
    }).addTo(layer).bindPopup(`<b>Sub-Solar Point</b><br/>Longitude: ${normalizedLon.toFixed(1)}°<br/>Solar Flux: ${typeof radioFlux === 'number' ? radioFlux.toFixed(1) + ' sfu' : 'N/A'}<br/>Kp Index: ${typeof kpIndex === 'number' ? kpIndex.toFixed(1) : 'N/A'}`);

    // Geomagnetic storm severity zone
    if (typeof kpIndex === 'number' && kpIndex >= 5) {
      const stormColor = kpIndex >= 8 ? '#ef4444' : kpIndex >= 6 ? '#f97316' : '#fbbf24';
      L.circleMarker([65, 0], {
        radius: 18,
        color: stormColor,
        fillColor: stormColor,
        fillOpacity: 0.4,
        weight: 3
      }).addTo(layer).bindPopup(`<b>⚠ Geomagnetic Storm Active</b><br/>Kp: ${kpIndex.toFixed(1)}<br/>Bz: ${typeof bzValue === 'number' ? bzValue.toFixed(1) + ' nT' : 'N/A'}<br/>Solar Wind: ${typeof solarWindSpeed === 'number' ? solarWindSpeed.toFixed(0) + ' km/s' : 'N/A'}`);
    }
    console.log('[GlobalRealTimeMap] solar markers plotted');
  }, [spaceData, showSolar, kpIndex, bzValue, solarWindSpeed, radioFlux]);

  // Planet positions overlay
  useEffect(() => {
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showPlanets || planetPositions.length === 0) return;

    const planetColors: Record<string, string> = {
      Mercury: '#9ca3af', Venus: '#fbbf24', Mars: '#ef4444', Jupiter: '#f97316',
      Saturn: '#eab308', Uranus: '#06b6d4', Neptune: '#3b82f6'
    };
    const planetSymbols: Record<string, string> = {
      Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', Uranus: '⛢', Neptune: '♆'
    };

    planetPositions?.forEach((p: any) => {
      if (typeof p.ra !== 'number' || typeof p.dec !== 'number') return;
      const displayLat = Math.max(-85, Math.min(85, p.dec));
      const displayLon = ((p.ra / 24) * 360 - 180);
      const symbol = planetSymbols[p.name] || '●';

      L.circleMarker([displayLat, displayLon], {
        radius: Math.max(5, 10 - (typeof p.magnitude === 'number' ? p.magnitude * 0.5 : 3)),
        color,
        fillColor: color,
        fillOpacity: 0.8,
        weight: 2
      }).addTo(layer).bindPopup(
        `<b>${symbol} ${p.name}</b><br/>RA: ${typeof p.ra === 'number' ? p.ra.toFixed(2) : 'N/A'}h<br/>Dec: ${typeof p.dec === 'number' ? p.dec.toFixed(2) : 'N/A'}°<br/>Magnitude: ${typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : 'N/A'}${p.rise_time ? '<br/>Rise: ' + p.rise_time : ''}${p.set_time ? '<br/>Set: ' + p.set_time : ''}`
      );
    });
    console.log('[GlobalRealTimeMap] planet markers plotted:', planetPositions.length);
  }, [planetPositions, showPlanets]);

  // Toggle handlers
  const toggleLayer = (layerKey: string, setter: React.Dispatch<React.SetStateAction<boolean>>) => {
    setter(prev => {
      const next = !prev;
      const l = markerLayersRef.current[layerKey];
      if (mapRef.current && l) {
        next ? mapRef.current.addLayer(l) : mapRef.current.removeLayer(l);
      }
      return next;
    });
  };

  const getKpLabel = (): { text: string; color: string } => {
    if (kpIndex === null) return { text: 'Awaiting Telemetry', color: '#64748b' };
    if (kpIndex >= 8) return { text: 'Severe Storm G4+', color: '#ef4444' };
    if (kpIndex >= 7) return { text: 'Extreme Storm G3', color: '#dc2626' };
    if (kpIndex >= 6) return { text: 'Strong Storm G2', color: '#f97316' };
    if (kpIndex >= 5) return { text: 'Minor Storm G1', color: '#fbbf24' };
    if (kpIndex >= 4) return { text: 'Active', color: '#22d3ee' };
    return { text: 'Quiet', color: '#22c55e' };
  };

  const kpStatus = getKpLabel();

  return (
    <div className="flex flex-col w-full min-h-screen" style={{ backgroundColor: '#0f172a', overflowY: 'auto' }}>
      {/* Header */}
      <div className="w-full px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid #1e293b' }}>
        <div className="flex items-center gap-3">
          <Globe2 size={22} style={{ color: '#3b82f6' }} />
          <div>
            <h2 className="text-lg font-bold" style={{ color: '#f1f5f9' }}>Space & Solar Intelligence Layer</h2>
            <p className="text-xs" style={{ color: '#64748b' }}>
              Solar activity · Aurora forecast · ISS tracking · Planetary positions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {lastUpdated && (
            <span className="text-xs" style={{ color: '#64748b' }}>Updated: {lastUpdated}</span>
          )}
          <button
            onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium"
            style={{ backgroundColor: '#1e293b', color: '#94a3b8', border: '1px solid #334155' }}
          >
            <RefreshCw size={12} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error banners */}
      {locationError && (
        <div className="mx-4 mt-2 px-3 py-2 rounded-lg text-xs" style={{ backgroundColor: '#1e293b', color: '#fbbf24', border: '1px solid #334155' }}>
          {locationError}
        </div>
      )}
      {error && (
        <div className="mx-4 mt-2 px-3 py-2 rounded-lg text-xs flex items-center justify-between" style={{ backgroundColor: '#1e293b', color: '#f87171', border: '1px solid #7f1d1d' }}>
          <span>{error}</span>
          <button
            onClick={() => fetchAll(coordsRef.current.lat, coordsRef.current.lon)}
            className="ml-2 px-2 py-1 rounded text-xs"
            style={{ backgroundColor: '#7f1d1d', color: '#fca5a5' }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Layer Toggles */}
      <div className="w-full px-4 py-3 flex flex-wrap gap-2" style={{ borderBottom: '1px solid #1e293b' }}>
        <button
          onClick={() => toggleLayer('solar', setShowSolar)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
          style={{
            backgroundColor: showSolar ? '#1e3a5f' : '#1e293b',
            color: showSolar ? '#60a5fa' : '#64748b',
            border: `1px solid ${showSolar ? '#3b82f6' : '#334155'}`
          }}
        >
          <Activity size={14} />
          Solar Activity
          <span className="ml-1 px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: showSolar ? '#1d4ed8' : '#374151', color: showSolar ? '#bfdbfe' : '#9ca3af' }}>
            {showSolar ? 'ON' : 'OFF'}
          </span>
        </button>
        <button
          onClick={() => toggleLayer('aurora', setShowAurora)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
          style={{
            backgroundColor: showAurora ? '#2d1b4e' : '#1e293b',
            color: showAurora ? '#a78bfa' : '#64748b',
            border: `1px solid ${showAurora ? '#8b5cf6' : '#334155'}`
          }}
        >
          <Layers size={14} />
          Aurora Forecast
          <span className="ml-1 px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: showAurora ? '#6d28d9' : '#374151', color: showAurora ? '#ddd6fe' : '#9ca3af' }}>
            {showAurora ? 'ON' : 'OFF'}
          </span>
        </button>
        <button
          onClick={() => toggleLayer('iss', setShowISS)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
          style={{
            backgroundColor: showISS ? '#1a2e1a' : '#1e293b',
            color: showISS ? '#4ade80' : '#64748b',
            border: `1px solid ${showISS ? '#22c55e' : '#334155'}`
          }}
        >
          <Navigation2 size={14} />
          ISS Live Track
          <span className="ml-1 px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: showISS ? '#166534' : '#374151', color: showISS ? '#bbf7d0' : '#9ca3af' }}>
            {showISS ? 'ON' : 'OFF'}
          </span>
        </button>
        <button
          onClick={() => toggleLayer('planets', setShowPlanets)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
          style={{
            backgroundColor: showPlanets ? '#3b1f0b' : '#1e293b',
            color: showPlanets ? '#fb923c' : '#64748b',
            border: `1px solid ${showPlanets ? '#f97316' : '#334155'}`
          }}
        >
          <StarOff size={14} />
          Planet Positions
          <span className="ml-1 px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: showPlanets ? '#9a3412' : '#374151', color: showPlanets ? '#fed7aa' : '#9ca3af' }}>
            {showPlanets ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Map Container */}
      <div className="relative w-full px-4 pt-3">
        <div ref={mapCallbackRef} style={{ height: '520px', width: '100%', maxHeight: '70vh', borderRadius: '12px', border: '1px solid #1e293b' }} />

        {/* On-map legend */}
        <div style={{ position: 'absolute', bottom: '24px', left: '28px', zIndex: 1000, pointerEvents: 'none', backgroundColor: 'rgba(15,23,42,0.92)', borderRadius: '8px', padding: '10px 14px', border: '1px solid #334155' }}>
          <div className="text-[10px] font-bold mb-2" style={{ color: '#94a3b8' }}>LAYER LEGEND</div>
          {showSolar && (
            <>
              <div className="flex items-center gap-2 mb-1">
                <span style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#fbbf24', display: 'inline-block' }} />
                <span className="text-[10px]" style={{ color: '#cbd5e1' }}>Sub-Solar Point</span>
              </div>
              <div className="flex items-center gap-2 mb-1">
                <span style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#ef4444', display: 'inline-block' }} />
                <span className="text-[10px]" style={{ color: '#cbd5e1' }}>Storm Zone (Kp≥5)</span>
              </div>
            </>
          )}
          {showAurora && (
            <div className="flex items-center gap-2 mb-1">
              <span style={{ width: 10, height: 10, borderRadius: '2px', backgroundColor: auroraOvalLat < 55 ? '#ef4444' : auroraOvalLat < 60 ? '#f97316' : '#8b5cf6', display: 'inline-block' }} />
              <span className="text-[10px]" style={{ color: '#cbd5e1' }}>Aurora Oval (lat {typeof auroraOvalLat === 'number' ? auroraOvalLat.toFixed(1) : '—'}°)</span>
            </div>
          )}
          {showISS && (
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px]" style={{ color: '#cbd5e1' }}>🛰️ ISS Current Position</span>
            </div>
          )}
          {showPlanets && (
            <>
              <div className="flex items-center gap-2 mb-1">
                <span style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#f97316', display: 'inline-block' }} />
                <span className="text-[10px]" style={{ color: '#cbd5e1' }}>Planet Positions (RA/Dec projected)</span>
              </div>
            </>
          )}
        </div>

        {/* Loading overlay */}
        {loading && (
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 1001, backgroundColor: 'rgba(15,23,42,0.85)', borderRadius: '12px', padding: '20px 30px', textAlign: 'center' }}>
            <Loader2 size={24} style={{ color: '#3b82f6', animation: 'spin 1s linear infinite' }} />
            <div className="text-xs mt-2" style={{ color: '#94a3b8' }}>Acquiring space weather telemetry...</div>
          </div>
        )}
      </div>

      {/* Space Weather Stat Cards */}
      <div className="w-full px-4 py-4" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
        {/* Kp Index Card */}
        <button
          onClick={() => setSelectedEvent({ type: 'Kp Index', value: kpIndex, label: 'Planetary K-Index', threshold: 'Kp ≥ 5 triggers geomagnetic storm classification', source: 'NOAA SWPC', explanation: kpIndex !== null ? `Current Kp of ${kpIndex.toFixed(1)} indicates ${kpStatus.text.toLowerCase()} geomagnetic conditions.` : 'Awaiting NOAA SWPC telemetry.' })}
          className="flex-1 rounded-xl p-4 text-left"
          style={{ minWidth: '140px', backgroundColor: '#1e293b', border: '1px solid #334155' }}
        >
          <div className="flex items-center gap-2 mb-2">
            <SignalHigh size={14} style={{ color: kpStatus.color }} />
            <span className="text-[10px] font-bold uppercase" style={{ color: '#64748b' }}>Kp Index</span>
          </div>
          <div className="text-2xl font-bold" style={{ color: typeof kpIndex === 'number' ? '#f1f5f9' : '#64748b' }}>
            {typeof kpIndex === 'number' ? kpIndex.toFixed(1) : '--'}
          </div>
          <div className="text-[10px] mt-1 font-medium" style={{ color: kpStatus.color }}>{kpStatus.text}</div>
        </button>

        {/* Solar Wind Speed */}
        <button
          onClick={() => setSelectedEvent({ type: 'Solar Wind', value: solarWindSpeed, label: 'Solar Wind Speed', threshold: '>600 km/s indicates coronal hole high-speed stream', source: 'NOAA SWPC DSCOVR', explanation: solarWindSpeed !== null ? `Solar wind at ${solarWindSpeed.toFixed(0)} km/s. ${solarWindSpeed > 500 ? 'Elevated speed suggests coronal hole influence.' : 'Within normal range.'}` : 'Awaiting sensor data.' })}
          className="flex-1 rounded-xl p-4 text-left"
          style={{ minWidth: '140px', backgroundColor: '#1e293b', border: '1px solid #334155' }}
        >
          <div className="flex items-center gap-2 mb-2">
            <Wind size={14} style={{ color: '#22d3ee' }} />
            <span className="text-[10px] font-bold uppercase" style={{ color: '#64748b' }}>Solar Wind</span>
          </div>
          <div className="text-2xl font-bold" style={{ color: typeof solarWindSpeed === 'number' ? '#f1f5f9' : '#64748b' }}>
            {typeof solarWindSpeed === 'number' ? `${solarWindSpeed.toFixed(0)}` : '--'}
            {typeof solarWindSpeed === 'number' && <span className="text-sm font-normal ml-1" style={{ color: '#64748b' }}>km/s</span>}
          </div>
          <div className="text-[10px] mt-1" style={{ color: '#64748b' }}>
            Bz: {typeof bzValue === 'number' ? `${bzValue.toFixed(1)} nT` : '--'}
          </div>
        </button>

        {/* Radio Flux */}
        <button
          onClick={() => setSelectedEvent({ type: 'Radio Flux', value: radioFlux, label: '10.7cm Radio Flux', threshold: '>150 sfu = high solar activity', source: 'NOAA SWPC', explanation: radioFlux !== null ? `F10.7 flux at ${radioFlux.toFixed(1)} sfu. ${radioFlux > 150 ? 'High solar activity level.' : radioFlux > 100 ? 'Moderate solar activity.' : 'Low solar activity.'}` : 'Awaiting F10.7 cm flux data.' })}
          className="flex-1 rounded-xl p-4 text-left"
          style={{ minWidth: '140px', backgroundColor: '#1e293b', border: '1px solid #334155' }}
        >
          <div className="flex items-center gap-2 mb-2">
            <SunDim size={14} style={{ color: '#fbbf24' }} />
            <span className="text-[10px] font-bold uppercase" style={{ color: '#64748b' }}>Radio Flux</span>
          </div>
          <div className="text-2xl font-bold" style={{ color: typeof radioFlux === 'number' ? '#f1f5f9' : '#64748b' }}>
            {typeof radioFlux === 'number' ? radioFlux.toFixed(1) : '--'}
            {typeof radioFlux === 'number' && <span className="text-sm font-normal ml-1" style={{ color: '#64748b' }}>sfu</span>}
          </div>
          <div className="text-[10px] mt-1" style={{ color: '#64748b' }}>F10.7 cm</div>
        </button>

        {/* Solar Flares */}
        <button
          onClick={() => setSelectedEvent({ type: 'Solar Flares', value: solarFlares, label: 'X/M/C-Class Flares (24h)', threshold: 'Any X-class flare triggers R-scale radio blackout', source: 'NOAA GOES-XRS', explanation: `${solarFlares.X} X-class, ${solarFlares.M} M-class, ${solarFlares.C} C-class flares in the past 24 hours.${solarFlares.X > 0 ? ' X-class flares can cause extreme radio blackouts.' : ''}` })}
          className="flex-1 rounded-xl p-4 text-left"
          style={{ minWidth: '140px', backgroundColor: '#1e293b', border: '1px solid #334155' }}
        >
          <div className="flex items-center gap-2 mb-2">
            <CloudLightning size={14} style={{ color: '#f97316' }} />
            <span className="text-[10px] font-bold uppercase" style={{ color: '#64748b' }}>Flares (24h)</span>
          </div>
          <div className="flex gap-3">
            <div>
              <span className="text-lg font-bold" style={{ color: solarFlares.X > 0 ? '#ef4444' : '#64748b' }}>{solarFlares.X}</span>
              <span className="text-[10px] ml-1" style={{ color: '#64748b' }}>X</span>
            </div>
            <div>
              <span className="text-lg font-bold" style={{ color: solarFlares.M > 0 ? '#f97316' : '#64748b' }}>{solarFlares.M}</span>
              <span className="text-[10px] ml-1" style={{ color: '#64748b' }}>M</span>
            </div>
            <div>
              <span className="text-lg font-bold" style={{ color: '#fbbf24' }}>{solarFlares.C}</span>
              <span className="text-[10px] ml-1" style={{ color: '#64748b' }}>C</span>
            </div>
          </div>
        </button>

        {/* Aurora Oval Lat */}
        <button
          onClick={() => setSelectedEvent({ type: 'Aurora Oval', value: auroraOvalLat, label: 'Aurora Visibility Boundary', threshold: 'Lower latitude = wider visibility from ground', source: 'Computed from Kp index', explanation: `Aurora oval southernmost boundary at ${typeof auroraOvalLat === 'number' ? auroraOvalLat.toFixed(1) : 'unknown'}° latitude. ${auroraOvalLat < 50 ? 'Exceptional aurora possible at mid-latitudes!' : auroraOvalLat < 60 ? 'Aurora visible from northern latitudes.' : 'Aurora confined to polar regions.'}` })}
          className="flex-1 rounded-xl p-4 text-left"
          style={{ minWidth: '140px', backgroundColor: '#1e293b', border: '1px solid #334155' }}
        >
          <div className="flex items-center gap-2 mb-2">
            <Globe2 size={14} style={{ color: '#8b5cf6' }} />
            <span className="text-[10px] font-bold uppercase" style={{ color: '#64748b' }}>Aurora Boundary</span>
          </div>
          <div className="text-2xl font-bold" style={{ color: '#f1f5f9' }}>
            {typeof auroraOvalLat === 'number' ? `${auroraOvalLat.toFixed(1)}°` : '--'}
          </div>
          <div className="text-[10px] mt-1" style={{ color: '#64748b' }}>Southernmost visibility</div>
        </button>

        {/* ISS Status */}
        <button
          onClick={() => setSelectedEvent({ type: 'ISS', value: issPosition, label: 'International Space Station', threshold: 'Orbits every 90 minutes at ~408 km altitude', source: 'open-notify.org', explanation: issPosition ? `ISS currently at ${issPosition.lat.toFixed(4)}°N, ${issPosition.lon.toFixed(4)}°E. Orbiting at approximately 27,600 km/h.` : 'Awaiting ISS position data.' })}
          className="flex-1 rounded-xl p-4 text-left"
          style={{ minWidth: '140px', backgroundColor: '#1e293b', border: '1px solid #334155' }}
        >
          <div className="flex items-center gap-2 mb-2">
            <Navigation2 size={14} style={{ color: '#4ade80' }} />
            <span className="text-[10px] font-bold uppercase" style={{ color: '#64748b' }}>ISS Position</span>
          </div>
          <div className="text-sm font-mono" style={{ color: issPosition ? '#f1f5f9' : '#64748b' }}>
            {issPosition ? `${issPosition.lat.toFixed(2)}°, ${issPosition.lon.toFixed(2)}°` : '--'}
          </div>
          <div className="text-[10px] mt-1" style={{ color: '#4ade80' }}>
            {issPosition ? '● LIVE' : '○ Searching...'}
          </div>
        </button>
      </div>

      {/* Planet Positions Panel */}
      {showPlanets && planetPositions.length > 0 && (
        <div className="w-full px-4 pb-4">
          <div className="rounded-xl p-4" style={{ backgroundColor: '#1e293b', border: '1px solid #334155' }}>
            <div className="flex items-center gap-2 mb-3">
              <Disc size={16} style={{ color: '#fb923c' }} />
              <span className="text-sm font-bold" style={{ color: '#f1f5f9' }}>Current Planet Positions</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {(Array.isArray(planetPositions) ? planetPositions : []).map((p: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => setSelectedEvent(p)}
                  className="rounded-lg px-3 py-2 text-left"
                  style={{ backgroundColor: '#0f172a', border: '1px solid #334155', minWidth: '120px' }}
                >
                  <div className="text-xs font-bold" style={{ color: '#f1f5f9' }}>{p.name || 'Unknown'}</div>
                  <div className="text-[10px] mt-1" style={{ color: '#94a3b8' }}>
                    RA: {typeof p.ra === 'number' ? p.ra.toFixed(2) : '—'}h · Dec: {typeof p.dec === 'number' ? p.dec.toFixed(1) : '—'}°
                  </div>
                  <div className="text-[10px]" style={{ color: '#64748b' }}>
                    Mag: {typeof p.magnitude === 'number' ? p.magnitude.toFixed(1) : '—'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Selected Event Detail Panel (Portal-style inline) */}
      {selectedEvent && (
        <div className="w-full px-4 pb-4">
          <div className="rounded-xl p-4 relative" style={{ backgroundColor: '#1e293b', border: '1px solid #3b82f6' }}>
            <button
              onClick={() => setSelectedEvent(null)}
              className="absolute top-2 right-2 px-2 py-1 rounded text-xs"
              style={{ backgroundColor: '#334155', color: '#94a3b8' }}
            >
              ✕ Close
            </button>
            <div className="text-sm font-bold mb-2" style={{ color: '#60a5fa' }}>
              {selectedEvent.label || selectedEvent.type || 'Event Detail'}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs" style={{ color: '#cbd5e1' }}>
              <div>
                <span className="font-semibold" style={{ color: '#94a3b8' }}>Value:</span>{' '}
                {typeof selectedEvent.value === 'number' ? selectedEvent.value.toFixed(2) : typeof selectedEvent.value === 'object' ? JSON.stringify(selectedEvent.value) : String(selectedEvent.value ?? 'N/A')}
              </div>
              <div>
                <span className="font-semibold" style={{ color: '#94a3b8' }}>Source:</span> {selectedEvent.source || 'Platform'}
              </div>
              <div className="col-span-2">
                <span className="font-semibold" style={{ color: '#94a3b8' }}>Threshold:</span> {selectedEvent.threshold || 'N/A'}
              </div>
              <div className="col-span-2">
                <span className="font-semibold" style={{ color: '#94a3b8' }}>Analysis:</span> {selectedEvent.explanation || 'No analysis available.'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Space Weather Persona Synthesis */}
      {spaceData?.persona_analysis && (
        <div className="w-full px-4 pb-6">
          <div className="rounded-xl p-4" style={{ backgroundColor: '#1e293b', border: '1px solid #334155' }}>
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={14} style={{ color: '#fbbf24' }} />
              <span className="text-xs font-bold" style={{ color: '#fbbf24' }}>Julian Rourke — Space Weather Analysis</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: '#94a3b8' }}>
              {typeof spaceData.persona_analysis === 'string' ? spaceData.persona_analysis?.slice(0, 600) : 'Analysis pending.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
export default GlobalrealtimemapLayerTogglesSpa_06;