import React, { useState } from 'react';



const SeismicAndVolcanicLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activePanel, setActivePanel] = useState<string>('overview');

  const panels: { id: string; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'seismic', label: 'Seismic Activity' },
    { id: 'volcanic', label: 'Volcanic Alerts' },
    { id: 'precursor', label: 'Precursor Analysis' },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-16'
        } flex-shrink-0 border-r border-slate-800 bg-slate-900/70 transition-all duration-300 ease-in-out`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800">
          {sidebarOpen && (
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              Monitoring
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {sidebarOpen ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
            </svg>
          </button>
        </div>
        <nav className="flex flex-col gap-1 p-2">
          {panels.map((panel) => (
            <button
              key={panel.id}
              type="button"
              onClick={() => setActivePanel(panel.id)}
              title={panel.label}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                activePanel === panel.id
                  ? 'bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              <span
                className={`h-2 w-2 flex-shrink-0 rounded-full ${
                  activePanel === panel.id ? 'bg-blue-400' : 'bg-slate-600'
                }`}
              />
              {sidebarOpen && <span className="truncate">{panel.label}</span>}
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex-shrink-0 border-b border-slate-800 bg-slate-900/50 px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
                Seismic &amp; Volcanic Intelligence
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Global earthquake monitoring, volcanic alert levels, and cross-domain precursor synthesis.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/60 px-3 py-1.5">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span className="text-xs font-medium uppercase tracking-wider text-slate-300">
                Live Feed
              </span>
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto w-full max-w-[1600px]">
            <section
              id="seismic-volcanic-content"
              data-active-panel={activePanel}
              className="min-h-[400px] w-full rounded-xl border border-slate-800 bg-slate-900/40 p-5"
            />
          </div>
        </main>
      </div>
    </div>
  );
};
export default SeismicAndVolcanicLayout;