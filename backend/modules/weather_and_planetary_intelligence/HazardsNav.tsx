import React, { useState } from 'react';
const HazardsNav: React.FC = () => {
  const [activeSection, setActiveSection] = React.useState<string>('global-threat-map');

  const sections = [
    { id: 'global-threat-map', label: 'Global Threat Map', icon: '🌍' },
    { id: 'earthquakes', label: 'Earthquakes', icon: '🌊' },
    { id: 'volcanoes', label: 'Volcanoes', icon: '🌋' },
    { id: 'tropical-storms', label: 'Tropical Storms', icon: '🌀' },
    { id: 'wildfires', label: 'Wildfires', icon: '🔥' },
    { id: 'floods', label: 'Floods', icon: '💧' },
    { id: 'severe-weather', label: 'Severe Weather', icon: '⛈️' },
    { id: 'climate-anomalies', label: 'Climate Anomalies', icon: '📊' },
    { id: 'risk-assessment', label: 'Risk Assessment', icon: '⚠️' },
    { id: 'emergency-alerts', label: 'Emergency Alerts', icon: '🚨' }
  ];

  return (
    <nav className="bg-gray-900 border-b border-gray-800 px-6 py-4">
      <div className="flex items-center space-x-2 overflow-x-auto">
        {sections.map((section) => (
          <button
            key={section.id}
            onClick={() => setActiveSection(section.id)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg whitespace-nowrap transition-colors ${
              activeSection === section.id
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white'
            }`}
          >
            <span className="text-lg">{section.icon}</span>
            <span className="font-medium text-sm">{section.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};
export default HazardsNav;