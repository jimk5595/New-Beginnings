import React, { useState } from 'react';



const WeatherNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('current');

  const sections = [
    { id: 'current', label: 'Current Conditions', icon: '🌡️' },
    { id: 'today-details', label: 'Today Details', icon: '📊' },
    { id: 'radar', label: 'Radar Map', icon: '🗺️' },
    { id: 'hourly', label: 'Hourly Forecast', icon: '⏰' },
    { id: '14-day', label: '14 Day Forecast', icon: '📅' },
    { id: 'alerts', label: 'Severe Alerts', icon: '⚠️' }
  ];

  const handleClick = (sectionId: string) => {
    setActiveSection(sectionId);
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav className="w-full bg-slate-900 border-b border-slate-700 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center space-x-1 overflow-x-auto py-2 scrollbar-hide">
          {sections?.map((section) => (
            <button
              key={section.id}
              onClick={() => handleClick(section.id)}
              className={`
                flex items-center space-x-2 px-4 py-2 rounded-lg font-medium text-sm 
                whitespace-nowrap transition-all duration-200 ease-in-out
                ${activeSection === section.id
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }
              `}
            >
              <span className="text-base">{section.icon}</span>
              <span>{section.label}</span>
            </button>
          ))}
        </div>
      </div>
      
      <style jsx>{`
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
      `}</style>
    </nav>
  );
};
export default WeatherNav;