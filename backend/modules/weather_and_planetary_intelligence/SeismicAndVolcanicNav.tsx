import React, { useState } from 'react';



const SeismicAndVolcanicNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('summary');

  const sections = [
    { id: 'summary', label: 'Activity Summary', icon: <Activity size={16} />, hint: 'Earthquakes in last 7 days' },
    { id: 'map', label: 'Seismic Map', icon: <Globe2 size={16} />, hint: 'Global event distribution' },
    { id: 'feed', label: 'Live Feed', icon: <Radio size={16} />, hint: 'Real-time earthquake stream' },
    { id: 'volcanic', label: 'Volcanic Status', icon: <Flame size={16} />, hint: 'Active volcano alert levels' },
  ];

  const handleSelect = (id: string) => {
    setActiveSection(id);
    const target = document.getElementById(`seismic-section-${id}`);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      className="w-full border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm"
      aria-label="Seismic and Volcanic sections"
    >
      <div className="flex w-full flex-wrap items-stretch gap-1 px-3 py-2">
        {sections.map((section) => {
          const isActive = activeSection === section.id;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => handleSelect(section.id)}
              aria-current={isActive ? 'page' : undefined}
              title={section.hint}
              className={[
                'group flex min-w-[150px] flex-1 items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors duration-150',
                isActive
                  ? 'bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/40'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200',
              ].join(' ')}
            >
              <span
                className={[
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                  isActive ? 'bg-orange-500/20 text-orange-300' : 'bg-slate-800 text-slate-400 group-hover:text-slate-200',
                ].join(' ')}
              >
                {section.icon}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold tracking-tight">{section.label}</span>
                <span className="truncate text-[11px] font-normal text-slate-500">{section.hint}</span>
              </span>
              {isActive && (
                <span className="ml-auto h-2 w-2 shrink-0 animate-pulse rounded-full bg-orange-400" />
              )}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 px-4 pb-2 text-[11px] text-slate-500">
        <CircleDot size={12} className="text-emerald-400" />
        <span>
          Viewing: <span className="font-medium text-slate-300">{(sections.find((s) => s.id === activeSection) || sections[0]).label}</span>
        </span>
        <span className="text-slate-700">|</span>
        <span>Source: USGS M2.5+ 7-day feed &amp; USGS Volcano Hazards Program</span>
      </div>
    </nav>
  );
};
export default SeismicAndVolcanicNav;