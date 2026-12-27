import React, { useState } from 'react';



const HazardcenterLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = React.useState(true);

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-950/95 backdrop-blur-sm px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen(p => !p)}
            className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <h1 className="text-xl font-bold tracking-tight text-white">Hazard Center</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Live Monitoring</span>
        </div>
      </header>

      {/* Body */}
      <div className="flex w-full">
        {/* Sidebar */}
        {sidebarOpen && (
          <aside className="w-64 shrink-0 border-r border-slate-800 bg-slate-900/50 p-4 space-y-2 min-h-[calc(100vh-73px)]">
            <nav className="space-y-1">
              {[
                { label: 'Global Threat Map', icon: '🌍' },
                { label: 'Earthquakes', icon: '🟠' },
                { label: 'Volcanoes', icon: '🌋' },
                { label: 'Tropical Storms', icon: '🌀' },
                { label: 'Wildfires', icon: '🔥' },
                { label: 'Floods', icon: '💧' },
                { label: 'Precursor Analysis', icon: '📡' },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center gap-2"
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </aside>
        )}

        {/* Main Content Area */}
        <main className="flex-1 p-6 space-y-6">
          {/* Page Title Section */}
          <section>
            <h2 className="text-2xl font-semibold text-white mb-1">Global Hazard Intelligence</h2>
            <p className="text-sm text-slate-400">
              Real-time multi-source hazard monitoring — earthquakes, volcanic activity, tropical storms, wildfires, and flood events aggregated from USGS, NHC, GDACS, and NASA FIRMS.
            </p>
          </section>

          {/* Feature Insertion Point */}
          <section id="hazard-content-root" className="w-full">
            {/* Child components will be injected here by the assembly pipeline */}
          </section>
        </main>
      </div>
    </div>
  );
};
export default HazardcenterLayout;