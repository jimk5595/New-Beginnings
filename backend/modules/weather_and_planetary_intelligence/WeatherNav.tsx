import React, { useState } from 'react';
const WeatherNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('current');

  const sections = [
    { id: 'current', label: 'Current Conditions', icon: '🌡️' },
    { id: 'details', label: 'Today Details', icon: '📊' },
    { id: 'radar', label: 'Radar Map', icon: '🗺️' },
    { id: 'hourly', label: 'Hourly Forecast', icon: '⏰' },
    { id: 'daily', label: '14-Day Forecast', icon: '📅' },
    { id: 'alerts', label: 'Severe Alerts', icon: '⚠️' },
  ];

  return (
    <nav className="w-full bg-slate-900 border-b border-slate-700 sticky top-0 z-50">
      <div className="max-w-full mx-auto px-4">
        <div className="flex items-center gap-1 overflow-x-auto py-2 scrollbar-hide">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={`
                flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium 
                whitespace-nowrap transition-all duration-200 ease-in-out
                ${activeSection === section.id
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                }
              `}
            >
              <span className="text-base">{section.icon}</span>
              <span>{section.label}</span>
              {activeSection === section.id && (
                <span className="ml-1 w-2 h-2 bg-blue-300 rounded-full animate-pulse" />
              )}
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
};
export default WeatherNav;