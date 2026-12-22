import React, { useEffect, useState } from 'react';
const WeatherPersistentLeftSideba_09:  React.FC = () => {
  const [activePage, setActivePage] = useState<string>('Weather');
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
    const interval = setInterval(fetchHazards, 300000);
    return () => clearInterval(interval);
  }, []);

  const navItems: Array<{ id: string; label: string; icon: React.ReactNode }> = [
    { id: 'Weather', label: 'Weather', icon: <Sun size={20} /> },
    { id: 'GlobalMap', label: 'Global Map', icon: <Globe2 size={20} /> },
    { id: 'Ocean', label: 'Ocean', icon: <Waves size={20} /> },
    { id: 'Seismic', label: 'Seismic', icon: <Activity size={20} /> },
    { id: 'SpaceWeather', label: 'Space Weather', icon: <Radio size={20} /> },
    { id: 'SkyMap', label: 'Sky Map', icon: <Star size={20} /> },
    { id: 'Hazards', label: 'Hazards', icon: <AlertTriangle size={20} /> },
    { id: 'AILab', label: 'AI Lab', icon: <Beaker size={20} /> },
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
        position: 'relative',
        zIndex: 100,
        flexShrink: 0,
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cloud size={22} style={{ color: '#38bdf8' }} />
            <span style={{ color: '#f1f5f9', fontSize: '14px', fontWeight: 700, letterSpacing: '0.5px' }}>
              NEXUS WX
            </span>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: '#94a3b8',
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
          const showBadge = item.id === 'Hazards' && hazardCount > 0;
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: collapsed ? '12px 0' : '12px 16px',
                justifyContent: collapsed ? 'center' : 'flex-start',
                background: isActive ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                border: 'none',
                borderLeft: isActive ? '3px solid #38bdf8' : '3px solid transparent',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                position: 'relative',
              }}
            >
              <span style={{ color: isActive ? '#38bdf8' : '#94a3b8', display: 'flex', alignItems: 'center' }}>
                {item.icon}
              </span>
              {!collapsed && (
                <span
                  style={{
                    color: isActive ? '#f1f5f9' : '#94a3b8',
                    fontSize: '13px',
                    fontWeight: isActive ? 600 : 400,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.label}
                </span>
              )}
              {showBadge && (
                <span
                  style={{
                    position: collapsed ? 'top' : 'absolute',
                    top: collapsed ? '6px' : '8px',
                    right: collapsed ? '50%' : '12px',
                    transform: collapsed ? 'translateX(16px)' : 'none',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '10px',
                    fontWeight: 700,
                    borderRadius: '10px',
                    padding: '1px 6px',
                    minWidth: '18px',
                    textAlign: 'center',
                    lineHeight: '16px',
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
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-start',
          gap: '8px',
        }}
      >
        <Settings2 size={16} style={{ color: '#64748b' }} />
        {!collapsed && (
          <span style={{ color: '#64748b', fontSize: '11px' }}>v2.4.1 — Live</span>
        )}
      </div>
    </nav>
  );
};
export default WeatherPersistentLeftSideba_09;