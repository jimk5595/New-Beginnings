import React, { useState } from 'react';
const HazardsLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-full w-full bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Hazard Categories
          </h2>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {[
            { label: "Global Threat Map", icon: "🌍" },
            { label: "Seismic Activity", icon: "🌊" },
            { label: "Volcanic Alerts", icon: "🌋" },
            { label: "Tropical Storms", icon: "🌀" },
            { label: "Wildfire Monitor", icon: "🔥" },
            { label: "Flood Warnings", icon: "💧" },
          ].map((item) => (
            <button
              key={item.label}
              onClick={() => {}}
              className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center gap-2"
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Header Bar */}
        <header className="sticky top-0 z-10 bg-slate-900/80 backdrop-blur-sm border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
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
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div>
              <h1 className="text-xl font-bold text-white">
                Hazard Center
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time global hazard monitoring &amp; threat assessment
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
          </div>
        </header>

        {/* Page Content Area */}
        <main className="flex-1 p-6">
          <section id="hazard-summary-cards" className="mb-6">
            {/* Summary stat cards will be inserted here */}
          </section>

          <section id="hazard-map-container" className="mb-6">
            {/* Global threat map will be inserted here */}
          </section>

          <section id="hazard-detail-panels" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Detail panels for storms, wildfires, floods will be inserted here */}
          </section>
        </main>
      </div>
    </div>
  );
};
export default HazardsLayout;