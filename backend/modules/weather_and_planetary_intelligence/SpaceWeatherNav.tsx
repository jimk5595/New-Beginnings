import React, { useState } from 'react';



const SpaceWeatherNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('status');

  const sections = [
    { id: 'status', label: 'Current Status', icon: <Activity size={16} />, hint: 'Overall space weather conditions' },
    { id: 'map', label: 'Global Map', icon: <Globe2 size={16} />, hint: 'Auroral oval & geomagnetic field' },
    { id: 'solar', label: 'Solar Activity', icon: <Sun size={16} />, hint: 'Flares, CMEs & radio flux' },
    { id: 'timeline', label: 'Impact Timeline', icon: <Clock size={16} />, hint: 'Next 72 hours forecast' },
    { id: 'grid', label: 'Earth Impact', icon: <Zap size={16} />, hint: 'Power grid vulnerability' },
  ];

  const handleClick = (id: string) => {
    setActiveSection(id);
    const target = document.getElementById(`space-weather-${id}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav className="w-full border-b border-slate-800 bg-slate-950/80 backdrop-blur-sm">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <div className="mr-3 flex items-center gap-2 pr-3 border-r border-slate-800">
          <Satellite size={18} className="text-violet-400" />
          <span className="text-sm font-semibold tracking-wide text-slate-200">Space Weather</span>
        </div>
        {sections.map((section) => {
          const isActive = activeSection === section.id;
          return (
            <button
              key={section.id}
              type="button"
              title={section.hint}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleClick(section.id)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-violet-600/20 text-violet-200 ring-1 ring-violet-500/50'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              {section.icon}
              <span>{section.label}</span>
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-2 text-[11px] text-slate-500">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Live NOAA SWPC feed</span>
        </div>
      </div>
    </nav>
  );
};
export default SpaceWeatherNav;