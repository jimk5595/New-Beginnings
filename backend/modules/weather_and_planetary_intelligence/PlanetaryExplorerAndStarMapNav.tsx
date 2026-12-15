import React, { useState } from 'react';



const PlanetaryExplorerAndStarMapNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('tonight');

  const sections: { id: string; label: string; hint: string }[] = [
    { id: 'tonight', label: 'Tonight Summary', hint: 'Visible planets & sky conditions' },
    { id: 'starmap', label: 'Interactive Star Map', hint: 'NASA SkyView deep-sky imagery' },
    { id: 'planets', label: 'Planet Positions', hint: 'Live RA/Dec ephemeris' },
    { id: 'iss', label: 'ISS Tracker', hint: 'Real-time orbital ground track' },
    { id: 'exoplanets', label: 'Exoplanet Browser', hint: 'NASA Exoplanet Archive' },
  ];

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(`section-${id}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      className="w-full border-b border-slate-800 bg-slate-950/90 backdrop-blur sticky top-0 z-[1200]"
      aria-label="Planetary Explorer sections"
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex items-center gap-2 pr-3 border-r border-slate-800 shrink-0">
          <span className="text-lg leading-none" role="img" aria-label="telescope">🔭</span>
          <div className="hidden sm:block">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-slate-200 uppercase">
              Planetary Explorer
            </p>
            <p className="text-[10px] text-slate-500 tracking-wide">Star Map &amp; Orbital Intelligence</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 overflow-visible">
          {(Array.isArray(sections) ? sections : []).map((s) => {
            const isActive = activeSection === s.id;
            return (
              <button
                key={s.id}
                type="button"
                title={s.hint}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => scrollToSection(s.id)}
                className={
                  'group relative rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150 border ' +
                  (isActive
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200')
                }
              >
                <span className="whitespace-nowrap">{s.label}</span>
                <span
                  className={
                    'absolute left-3 right-3 -bottom-px h-0.5 rounded-full transition-opacity ' +
                    (isActive ? 'bg-indigo-400 opacity-100' : 'bg-transparent opacity-0')
                  }
                />
              </button>
            );
          })}
        </div>

        <div className="ml-auto hidden md:flex items-center gap-2 shrink-0">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[10px] uppercase tracking-widest text-slate-500">Live Ephemeris</span>
        </div>
      </div>

      <div className="px-4 pb-2">
        <p className="text-[10px] text-slate-500">
          {(Array.isArray(sections) ? sections : []).find((s) => s.id === activeSection)?.hint ?? ''}
        </p>
      </div>
    </nav>
  );
};
export default PlanetaryExplorerAndStarMapNav;