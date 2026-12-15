import React, { useState } from 'react';



const OceanicIntelligenceLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeRegion, setActiveRegion] = useState<string>('North Atlantic');
  const [showSST, setShowSST] = useState<boolean>(true);
  const [showCurrents, setShowCurrents] = useState<boolean>(true);

  const regions: { name: string; lat: number; lon: number }[] = [
    { name: 'North Atlantic', lat: 40.0, lon: -40.0 },
    { name: 'Gulf Stream', lat: 35.0, lon: -65.0 },
    { name: 'Equatorial Pacific', lat: 0.0, lon: -150.0 },
    { name: 'South Atlantic', lat: -30.0, lon: -20.0 },
    { name: 'Indian Ocean', lat: -20.0, lon: 75.0 },
    { name: 'North Pacific', lat: 40.0, lon: 160.0 },
  ];

  const currentRegion = regions.find((r) => r.name === activeRegion) ?? regions[0];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`${
          sidebarOpen ? 'w-72' : 'w-0'
        } shrink-0 overflow-hidden border-r border-slate-800 bg-slate-900/70 transition-all duration-300`}
      >
        <div className="flex h-full w-72 flex-col gap-5 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/15 ring-1 ring-cyan-400/30">
              <Waves size={20} className="text-cyan-300" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-wide text-slate-100">Marine Ops</p>
              <p className="text-[11px] uppercase tracking-widest text-slate-500">Basin Control</p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              <Globe2 size={13} className="text-slate-500" />
              Ocean Basin
            </label>
            <select
              value={activeRegion}
              onChange={(e) => setActiveRegion(e.target.value)}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40"
            >
              {regions.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
            <p className="font-mono text-[11px] text-slate-500">
              {currentRegion.lat.toFixed(2)}°, {currentRegion.lon.toFixed(2)}°
            </p>
          </div>

          <div className="space-y-2">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              <Layers size={13} className="text-slate-500" />
              Map Layers
            </p>
            <button
              type="button"
              onClick={() => setShowSST((prev) => !prev)}
              className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors ${
                showSST
                  ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
              }`}
            >
              <span className="flex items-center gap-2">
                <Thermometer size={15} />
                Sea Surface Temp
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {showSST ? 'On' : 'Off'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowCurrents((prev) => !prev)}
              className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors ${
                showCurrents
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
              }`}
            >
              <span className="flex items-center gap-2">
                <Navigation2 size={15} />
                Surface Currents
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {showCurrents ? 'On' : 'Off'}
              </span>
            </button>
          </div>

          <div className="mt-auto rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              <Activity size={13} className="text-emerald-400" />
              Feed Status
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Open-Meteo Marine · OWM SST tiles · HYCOM currents. Basin selection drives all
              downstream marine queries.
            </p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/60 px-6 py-4 backdrop-blur">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Collapse basin panel' : 'Expand basin panel'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-950 text-slate-400 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
            >
              {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold tracking-tight text-slate-50">
                Oceanic Intelligence
              </h1>
              <p className="truncate text-xs text-slate-500">
                {activeRegion} · sea state, thermal structure &amp; circulation analysis
              </p>
            </div>
          </div>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <CircleDot size={12} />
              Live Telemetry
            </span>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <section
            id="oceanic-content-root"
            data-region={activeRegion}
            data-lat={currentRegion.lat}
            data-lon={currentRegion.lon}
            data-sst={showSST ? 'on' : 'off'}
            data-currents={showCurrents ? 'on' : 'off'}
            className="flex w-full flex-col gap-5"
          />
        </main>
      </div>
    </div>
  );
};
export default OceanicIntelligenceLayout;