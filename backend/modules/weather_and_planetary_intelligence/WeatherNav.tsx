import React, { useState } from 'react';



const WeatherNav: React.FC = () => {
  const sections = [
    { id: 'current', label: 'Current Conditions', icon: <Sun size={16} />, hint: 'Live hero' },
    { id: 'details', label: "Today's Details", icon: <Gauge size={16} />, hint: '8 metrics' },
    { id: 'radar', label: 'Radar Map', icon: <Radio size={16} />, hint: 'Past + forecast' },
    { id: 'hourly', label: 'Hourly Forecast', icon: <Clock size={16} />, hint: '48 hours' },
    { id: 'daily', label: '14-Day Forecast', icon: <CalendarDays size={16} />, hint: 'Day / night' },
    { id: 'alerts', label: 'Severe Alerts', icon: <AlertTriangle size={16} />, hint: 'Active warnings' },
  ];

  const [activeSection, setActiveSection] = useState<string>('current');
  const [collapsed, setCollapsed] = useState<boolean>(false);

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const target = document.getElementById(`weather-section-${id}`);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      aria-label="Weather sections"
      className="w-full sticky top-0 z-[900] bg-slate-950/95 backdrop-blur border-b border-slate-800"
    >
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="flex items-center gap-2 pr-3 mr-1 border-r border-slate-800 shrink-0">
          <CloudSun size={18} className="text-sky-400" />
          {!collapsed && (
            <span className="text-sm font-semibold text-slate-100 tracking-tight whitespace-nowrap">
              Weather &amp; Atmosphere
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0 overflow-x-auto">
          <div className="flex items-center gap-1.5" style={{ minWidth: 'min-content' }}>
            {(Array.isArray(sections) ? sections : []).map((section) => {
              const isActive = activeSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => scrollToSection(section.id)}
                  aria-current={isActive ? 'true' : undefined}
                  title={section.hint}
                  className={
                    'group flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap border transition-colors ' +
                    (isActive
                      ? 'bg-sky-500/15 border-sky-500/60 text-sky-300'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-600')
                  }
                >
                  <span className={isActive ? 'text-sky-300' : 'text-slate-500 group-hover:text-slate-300'}>
                    {section.icon}
                  </span>
                  {!collapsed && <span>{section.label}</span>}
                  {section.id === 'alerts' && (
                    <span className="ml-0.5 inline-flex h-1.5 w-1.5 rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          title={collapsed ? 'Expand labels' : 'Collapse labels'}
          className="shrink-0 rounded-lg border border-slate-800 bg-slate-900/60 p-2 text-slate-400 hover:text-slate-100 hover:border-slate-600 transition-colors"
        >
          {collapsed ? <ChevronRight size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      <div className="h-px w-full bg-gradient-to-r from-transparent via-sky-500/40 to-transparent" />
    </nav>
  );
};
export default WeatherNav;