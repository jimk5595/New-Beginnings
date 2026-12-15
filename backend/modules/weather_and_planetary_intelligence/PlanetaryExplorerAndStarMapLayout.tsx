import React, { useState } from 'react';



const PlanetaryExplorerAndStarMapLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activePanel, setActivePanel] = useState<string>('sky');

  const panels: { id: string; label: string }[] = [
    { id: 'sky', label: 'Deep Sky' },
    { id: 'planets', label: 'Solar System' },
    { id: 'iss', label: 'ISS Track' },
    { id: 'exoplanets', label: 'Exoplanet Archive' },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`${sidebarOpen ? 'w-64' : 'w-0'} shrink-0 overflow-hidden border-r border-slate-800 bg-slate-900/60 transition-all duration-300`}
      >
        <div className="flex h-full w-64 flex-col p-4">
          <div className="mb-6 flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-indigo-400" />
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
              Observation Deck
            </span>
          </div>
          <nav className="flex flex-col gap-1">
            {panels.map((panel) => (
              <button
                key={panel.id}
                type="button"
                onClick={() => setActivePanel(panel.id)}
                className={`rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                  activePanel === panel.id
                    ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                {panel.label}
              </button>
            ))}
          </nav>
          <div className="mt-auto rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Sky imagery sourced from NASA SkyView. Star catalog from ESA Gaia DR3.
            </p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/40 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              className="rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-indigo-500/60 hover:text-indigo-200"
            >
              {sidebarOpen ? '‹' : '›'}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight text-slate-50">
                Planetary Explorer &amp; Star Map
              </h1>
              <p className="truncate text-xs text-slate-500">
                Real-time celestial positions, deep-sky survey imagery, and orbital telemetry
              </p>
            </div>
          </div>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-emerald-300">
              Live Feed
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-800/60 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {panels.find((p) => p.id === activePanel)?.label ?? 'Deep Sky'}
            </span>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1600px] px-6 py-6">
            <section
              id="planetary-explorer-content"
              data-active-panel={activePanel}
              className="min-h-[520px] w-full rounded-xl border border-slate-800 bg-slate-900/30 p-4"
            />
          </div>
        </main>
      </div>
    </div>
  );
};
export default PlanetaryExplorerAndStarMapLayout;