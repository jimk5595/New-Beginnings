import React, { useState } from 'react';



const OceanicintelligenceLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex">
      {/* Sidebar */}
      {sidebarOpen && (
        <aside className="w-64 bg-slate-900 border-r border-slate-800 p-4 flex-shrink-0">
          <h2 className="text-lg font-semibold text-cyan-400 mb-6">Oceanic Intelligence</h2>
          <nav className="space-y-2">
            <button className="w-full text-left px-3 py-2 rounded-md bg-cyan-900/30 text-cyan-300 text-sm font-medium">
              Marine Dashboard
            </button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400 text-sm">
              Current Vectors
            </button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400 text-sm">
              SST Analysis
            </button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400 text-sm">
              Wave Forecast
            </button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400 text-sm">
              Region Selector
            </button>
          </nav>
        </aside>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((p) => !p)}
              className="p-2 rounded-md hover:bg-slate-800 text-slate-400"
              aria-label="Toggle sidebar"
            >
              ☰
            </button>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">
                Oceanic Intelligence
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time marine telemetry · SST · Currents · Wave & Swell Analysis
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-900/40 text-emerald-400 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Telemetry
            </span>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Feature insertion point — children / views render here */}
          <section id="oceanic-content-root" className="w-full">
            {/* Views are injected into this container by the parent module */}
          </section>
        </main>

        {/* Footer */}
        <footer className="bg-slate-900 border-t border-slate-800 px-6 py-3 text-xs text-slate-600 flex items-center justify-between">
          <span>Data sources: Open-Meteo Marine · OWM · NOAA SWPC</span>
          <span>Persona Synthesis: Marin Kai</span>
        </footer>
      </div>
    </div>
  );
};
export default OceanicintelligenceLayout;