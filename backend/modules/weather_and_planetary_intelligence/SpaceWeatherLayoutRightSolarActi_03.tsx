import React, { useCallback, useEffect, useState } from 'react';



const SpaceWeatherLayoutRightSolarActi_03:  React.FC = () => {
  const [spaceData, setSpaceData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [sdoImage, setSdoImage] = React.useState<string | null>(null);
  const [expandedFlare, setExpandedFlare] = React.useState<number | null>(null);

  const fetchSpace = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => { setLoading(false); setError('Telemetry request timed out — retry below.'); }, 10000);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/space/current');
      const data = res.ok ? await res.json() : {};
      setSpaceData(data);
      if (data.sdo_image_url) setSdoImage(data.sdo_image_url);
      else setSdoImage(null);
    } catch (e: any) {
      setSpaceData({});
      setError('Space weather telemetry temporarily unavailable.');
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSpace();
    const iv = setInterval(fetchSpace, 300000);
    return () => clearInterval(iv);
  }, [fetchSpace]);

  const flares24h = spaceData?.solar_flares_24h ?? { X: 0, M: 0, C: 0 };
  const flareList: any[] = Array.isArray(spaceData?.flare_events) ? spaceData.flare_events : [];
  const radioFlux = typeof spaceData?.radio_flux_sfu === 'number' ? spaceData.radio_flux_sfu : null;
  const sunspotNumber = typeof spaceData?.sunspot_number === 'number' ? spaceData.sunspot_number : null;
  const cmeCount = typeof spaceData?.cme_count_7d === 'number' ? spaceData.cme_count_7d : null;
  const cmeSpeed = typeof spaceData?.cme_latest_speed === 'number' ? spaceData.cme_latest_speed : null;
  const cmeArrival = spaceData?.cme_arrival_estimate ?? null;

  const fluxActivity = radioFlux === null ? 'Awaiting telemetry' : radioFlux >= 200 ? 'Very High' : radioFlux >= 150 ? 'High' : radioFlux >= 100 ? 'Moderate' : 'Low';
  const totalFlares = (flares24h.X || 0) + (flares24h.M || 0) + (flares24h.C || 0);

  const arrivalEstimate = (): string => {
    if (cmeArrival) return String(cmeArrival);
    if (cmeSpeed && cmeSpeed > 0) {
      const hours = Math.round(149600000 / cmeSpeed / 3600);
      const eta = new Date(Date.now() + hours * 3600000);
      return `~${hours}h transit — ETA ${eta.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    }
    return 'No Earth-directed CME detected';
  };

  const classColor = (cls: string): string => {
    const c = (cls || '').toUpperCase();
    if (c.startsWith('X')) return '#ef4444';
    if (c.startsWith('M')) return '#f97316';
    if (c.startsWith('C')) return '#eab308';
    return '#64748b';
  };

  return (
    <div className="w-full flex flex-col gap-4 p-4 bg-slate-900 rounded-xl border border-slate-700" style={{ overflow: 'visible' }}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <Sun size={20} className="text-amber-400" /> Solar Activity
        </h3>
        <button onClick={fetchSpace} className="text-xs px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 flex items-center gap-1">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && (
        <div className="text-xs text-amber-400 bg-amber-950/40 border border-amber-800 rounded-md px-3 py-2 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchSpace} className="underline ml-2">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-slate-800/70 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Solar Flux (10.7cm)</div>
          <div className="text-2xl font-bold text-amber-300">{radioFlux !== null ? `${Math.round(radioFlux)} sfu` : <span className="text-sm text-slate-500">Sensor offline</span>}</div>
          <div className={`text-xs mt-1 ${radioFlux === null ? 'text-slate-500' : radioFlux >= 150 ? 'text-orange-400' : 'text-emerald-400'}`}>{fluxActivity}</div>
        </div>
        <div className="bg-slate-800/70 rounded-lg p-3 border border-slate-700">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Sunspot Number</div>
          <div className="text-2xl font-bold text-orange-300">{sunspotNumber !== null ? sunspotNumber : <span className="text-sm text-slate-500">Awaiting telemetry</span>}</div>
          <div className="text-xs mt-1 text-slate-400">{sunspotNumber !== null ? (sunspotNumber >= 150 ? 'Active cycle phase' : sunspotNumber >= 60 ? 'Moderate activity' : 'Quiet disk') : '—'}</div>
        </div>
      </div>

      <div className="bg-slate-800/70 rounded-lg p-3 border border-slate-700">
        <div className="flex items-center gap-2 mb-2">
          <Zap size={14} className="text-yellow-400" />
          <span className="text-sm font-semibold text-slate-200">Solar Flares — Last 24h</span>
          <span className="ml-auto text-xs text-slate-400">{totalFlares} events</span>
        </div>
        <div className="flex gap-2 mb-3">
          {(['X', 'M', 'C'] as const).map(cls => (
            <div key={cls} className="flex-1 text-center rounded-md py-1.5 border" style={{ borderColor: classColor(cls), background: `${classColor(cls)}15` }}>
              <div className="text-lg font-bold" style={{ color: classColor(cls) }}>{flares24h[cls] ?? 0}</div>
              <div className="text-[10px] text-slate-400">{cls}-class</div>
            </div>
          ))}
        </div>
        {flareList.length > 0 ? (
          <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
            {flareList.map((f: any, i: number) => (
              <button key={i} onClick={() => setExpandedFlare(expandedFlare === i ? null : i)} className="w-full text-left rounded-md px-2 py-1.5 bg-slate-900/60 hover:bg-slate-900 border border-slate-700/50">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ color: classColor(f.class || f.flare_class || ''), background: `${classColor(f.class || f.flare_class || '')}20` }}>{f.class || f.flare_class || '—'}</span>
                  <span className="text-xs text-slate-300">{f.time || f.time_str || f.peak_time || ''}</span>
                  {f.region && <span className="text-[10px] text-slate-500 ml-auto">AR {f.region}</span>}
                </div>
                {expandedFlare === i && (
                  <div className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                    Peak flux: {typeof f.flux === 'number' ? f.flux.toExponential(2) : (f.flux || 'N/A')} W/m² · Source: NOAA GOES X-ray sensor{f.region ? ` · Active Region ${f.region}` : ''}. {(f.class || '').toUpperCase().startsWith('X') ? 'X-class events can trigger planet-wide radio blackouts and radiation storms.' : (f.class || '').toUpperCase().startsWith('M') ? 'M-class events cause brief regional HF radio degradation.' : 'C-class events have minimal Earth impact.'}
                  </div>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-500 py-2">{loading ? 'Acquiring GOES X-ray telemetry…' : totalFlares > 0 ? `${totalFlares} flares counted — detailed event list not provided by feed.` : 'No significant flares detected in the past 24 hours.'}</div>
        )}
      </div>

      <div className="bg-slate-800/70 rounded-lg p-3 border border-slate-700">
        <div className="flex items-center gap-2 mb-2">
          <Globe2 size={14} className="text-cyan-400" />
          <span className="text-sm font-semibold text-slate-200">CME Detection — 7 Day Window</span>
        </div>
        <div className="flex items-center gap-4">
          <div>
            <div className="text-2xl font-bold text-cyan-300">{cmeCount !== null ? cmeCount : <span className="text-sm text-slate-500">N/A</span>}</div>
            <div className="text-[10px] text-slate-500 uppercase">Detections</div>
          </div>
          <div className="flex-1">
            <div className="text-xs text-slate-300">{cmeSpeed !== null ? `Latest CME speed: ${Math.round(cmeSpeed)} km/s` : 'No recent CME velocity data'}</div>
            <div className={`text-xs mt-1 ${cmeSpeed && cmeSpeed > 800 ? 'text-red-400' : 'text-slate-400'}`}>
              <span className="font-semibold">Earth arrival:</span> {arrivalEstimate()}
            </div>
            {cmeSpeed !== null && cmeSpeed > 800 && <div className="text-[11px] text-red-400 mt-1">⚠ Fast halo CME — elevated geomagnetic storm risk on arrival.</div>}
          </div>
        </div>
      </div>

      <div className="bg-slate-800/70 rounded-lg p-3 border border-slate-700">
        <div className="flex items-center gap-2 mb-2">
          <Camera size={14} className="text-purple-400" />
          <span className="text-sm font-semibold text-slate-200">NASA SDO — Current Solar Disk</span>
        </div>
        {sdoImage ? (
          <img src={sdoImage} alt="NASA SDO current solar imagery" className="w-full rounded-md border border-slate-700" style={{ maxHeight: '320px', objectFit: 'contain', background: '#000' }} onError={() => setSdoImage(null)} />
        ) : (
          <div className="relative w-full rounded-md overflow-hidden border border-slate-700" style={{ height: '220px', background: 'radial-gradient(circle at 50% 50%, #1a1206 0%, #020617 80%)' }}>
            <img
              src="https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0193.jpg"
              alt="SDO AIA 193Å live solar disk"
              className="w-full h-full"
              style={{ objectFit: 'contain' }}
              onLoad={(e) => { (e.target as HTMLImageElement).style.opacity = '1'; }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
            <div className="absolute bottom-2 left-2 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-1 rounded">SDO/AIA 193Å — live feed direct from NASA GSFC</div>
          </div>
        )}
        <div className="text-[10px] text-slate-500 mt-1.5">Coronal holes appear as dark regions in EUV imagery — sources of high-speed solar wind streams reaching Earth 2–4 days later.</div>
      </div>

      {spaceData?.timestamp && (
        <div className="text-[10px] text-slate-500 text-right">Last updated: {new Date(spaceData.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} · Sources: NOAA SWPC · NASA DONKI · SDO/GSFC</div>
      )}
    </div>
  );
};
export default SpaceWeatherLayoutRightSolarActi_03;