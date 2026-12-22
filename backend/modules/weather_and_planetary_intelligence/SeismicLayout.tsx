import React, { useState } from 'react';
const SeismicLayout: React.FC = () => {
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
          <h2 className="text-lg font-semibold text-slate-200">Seismic Controls</h2>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Earthquake Feed
          </button>
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Volcanic Activity
          </button>
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Precursor Analysis
          </button>
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Risk Narrative
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Header */}
        <header className="sticky top-0 z-10 bg-slate-900/80 backdrop-blur-sm border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              ☰
            </button>
            <h1 className="text-xl font-bold tracking-tight">
              Seismic &amp; Volcanic Intelligence
            </h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Live Monitoring
          </div>
        </header>

        {/* Feature Slots */}
        <section className="flex-1 p-6 space-y-6">
          <div id="seismic-map-container" className="w-full" />
          <div id="seismic-stats-panel" className="w-full" />
          <div id="seismic-feed-list" className="w-full" />
          <div id="volcanic-alerts-panel" className="w-full" />
          <div id="precursor-analysis-panel" className="w-full" />
        </section>
      </main>
    </div>
  );
};
export default SeismicLayout;