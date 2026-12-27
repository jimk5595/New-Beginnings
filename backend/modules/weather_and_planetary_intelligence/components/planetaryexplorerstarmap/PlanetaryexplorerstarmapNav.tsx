import React, { useState } from 'react';



const PlanetaryexplorerstarmapNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>("Tonight Summary");

  const sections = [
    { id: "Tonight Summary", label: "Tonight Summary", icon: "🌙" },
    { id: "Interactive Star Map", label: "Star Map", icon: "✨" },
    { id: "Planet Positions", label: "Planets", icon: "🪐" },
    { id: "ISS Tracker", label: "ISS Tracker", icon: "🛰️" },
    { id: "Exoplanet Browser", label: "Exoplanets", icon: "🔭" },
    { id: "AI Insights", label: "AI Insights", icon: "🤖" }
  ];

  return (
    <nav className="w-full bg-slate-900 border-b border-slate-700 px-6 py-3">
      <div className="flex items-center gap-2 overflow-x-auto">
        {sections?.map((section) => (
          <button
            key={section.id}
            onClick={() => setActiveSection(section.id)}
            className={`px-4 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap ${
              activeSection === section.id
                ? "bg-blue-600 text-white shadow-lg"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            <span className="mr-2">{section.icon}</span>
            {section.label}
          </button>
        ))}
      </div>
    </nav>
  );
};
export default PlanetaryexplorerstarmapNav;