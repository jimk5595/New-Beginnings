import React, { useState } from 'react';
const OceanicLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-screen w-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-0'
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-lg font-semibold text-cyan-400">Ocean Controls</h2>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-sm text-slate-300">
            Current Conditions
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-sm text-slate-300">
            Wave & Swell
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-sm text-slate-300">
            SST Overlay
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-sm text-slate-300">
            Marine Forecast
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header Bar */}
        <header className="flex items-center justify-between px-6 py-3 bg-slate-900 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-md hover:bg-slate-800 text-slate-400"
            >
              ☰
            </button>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Oceanic Intelligence
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-500">Real-Time Marine Data</span>
          </div>
        </header>

        {/* Page Content Area */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Hero / Region Selector */}
          <section className="bg-slate-900 rounded-xl border border-slate-800 p-5">
            <h2 className="text-base font-semibold text-cyan-300 mb-2">
              Region Overview
            </h2>
            <p className="text-sm text-slate-400">
              Select an ocean basin to view live conditions.
            </p>
          </section>

          {/* Feature Mount Points */}
          <section id="ocean-map-container" className="min-h-[480px] bg-slate-900 rounded-xl border border-slate-800 p-4">
            {/* Map feature will be inserted here */}
          </section>

          <section id="ocean-stats-panel" className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Stat cards will be inserted here */}
          </section>

          <section id="marine-forecast-strip" className="bg-slate-900 rounded-xl border border-slate-800 p-4">
            {/* 7-day forecast tiles will be inserted here */}
          </section>
        </main>
      </div>
    </div>
  );
};
export default OceanicLayout;