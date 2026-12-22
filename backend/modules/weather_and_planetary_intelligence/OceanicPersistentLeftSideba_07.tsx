import React, { useEffect, useState } from 'react';
const OceanicPersistentLeftSideba_07:  React.FC = () => {
  const [activePage, setActivePage] = useState('ocean');
  const [hazardCount, setHazardCount] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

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

  const navItems = [
    { id: 'weather', label: 'Weather', icon: <Sun size={20} /> },
    { id: 'globalmap', label: 'Global Map', icon: <Globe2 size={20} /> },
    { id: 'ocean', label: 'Ocean', icon: <Waves size={20} /> },
    { id: 'seismic', label: 'Seismic', icon: <Activity size={20} /> },
    { id: 'space', label: 'Space Weather', icon: <Orbit size={20} /> },
    { id: 'skymap', label: 'Sky Map', icon: <Star size={20} /> },
    { id: 'hazards', label: 'Hazards', icon: <AlertTriangle size={20} />, badge: hazardCount },
    { id: 'ailab', label: 'AI Lab', icon: <Beaker size={20} /> },
  ];

  return (
    <nav
      style={{
        width: sidebarCollapsed ? '64px' : '220px',
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
        borderRight: '1px solid #334155',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease',
        flexShrink: 0,
        zIndex: 100,
      }}
    >
      <div
        style={{
          padding: sidebarCollapsed ? '16px 8px' : '16px 16px',
          borderBottom: '1px solid #334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarCollapsed ? 'center' : 'space-between',
        }}
      >
        {!sidebarCollapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Anchor size={22} style={{ color: '#38bdf8' }} />
            <span style={{ color: '#f1f5f9', fontSize: '14px', fontWeight: 700, letterSpacing: '0.5px' }}>
              OCEANIC
            </span>
          </div>
        )}
        <button
          onClick={() => setSidebarCollapsed(prev => !prev)}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: '4px',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <div style={{ flex: 1, padding: '8px 4px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {(Array.isArray(navItems) ? navItems : []).map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: sidebarCollapsed ? '10px 8px' : '10px 14px',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                background: isActive ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                color: isActive ? '#38bdf8' : '#94a3b8',
                transition: 'all 0.15s ease',
                position: 'relative',
                width: '100%',
                textAlign: 'left',
                fontSize: '13px',
                fontWeight: isActive ? 600 : 400,
              }}
            >
              <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '20px', height: '20px' }}>
                {item.icon}
              </span>
              {!sidebarCollapsed && (
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.label}
                </span>
              )}
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  style={{
                    position: sidebarCollapsed ? 'absolute' : 'relative',
                    top: sidebarCollapsed ? '4px' : 'auto',
                    right: sidebarCollapsed ? '4px' : 'auto',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '10px',
                    fontWeight: 700,
                    borderRadius: '10px',
                    padding: '1px 6px',
                    minWidth: '18px',
                    textAlign: 'center',
                    marginLeft: sidebarCollapsed ? 0 : 'auto',
                    lineHeight: '16px',
                  }}
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
              {isActive && !sidebarCollapsed && (
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: '3px',
                    height: '60%',
                    background: '#38bdf8',
                    borderRadius: '0 3px 3px 0',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        style={{
          padding: sidebarCollapsed ? '12px 8px' : '12px 16px',
          borderTop: '1px solid #334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
          gap: '8px',
        }}
      >
        <div
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: '#22c55e',
            flexShrink: 0,
          }}
        />
        {!sidebarCollapsed && (
          <span style={{ color: '#64748b', fontSize: '11px', whiteSpace: 'nowrap' }}>
            Live Telemetry
          </span>
        )}
      </div>
    </nav>
  );
};
export default OceanicPersistentLeftSideba_07;