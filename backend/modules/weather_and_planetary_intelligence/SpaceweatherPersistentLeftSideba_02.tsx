import React, { useEffect, useState } from 'react';
const SpaceweatherPersistentLeftSideba_02:  React.FC = () => {
  const [activePage, setActivePage] = useState<string>('space-weather');
  const [hazardCount, setHazardCount] = useState<number>(0);
  const [collapsed, setCollapsed] = useState<boolean>(false);

  useEffect(() => {
    const fetchHazards = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
        if (res.ok) {
          const data = await res.json();
          const total = (data.earthquake_count || 0) + (data.storm_count || 0) + (data.wildfire_count || 0) + (data.flood_count || 0) + (data.volcano_count || 0);
          setHazardCount(total);
        }
      } catch {
        setHazardCount(0);
      }
    };
    fetchHazards();
    const interval = setInterval(fetchHazards, 120000);
    return () => clearInterval(interval);
  }, []);

  const navItems: Array<{ id: string; label: string; icon: React.ReactNode }> = [
    { id: 'weather', label: 'Weather', icon: <Sun size={20} /> },
    { id: 'global-map', label: 'Global Map', icon: <Globe2 size={20} /> },
    { id: 'ocean', label: 'Ocean', icon: <Waves size={20} /> },
    { id: 'seismic', label: 'Seismic', icon: <Activity size={20} /> },
    { id: 'space-weather', label: 'Space Weather', icon: <Radio size={20} /> },
    { id: 'sky-map', label: 'Sky Map', icon: <Star size={20} /> },
    { id: 'hazards', label: 'Hazards', icon: <AlertTriangle size={20} /> },
    { id: 'ai-lab', label: 'AI Lab', icon: <Beaker size={20} /> },
  ];

  return (
    <nav
      style={{
        width: collapsed ? '64px' : '220px',
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
        borderRight: '1px solid #334155',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease',
        flexShrink: 0,
        zIndex: 1000,
        position: 'relative',
      }}
    >
      <div
        style={{
          padding: collapsed ? '16px 8px' : '16px 16px',
          borderBottom: '1px solid #334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
        }}
      >
        {!collapsed && (
          <span style={{ color: '#e2e8f0', fontSize: '14px', fontWeight: 700, letterSpacing: '0.5px' }}>
            🌍 NEXUS
          </span>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: '4px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      <div style={{ flex: 1, padding: '8px 0', overflowY: 'auto' }}>
        {(Array.isArray(navItems) ? navItems : []).map((item) => {
          const isActive = activePage === item.id;
          const isHazards = item.id === 'hazards';
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: collapsed ? '0px' : '12px',
                justifyContent: collapsed ? 'center' : 'flex-start',
                padding: collapsed ? '12px 0' : '12px 16px',
                border: 'none',
                borderLeft: isActive ? '3px solid #3b82f6' : '3px solid transparent',
                background: isActive ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                color: isActive ? '#60a5fa' : '#94a3b8',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                position: 'relative',
                fontSize: '13px',
                fontWeight: isActive ? 600 : 400,
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                {item.icon}
              </span>
              {!collapsed && <span>{item.label}</span>}
              {isHazards && hazardCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: collapsed ? '8px' : '16px',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '10px',
                    fontWeight: 700,
                    borderRadius: '10px',
                    minWidth: '18px',
                    height: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 4px',
                  }}
                >
                  {hazardCount > 99 ? '99+' : hazardCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        style={{
          padding: collapsed ? '12px 4px' : '12px 16px',
          borderTop: '1px solid #334155',
          textAlign: 'center',
        }}
      >
        {!collapsed && (
          <span style={{ color: '#475569', fontSize: '10px' }}>v2.1 • Live</span>
        )}
        <div
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: '#22c55e',
            margin: collapsed ? '0 auto' : '4px auto 0',
            boxShadow: '0 0 6px #22c55e',
          }}
        />
      </div>
    </nav>
  );
};
export default SpaceweatherPersistentLeftSideba_02;