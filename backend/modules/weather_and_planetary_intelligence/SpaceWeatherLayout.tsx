import React, { useState } from 'react';
const SpaceweatherLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = React.useState<boolean>(true);

  return (
    <div className="flex w-full min-h-screen bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-0'
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 overflow-hidden flex-shrink-0`}
      >
        <div className="p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">
            Navigation
          </h2>
          <nav className="space-y-2">
            <button
              onClick={() => {}}
              className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              Solar Activity
            </button>
            <button
              onClick={() => {}}
              className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              Geomagnetic Field
            </button>
            <button
              onClick={() => {}}
              className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              Aurora Forecast
            </button>
            <button
              onClick={() => {}}
              className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              Radiation Belts
            </button>
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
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
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div>
              <h1 className="text-xl font-bold text-white">
                Space Weather Intelligence
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time solar and geomagnetic monitoring
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
            <span className="text-xs text-slate-500">
              NOAA SWPC &bull; Updated periodically
            </span>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-6 overflow-y-auto">
          <section
            id="spaceweather-feature-container"
            className="w-full max-w-7xl mx-auto space-y-6"
          >
            {/* Feature components will be inserted here by the assembly pipeline */}
          </section>
        </main>

        {/* Footer */}
        <footer className="bg-slate-900 border-t border-slate-800 px-6 py-3 flex items-center justify-between text-xs text-slate-600">
          <span>Data sources: NOAA SWPC, NASA DONKI, GFZ Potsdam</span>
          <span>Space Weather Module v1.0</span>
        </footer>
      </div>
    </div>
  );
};
export default SpaceweatherLayout;