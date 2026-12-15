import React, { useState } from 'react';



const SpaceWeatherLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeSection, setActiveSection] = useState<string>('overview');

  const sections: { id: string; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'solar-wind', label: 'Solar Wind' },
    { id: 'geomagnetic', label: 'Geomagnetic' },
    { id: 'aurora', label: 'Auroral Oval' },
    { id: 'flares', label: 'Flares & CME' },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-0'
        } shrink-0 overflow-hidden border-r border-slate-800 bg-slate-900/60 transition-all duration-300`}
      >
        <div className="flex h-full w-64 flex-col p-4">
          <div className="mb-6 flex items-center gap-2">
            <Sun size={20} className="text-amber-400" />
            <span className="text-sm font-semibold tracking-wide text-slate-200">
              SPACE WEATHER
            </span>
          </div>
          <nav className="flex flex-col gap-1">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveSection(section.id)}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  activeSection === section.id
                    ? 'bg-indigo-600/20 text-indigo-300 ring-1 ring-indigo-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Activity size={14} />
                {section.label}
              </button>
            ))}
          </nav>
          <div className="mt-auto rounded-md border border-slate-800 bg-slate-900 p-3">
            <p className="text-xs uppercase tracking-wider text-slate-500">
              Data Source
            </p>
            <p className="mt-1 text-xs text-slate-400">NOAA SWPC · Live Feed</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/40 px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle sidebar"
              className="rounded-md border border-slate-700 p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              {sidebarOpen ? <PanelLeftClose size={16} /> : <Menu size={16} />}
            </button>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-50">
                Space Weather Intelligence
              </h1>
              <p className="text-xs text-slate-500">
                Heliophysical monitoring ·{' '}
                {sections.find((s) => s.id === activeSection)?.label ?? 'Overview'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-600/40 bg-emerald-500/10 px-3 py-1">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span className="text-xs font-medium text-emerald-300">LIVE</span>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl px-6 py-6">
            <section
              id="space-weather-content"
              data-active-section={activeSection}
              className="min-h-[400px] w-full rounded-lg border border-slate-800 bg-slate-900/30 p-4"
            />
          </div>
        </main>
      </div>
    </div>
  );
};
export default SpaceWeatherLayout;