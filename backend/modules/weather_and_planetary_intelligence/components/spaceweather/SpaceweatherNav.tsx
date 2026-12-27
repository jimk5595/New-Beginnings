import React, { useState } from 'react';



const SpaceweatherNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>("status");

  const sections = [
    { id: "status", label: "Current Status", icon: "🛰️" },
    { id: "map", label: "Space Weather Map", icon: "🌍" },
    { id: "solar", label: "Solar Activity", icon: "☀️" },
    { id: "timeline", label: "Impact Timeline", icon: "⏱️" },
    { id: "impact", label: "Earth Impact", icon: "⚡" },
    { id: "ai-analysis", label: "AI Analysis", icon: "🤖" }
  ];

  return (
    <nav className="flex items-center gap-2 p-4 bg-slate-900 border-b border-slate-700">
      {sections?.map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`px-4 py-2 rounded-lg font-medium transition-all ${
            activeSection === section.id
              ? "bg-blue-600 text-white shadow-lg"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
        >
          <span className="mr-2">{section.icon}</span>
          {section.label}
        </button>
      ))}
    </nav>
  );
};
export default SpaceweatherNav;