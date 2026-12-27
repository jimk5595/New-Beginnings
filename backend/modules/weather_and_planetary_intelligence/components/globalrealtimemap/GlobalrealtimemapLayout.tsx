import React, { useState } from 'react';



const GlobalrealtimemapLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex w-full min-h-screen bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">
            Navigation
          </h2>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          <button className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium bg-blue-600/20 text-blue-400 border border-blue-500/30">
            Global Real-Time Map
          </button>
          <button className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors">
            Hazard Summary
          </button>
          <button className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors">
            Seismic Feed
          </button>
          <button className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors">
            Volcanic Alerts
          </button>
          <button className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors">
            Wildfire Monitor
          </button>
          <button className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors">
            Flood Tracking
          </button>
        </nav>
        <div className="p-4 border-t border-slate-800">
          <p className="text-xs text-slate-600">
            Weather & Planetary Intelligence
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Header Bar */}
        <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
              aria-label="Toggle sidebar"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">
                Global Real-Time Map
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Multi-hazard monitoring — earthquakes, volcanoes, storms, wildfires, and floods
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
          </div>
        </header>

        {/* Page Content Area */}
        <section className="flex-1 p-6">
          <div
            id="globalrealtimemap-content"
            className="w-full min-h-[600px] rounded-xl border border-slate-800 bg-slate-900/50"
          >
            {/* Feature components will be injected here by the build pipeline */}
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-slate-800 px-6 py-3 flex items-center justify-between text-xs text-slate-600">
          <span>Data sources: USGS, NASA FIRMS, NHC, GDACS, Open-Meteo</span>
          <span>Auto-refreshes every 5 minutes</span>
        </footer>
      </main>
    </div>
  );
};
export default GlobalrealtimemapLayout;