import React, { useState } from 'react';



const GlobalRealtimeMapLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [legendOpen, setLegendOpen] = useState<boolean>(true);
  const [activeLayer, setActiveLayer] = useState<string>('all');
  const [fullscreen, setFullscreen] = useState<boolean>(false);

  const layers: { id: string; label: string; color: string }[] = [
    { id: 'all', label: 'All Signals', color: '#38bdf8' },
    { id: 'seismic', label: 'Seismic', color: '#f97316' },
    { id: 'weather', label: 'Weather', color: '#22d3ee' },
    { id: 'ocean', label: 'Oceanic', color: '#3b82f6' },
    { id: 'space', label: 'Space Weather', color: '#a78bfa' },
    { id: 'hazard', label: 'Hazards', color: '#ef4444' },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* ── Header ───────────────────────────────────────────── */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/80 px-6 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Collapse control panel' : 'Expand control panel'}
            className="rounded-lg border border-slate-700 bg-slate-800/70 p-2 text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300"
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-sky-900/40">
            <Globe2 size={20} className="text-white" />
          </div>
          <div className="leading-tight">
            <h1 className="text-lg font-semibold tracking-tight text-white">
              Global Real-Time Map
            </h1>
            <p className="text-xs text-slate-400">
              Live planetary telemetry · seismic, atmospheric, oceanic &amp; space domains
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-emerald-700/60 bg-emerald-900/30 px-3 py-1 text-xs font-medium text-emerald-300 sm:flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            LIVE FEED
          </span>
          <button
            type="button"
            onClick={() => setLegendOpen((prev) => !prev)}
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              legendOpen
                ? 'border-sky-600 bg-sky-900/40 text-sky-200'
                : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers size={14} /> Legend
            </span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((prev) => !prev)}
            aria-label="Toggle fullscreen map"
            className="rounded-lg border border-slate-700 bg-slate-800/70 p-2 text-slate-300 transition-colors hover:border-sky-500 hover:text-sky-300"
          >
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </header>

      {/* ── Body ─────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 w-full overflow-hidden">
        {/* Sidebar / layer controls */}
        {!fullscreen && sidebarOpen && (
          <aside className="hidden w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-slate-800 bg-slate-900/50 p-4 md:flex">
            <div>
              <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                <SlidersHorizontal size={12} /> Data Layers
              </h2>
              <div className="flex flex-col gap-1.5">
                {(Array.isArray(layers) ? layers : []).map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setActiveLayer(layer.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      activeLayer === layer.id
                        ? 'border-sky-600 bg-sky-950/60 text-white'
                        : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: layer.color }}
                      />
                      {layer.label}
                    </span>
                    {activeLayer === layer.id && <CheckCircle2 size={14} className="text-sky-400" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <h3 className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                <Activity size={12} /> Stream Status
              </h3>
              <p className="text-xs leading-relaxed text-slate-400">
                Feeds refresh automatically. Select a layer to isolate its markers on the
                global canvas.
              </p>
            </div>
          </aside>
        )}

        {/* Main content area — features injected here */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          <section
            id="global-realtime-map-content"
            data-active-layer={activeLayer}
            className="relative flex min-h-0 w-full flex-1 flex-col gap-4 p-4"
          >
            {/* Map + feature mount point */}
            <div className="relative w-full overflow-visible rounded-2xl border border-slate-800 bg-slate-900/40 shadow-inner shadow-black/40">
              <div
                id="global-realtime-map-canvas"
                className="w-full rounded-2xl"
                style={{ height: '520px', width: '100%', maxHeight: '70vh' }}
              />
              {legendOpen && (
                <div
                  className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-slate-700 bg-slate-950/85 px-3 py-2 text-[11px] text-slate-300 backdrop-blur"
                  style={{ zIndex: 1000 }}
                >
                  <div className="mb-1 font-semibold uppercase tracking-widest text-slate-500">
                    Legend
                  </div>
                  {(Array.isArray(layers) ? layers : [])
                    .filter((l) => l.id !== 'all')
                    .map((l) => (
                      <div key={l.id} className="flex items-center gap-2 py-0.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: l.color }}
                        />
                        {l.label}
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Secondary panels mount point */}
            <div
              id="global-realtime-map-panels"
              className="flex w-full flex-wrap gap-4"
            />
          </section>
        </main>
      </div>
    </div>
  );
};
export default GlobalRealtimeMapLayout;