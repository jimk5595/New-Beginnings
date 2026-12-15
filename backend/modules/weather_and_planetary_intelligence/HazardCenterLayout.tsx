import React, { useState } from 'react';



const HazardCenterLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeSection, setActiveSection] = useState<string>('overview');

  const sections: { id: string; label: string }[] = [
    { id: 'overview', label: 'Global Threat Map' },
    { id: 'seismic', label: 'Seismic Events' },
    { id: 'storms', label: 'Tropical Systems' },
    { id: 'wildfire', label: 'Wildfire Report' },
    { id: 'flood', label: 'Flood Warnings' },
    { id: 'volcanic', label: 'Volcanic Alerts' },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-16'
        } shrink-0 border-r border-slate-800 bg-slate-900/70 transition-all duration-300 flex flex-col`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800">
          {sidebarOpen && (
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              Hazard Layers
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
          {sections.map((section) => {
            const isActive = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveSection(section.id)}
                title={section.label}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                  isActive
                    ? 'bg-orange-500/15 text-orange-300 border border-orange-500/30'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <CircleDot size={16} className={isActive ? 'text-orange-400' : 'text-slate-500'} />
                {sidebarOpen && <span className="truncate">{section.label}</span>}
              </button>
            );
          })}
        </nav>

        {sidebarOpen && (
          <div className="border-t border-slate-800 px-4 py-3">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Live multi-source hazard aggregation. Counts reflect the past 7 days unless labeled otherwise.
            </p>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-slate-800 bg-slate-900/50 px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 border border-orange-500/30">
                <AlertTriangle size={22} className="text-orange-400" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-50">
                  Hazard Center
                </h1>
                <p className="text-xs text-slate-400">
                  Global threat monitoring &middot; seismic, tropical, wildfire, flood, volcanic
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
                <Activity size={14} />
                Monitoring Active
              </span>
              <button
                type="button"
                onClick={() => setActiveSection('overview')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <Globe2 size={14} />
                Global View
              </button>
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
          <div className="w-full space-y-6">
            <section
              id="hazard-center-content"
              data-active-section={activeSection}
              className="w-full rounded-2xl border border-slate-800 bg-slate-900/40 p-4"
              style={{ minHeight: '520px' }}
            />
          </div>
        </main>
      </div>
    </div>
  );
};
export default HazardCenterLayout;