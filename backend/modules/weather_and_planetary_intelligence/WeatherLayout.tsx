import React, { useState } from 'react';



const WeatherLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<string>('current');

  const navItems: Array<{ id: string; label: string }> = [
    { id: 'current', label: 'Current Conditions' },
    { id: 'hourly', label: 'Hourly Forecast' },
    { id: 'daily', label: '14-Day Outlook' },
    { id: 'radar', label: 'Live Radar' },
    { id: 'alerts', label: 'Active Alerts' },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`${sidebarOpen ? 'w-64' : 'w-16'} shrink-0 border-r border-slate-800 bg-slate-900/70 transition-all duration-300 flex flex-col`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800">
          {sidebarOpen && (
            <span className="text-sm font-semibold tracking-wide text-sky-400 uppercase">
              Atmosphere
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="p-2 rounded-md text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition-colors"
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <Menu size={18} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                  isActive
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Cloud size={16} className="shrink-0" />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {sidebarOpen && (
          <div className="px-4 py-3 border-t border-slate-800 text-[11px] leading-relaxed text-slate-500">
            Multi-model ensemble intelligence. Data refreshes automatically.
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="shrink-0 border-b border-slate-800 bg-slate-900/50 backdrop-blur px-6 py-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-slate-50 flex items-center gap-2">
                <Globe2 size={20} className="text-sky-400" />
                Weather &amp; Atmosphere
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Live conditions, radar, and extended forecast intelligence for your location.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
                <Activity size={12} />
                Live Feed
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-800/70 px-3 py-1 text-[11px] text-slate-400 capitalize">
                {activeView}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="w-full px-6 py-5 space-y-5">
            <section
              id="weather-feature-slot"
              data-view={activeView}
              className="w-full min-h-[320px] rounded-xl border border-slate-800 bg-slate-900/40 p-5"
            />
          </div>
        </main>
      </div>
    </div>
  );
};
export default WeatherLayout;