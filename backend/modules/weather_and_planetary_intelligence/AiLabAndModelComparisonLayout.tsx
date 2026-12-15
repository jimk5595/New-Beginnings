import React, { useState } from 'react';



const AiLabAndModelComparisonLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeSection, setActiveSection] = useState<string>('overview');

  const sections: { id: string; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'models', label: 'Model Comparison' },
    { id: 'debate', label: 'Persona Debate' },
    { id: 'patterns', label: 'Pattern Studio' },
    { id: 'scenarios', label: 'Scenario Builder' },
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
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/20 ring-1 ring-blue-500/40">
              <Beaker size={18} className="text-blue-400" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-wide text-slate-100">AI Lab</p>
              <p className="text-[11px] uppercase tracking-widest text-slate-500">Ensemble Suite</p>
            </div>
          </div>

          <nav className="flex flex-col gap-1">
            {(Array.isArray(sections) ? sections : []).map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveSection(section.id)}
                className={`flex items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  activeSection === section.id
                    ? 'bg-blue-600/20 text-blue-300 ring-1 ring-blue-500/40'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <span>{section.label}</span>
                {activeSection === section.id && <CircleDot size={12} className="text-blue-400" />}
              </button>
            ))}
          </nav>

          <div className="mt-auto rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <p className="text-[11px] uppercase tracking-widest text-slate-500">Pipeline Status</p>
            <p className="mt-1 flex items-center gap-2 text-xs text-emerald-400">
              <Activity size={13} />
              Monitoring active
            </p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-800 bg-slate-900/40 px-5 py-4 backdrop-blur">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-700 bg-slate-800/70 text-slate-300 transition-colors hover:border-blue-500/50 hover:text-blue-300"
          >
            <SlidersHorizontal size={16} />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-50">
              AI Lab &amp; Model Comparison
            </h1>
            <p className="truncate text-xs text-slate-500">
              Multi-model ensemble divergence, cross-domain precursor synthesis, and scenario modeling
            </p>
          </div>

          <div className="ml-auto hidden items-center gap-2 sm:flex">
            <span className="rounded-full border border-slate-700 bg-slate-800/60 px-3 py-1 text-[11px] uppercase tracking-widest text-slate-400">
              {sections.find((s) => s.id === activeSection)?.label ?? 'Overview'}
            </span>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1600px] p-5">
            <section
              id="ai-lab-content"
              data-active-section={activeSection}
              className="min-h-[500px] w-full rounded-xl border border-slate-800 bg-slate-900/30 p-4"
            />
          </div>
        </main>
      </div>
    </div>
  );
};
export default AiLabAndModelComparisonLayout;