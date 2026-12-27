import React, { useState } from 'react';



const HazardcenterNav: React.FC = () => {
  const [activeSection, setActiveSection] = React.useState<string>('threat-map');

  const sections = [
    { id: 'threat-summary', label: 'Active Threat Summary', icon: '📊' },
    { id: 'threat-map', label: 'Threat Map', icon: '🗺️' },
    { id: 'tropical-storms', label: 'Tropical Storms', icon: '🌀' },
    { id: 'wildfires', label: 'Wildfire Report', icon: '🔥' },
    { id: 'floods', label: 'Flood Warnings', icon: '🌊' },
    { id: 'seismic', label: 'Seismic Activity', icon: '🌍' },
    { id: 'volcanic', label: 'Volcanic Alerts', icon: '🌋' },
    { id: 'precursor', label: 'Precursor Monitoring', icon: '🔬' },
    { id: 'risk-narrative', label: 'Regional Risk Narrative', icon: '🤖' }
  ];

  return (
    <nav className="bg-gray-900 border-b border-gray-800 px-6 py-3">
      <div className="flex items-center gap-2 overflow-x-auto">
        {sections?.map((section) => (
          <button
            key={section.id}
            onClick={() => setActiveSection(section.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap ${
              activeSection === section.id
                ? 'bg-blue-600 text-white shadow-lg'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-gray-200'
            }`}
          >
            <span className="text-base">{section.icon}</span>
            <span>{section.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};
export default HazardcenterNav;