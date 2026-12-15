import React, { useState } from 'react';



const OceanicIntelligenceNav: React.FC = () => {
  const [activeSection, setActiveSection] = React.useState<string>('dashboard');

  const sections: { id: string; label: string; short: string; hint: string }[] = [
    { id: 'dashboard', label: 'Ocean Conditions Dashboard', short: 'Conditions', hint: 'SST · Waves · Swell · Currents' },
    { id: 'map', label: 'Ocean Map', short: 'Live Map', hint: 'SST overlay & current vectors' },
    { id: 'forecast', label: 'Extended Ocean Forecast', short: '7-Day Marine', hint: 'Wave height · Wind · Visibility' },
    { id: 'climate', label: 'Climate Signals', short: 'ENSO Signals', hint: 'El Niño / La Niña state' },
  ];

  const handleSelect = (id: string) => {
    setActiveSection(id);
    if (typeof window !== 'undefined') {
      const target = document.getElementById(`ocean-section-${id}`);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      window.dispatchEvent(new CustomEvent('oceanic:navigate', { detail: { section: id } }));
    }
  };

  const activeMeta = sections.find((s) => s.id === activeSection) ?? sections[0];

  return (
    <nav
      aria-label="Oceanic Intelligence sections"
      className="w-full border-b border-slate-800 bg-slate-950/80 backdrop-blur-sm"
      style={{ width: '100%' }}
    >
      <div className="flex w-full flex-wrap items-center gap-2 px-4 py-3">
        <div className="mr-2 flex items-center gap-2">
          <span
            className="inline-block rounded-full"
            style={{ width: 8, height: 8, backgroundColor: '#22d3ee', boxShadow: '0 0 8px #22d3ee' }}
          />
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
            Oceanic Intelligence
          </span>
        </div>

        <div className="flex flex-1 flex-wrap items-center gap-2" role="tablist">
          {(Array.isArray(sections) ? sections : []).map((section) => {
            const isActive = section.id === activeSection;
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`ocean-section-${section.id}`}
                title={section.hint}
                onClick={() => handleSelect(section.id)}
                className={[
                  'rounded-lg border px-3 py-2 text-xs font-medium transition-colors duration-150 outline-none',
                  'focus-visible:ring-2 focus-visible:ring-cyan-400/60',
                  isActive
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500 hover:text-slate-200',
                ].join(' ')}
              >
                <span className="hidden sm:inline">{section.label}</span>
                <span className="sm:hidden">{section.short}</span>
              </button>
            );
          })}
        </div>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          <span className="text-[10px] uppercase tracking-widest text-slate-500">Viewing</span>
          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300">
            {activeMeta.short}
          </span>
        </div>
      </div>

      <div className="px-4 pb-2 text-[11px] text-slate-500">{activeMeta.hint}</div>
    </nav>
  );
};
export default OceanicIntelligenceNav;