import React, { useCallback, useEffect, useState } from 'react';
const WeatherPremiumDarkThemeDefa_10:  React.FC = () => {
  const [currentData, setCurrentData] = useState<any>(null);
  const [hourlyData, setHourlyData] = useState<any[]>([]);
  const [dailyData, setDailyData] = useState<any[]>([]);
  const [airQuality, setAirQuality] = useState<any>(null);
  const [pollen, setPollen] = useState<any>(null);
  const [radarFrames, setRadarFrames] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);
  const [cityName, setCityName] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'hourly' | 'daily'>('hourly');

  const fetchWeatherData = React.useCallback(async (targetLat: number, targetLon: number) => {
    try {
      const currentRes = await fetch(`/api/weather_and_planetary_intelligence/weather/current?lat=${targetLat}&lon=${targetLon}`);
      if (currentRes.ok) {
        const data = await currentRes.json();
        setCurrentData(data);
        setCityName(data.city ? `${data.city}, ${data.state || data.country}` : '');
      }
      const hourlyRes = await fetch(`/api/weather_and_planetary_intelligence/weather/hourly?lat=${targetLat}&lon=${targetLon}`);
      if (hourlyRes.ok) {
        const data = await hourlyRes.json();
        setHourlyData(Array.isArray(data.items) ? data.items.slice(0, 24) : []);
      }
      const dailyRes = await fetch(`/api/weather_and_planetary_intelligence/weather/daily?lat=${targetLat}&lon=${targetLon}`);
      if (dailyRes.ok) {
        const data = await dailyRes.json();
        setDailyData(Array.isArray(data.items) ? data.items.slice(0, 14) : []);
      }
      const aqRes = await fetch(`/api/weather_and_planetary_intelligence/air/quality?lat=${targetLat}&lon=${targetLon}`);
      if (aqRes.ok) {
        const data = await aqRes.json();
        setAirQuality(data);
      }
      const pollenRes = await fetch(`/api/weather_and_planetary_intelligence/air/pollen?lat=${targetLat}&lon=${targetLon}`);
      if (pollenRes.ok) {
        const data = await pollenRes.json();
        setPollen(data);
      }
      const radarRes = await fetch(`/api/weather_and_planetary_intelligence/weather/radar?lat=${targetLat}&lon=${targetLon}`);
      if (radarRes.ok) {
        const data = await radarRes.json();
        const frames = [...(Array.isArray(data.past_frames) ? data.past_frames : []), ...(Array.isArray(data.nowcast_frames) ? data.nowcast_frames : [])];
        setRadarFrames(frames);
      }
    } catch (e) {
      setError('Failed to load weather data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      fetchWeatherData(40.7128, -74.0060);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLat(latitude);
        setLon(longitude);
        fetchWeatherData(latitude, longitude);
      },
      () => {
        fetchWeatherData(40.7128, -74.0060);
      },
      { timeout: 8000, maximumAge: 30000 }
    );
  }, [fetchWeatherData]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    try {
      const res = await fetch(`/api/weather_and_planetary_intelligence/weather/search?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results.length > 0) {
          const loc = data.results[0];
          setLat(loc.lat);
          setLon(loc.lon);
          setCityName(`${loc.name}, ${loc.state || ''} ${loc.country}`.trim().replace(/,\s*$/, ''));
          fetchWeatherData(loc.lat, loc.lon);
          setSearchQuery('');
        }
      }
    } catch {
      setError('Search failed. Try again.');
    }
  };

  function getConditionIcon(description: string): React.ReactNode {
    const d = (description || '').toLowerCase();
    if (d.includes('thunder') || d.includes('storm') || d.includes('lightning')) return <CloudLightning size={28} className="text-yellow-400" />;
    if (d.includes('snow') || d.includes('blizzard') || d.includes('sleet') || d.includes('ice')) return <CloudSnow size={28} className="text-blue-200" />;
    if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain size={28} className="text-blue-400" />;
    if (d.includes('fog') || d.includes('mist') || d.includes('haze')) return <Eye size={28} className="text-gray-400" />;
    if (d.includes('clear') || d.includes('sunny')) return <Sun size={28} className="text-yellow-300" />;
    if (d.includes('cloud') || d.includes('overcast')) return <Cloudy size={28} className="text-gray-300" />;
    return <Cloud size={28} className="text-gray-400" />;
  }

  function getAQILabel(aqi: number): { label: string; color: string } {
    if (aqi <= 50) return { label: 'Good', color: 'text-green-400' };
    if (aqi <= 100) return { label: 'Moderate', color: 'text-yellow-400' };
    if (aqi <= 150) return { label: 'Unhealthy for Sensitive Groups', color: 'text-orange-400' };
    if (aqi <= 200) return { label: 'Unhealthy', color: 'text-red-400' };
    if (aqi <= 300) return { label: 'Very Unhealthy', color: 'text-purple-400' };
    return { label: 'Hazardous', color: 'text-red-600' };
  }

  function getPollenLabel(val: number): string {
    if (val === 0) return 'None';
    if (val <= 2) return 'Low';
    if (val <= 4) return 'Moderate';
    if (val <= 6) return 'High';
    return 'Very High';
  }

  function windDirection(deg: number): string {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-gray-950">
        <div className="text-center">
          <Loader2 size={40} className="animate-spin text-blue-400 mx-auto mb-4" />
          <p className="text-gray-400 text-lg">Loading weather intelligence...</p>
        </div>
      </div>
    );
  }

  if (error && !currentData) {
    return (
      <div className="flex items-center justify-center w-full min-h-screen bg-gray-950">
        <div className="text-center max-w-md p-8 bg-gray-900 rounded-2xl border border-gray-800">
          <AlertTriangle size={40} className="text-red-400 mx-auto mb-4" />
          <p className="text-red-300 text-lg mb-4">{error}</p>
          <button onClick={() => { setLoading(true); setError(null); fetchWeatherData(lat || 40.7128, lon || -74.0060); }} className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-gray-950 text-white overflow-y-auto">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-gray-950/95 backdrop-blur-sm border-b border-gray-800 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Gauge size={24} className="text-blue-400" />
            <h1 className="text-xl font-bold tracking-tight">Weather Intelligence</h1>
          </div>
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search city..."
                className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <button onClick={handleSearch} className="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors">
              <Search size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Current Conditions Hero */}
        {currentData && (
          <section className="bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 rounded-2xl border border-gray-800 p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <MapPin size={16} className="text-blue-400" />
                  <span className="text-gray-300 text-sm font-medium">{cityName || 'Current Location'}</span>
                </div>
                <div className="flex items-center gap-4 mb-3">
                  <span className="text-6xl md:text-7xl font-light tracking-tighter">{Math.round(currentData.temp ?? 0)}°F</span>
                  <div className="flex flex-col">
                    {getConditionIcon(currentData.description || '')}
                    <span className="text-gray-400 text-sm mt-1">Feels like {Math.round(currentData.feels_like ?? 0)}°F</span>
                  </div>
                </div>
                <p className="text-gray-300 text-base leading-relaxed max-w-xl">{currentData.description || 'Conditions data unavailable'}</p>
                {currentData.persona_analysis && (
                  <p className="text-gray-500 text-sm mt-3 leading-relaxed italic">{currentData.persona_analysis.split('\n')[0]}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 md:gap-4">
                <div className="bg-gray-800/50 rounded-xl p-4 min-w-[140px]">
                  <div className="flex items-center gap-2 mb-1">
                    <Droplets size={14} className="text-blue-400" />
                    <span className="text-gray-400 text-xs uppercase tracking-wide">Humidity</span>
                  </div>
                  <p className="text-2xl font-semibold">{currentData.humidity ?? '--'}%</p>
                  <p className="text-gray-500 text-xs mt-1">{(currentData.humidity ?? 0) > 70 ? 'High moisture — feels muggy' : (currentData.humidity ?? 0) < 30 ? 'Dry air — skin may be affected' : 'Comfortable moisture level'}</p>
                </div>
                <div className="bg-gray-800/50 rounded-xl p-4 min-w-[140px]">
                  <div className="flex items-center gap-2 mb-1">
                    <Wind size={14} className="text-teal-400" />
                    <span className="text-gray-400 text-xs uppercase tracking-wide">Wind</span>
                  </div>
                  <p className="text-2xl font-semibold">{Math.round(currentData.wind_speed_mph ?? 0)} mph</p>
                  <p className="text-gray-500 text-xs mt-1">From {windDirection(currentData.wind_deg ?? 0)} ({currentData.wind_deg ?? 0}°){currentData.wind_gust_mph ? ` · Gusts ${Math.round(currentData.wind_gust_mph)} mph` : ''}</p>
                </div>
                <div className="bg-gray-800/50 rounded-xl p-4 min-w-[140px]">
                  <div className="flex items-center gap-2 mb-1">
                    <Thermometer size={14} className="text-orange-400" />
                    <span className="text-gray-400 text-xs uppercase tracking-wide">Dew Point</span>
                  </div>
                  <p className="text-2xl font-semibold">{Math.round(currentData.dew_point ?? 0)}°F</p>
                  <p className="text-gray-500 text-xs mt-1">{(currentData.dew_point ?? 0) > 65 ? 'Very uncomfortable — tropical feel' : (currentData.dew_point ?? 0) > 55 ? 'Noticeable humidity' : 'Comfortably dry'}</p>
                </div>
                <div className="bg-gray-800/50 rounded-xl p-4 min-w-[140px]">
                  <div className="flex items-center gap-2 mb-1">
                    <Eye size={14} className="text-purple-400" />
                    <span className="text-gray-400 text-xs uppercase tracking-wide">Visibility</span>
                  </div>
                  <p className="text-2xl font-semibold">{typeof currentData.visibility === 'number' ? currentData.visibility.toFixed(1) : '--'} mi</p>
                  <p className="text-gray-500 text-xs mt-1">{(currentData.visibility ?? 0) >= 10 ? 'Excellent visibility' : (currentData.visibility ?? 0) >= 5 ? 'Moderate — watch driving conditions' : 'Poor — reduce speed'}</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Detailed Conditions Grid */}
        {currentData && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Gauge size={16} className="text-indigo-400" />
                <span className="text-gray-400 text-xs uppercase tracking-wide font-medium">Barometric Pressure</span>
              </div>
              <p className="text-3xl font-semibold mb-1">{currentData.pressure ?? '--'} <span className="text-base font-normal text-gray-400">inHg</span></p>
              <p className="text-gray-500 text-sm">{(currentData.pressure ?? 29.92) >= 30.1 ? 'High pressure — fair weather expected' : (currentData.pressure ?? 29.92) >= 29.9 ? 'Normal pressure — stable conditions' : 'Low pressure — unsettled weather possible'}</p>
            </div>
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Sun size={16} className="text-yellow-400" />
                <span className="text-gray-400 text-xs uppercase tracking-wide font-medium">UV Index</span>
              </div>
              <p className="text-3xl font-semibold mb-1">{currentData.uvi != null ? Math.round(currentData.uvi) : '--'}</p>
              <p className="text-gray-500 text-sm">{(currentData.uvi ?? 0) >= 8 ? 'Very high — avoid midday sun, use SPF 50+' : (currentData.uvi ?? 0) >= 6 ? 'High — sunscreen and shade recommended' : (currentData.uvi ?? 0) >= 3 ? 'Moderate — seek shade near noon' : 'Low — minimal protection needed'}</p>
            </div>
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Activity size={16} className="text-green-400" />
                <span className="text-gray-400 text-xs uppercase tracking-wide font-medium">Air Quality Index</span>
              </div>
              <p className={`text-3xl font-semibold mb-1 ${airQuality ? getAQILabel(airQuality.aqi ?? 0).color : 'text-gray-400'}`}>{airQuality?.aqi ?? '--'}</p>
              <p className="text-gray-500 text-sm">{airQuality ? `${getAQILabel(airQuality.aqi ?? 0).label} — ${airQuality.aqi <= 50 ? 'Air quality is satisfactory' : airQuality.aqi <= 100 ? 'Acceptable but sensitive groups should limit exertion' : 'Health effects possible for everyone'}` : 'Air quality data loading...'}</p>
            </div>
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Flower2 size={16} className="text-pink-400" />
                <span className="text-gray-400 text-xs uppercase tracking-wide font-medium">Pollen Levels</span>
              </div>
              <p className="text-3xl font-semibold mb-1">{pollen ? getPollenLabel(pollen.tree ?? 0) : '--'}</p>
              <p className="text-gray-500 text-sm">{pollen ? `Tree: ${getPollenLabel(pollen.tree ?? 0)} · Grass: ${getPollLabel(pollen.grass ?? 0)} · Ragweed: ${getPollLabel(pollen.ragweed ?? 0)}` : 'Pollen data unavailable'}</p>
            </div>
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Sunrise size={16} className="text-amber-400" />
                <span className="text-gray-400 text-xs uppercase tracking-wide font-medium">Sun Schedule</span>
              </div>
              <div className="space-y-1">
                <p className="text-lg font-semibold">☀️ {currentData.sunrise || '--:--'}</p>
                <p className="text-lg font-semibold">🌙 {currentData.sunset || '--:--'}</p>
              </div>
              <p className="text-gray-500 text-sm mt-1">Solar noon at approximately {currentData.solar_noon || '--:--'}</p>
            </div>
          </section>
        )}

        {/* Forecast Tabs */}
        <section className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden">
          <div className="flex border-b border-gray-800">
            <button onClick={() => setActiveTab('hourly')} className={`px-6 py-3 text-sm font-medium transition-colors ${activeTab === 'hourly' ? 'text-blue-400 border-b-2 border-blue-400 bg-blue-400/5' : 'text-gray-400 hover:text-gray-200'}`}>
              Hourly Forecast
            </button>
            <button onClick={() => setActiveTab('daily')} className={`px-6 py-3 text-sm font-medium transition-colors ${activeTab === 'daily' ? 'text-blue-400 border-b-2 border-blue-400 bg-blue-400/5' : 'text-gray-400 hover:text-gray-200'}`}>
              14-Day Forecast
            </button>
          </div>

          {activeTab === 'hourly' && (
            <div className="p-4 overflow-x-auto">
              {hourlyData.length === 0 ? (
                <p className="text-gray-500 text-center py-8">Hourly forecast data unavailable</p>
              ) : (
                <div className="flex gap-3 min-w-max pb-2">
                  {(Array.isArray(hourlyData) ? hourlyData : []).map((hour: any, idx: number) => (
                    <div key={idx} className="flex flex-col items-center bg-gray-800/50 rounded-xl p-4 min-w-[90px] hover:bg-gray-800 transition-colors">
                      <span className="text-gray-400 text-xs mb-2">{hour.time || '--'}</span>
                      {getConditionIcon(hour.description || '')}
                      <span className="text-xl font-semibold mt-2">{Math.round(hour.temp ?? 0)}°</span>
                      <span className="text-gray-500 text-xs mt-1">Feels {Math.round(hour.feels_like ?? 0)}°</span>
                      {hour.precip_chance != null && hour.precip_chance > 0 && (
                        <span className="text-blue-400 text-xs mt-1 flex items-center gap-1">
                          <Droplets size={10} />{Math.round(hour.precip_chance)}%
                        </span>
                      )}
                      {hour.wind_speed != null && (
                        <span className="text-gray-500 text-xs mt-1">{Math.round(hour.wind_speed)} mph</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'daily' && (
            <div className="divide-y divide-gray-800">
              {(Array.isArray(dailyData) ? dailyData : []).map((day: any, idx: number) => (
                <div key={idx}>
                  <button
                    onClick={() => setExpandedDay(expandedDay === idx ? null : idx)}
                    className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-800/50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-4 flex-1">
                      <span className="text-gray-300 font-medium w-32">{day.date || `Day ${idx + 1}`}</span>
                      {getConditionIcon(day.description || '')}
                      <span className="text-gray-400 text-sm flex-1 hidden md:block truncate">{day.description || 'Forecast pending'}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-blue-400 text-sm flex items-center gap-1">
                        <Droplets size={12} />{Math.round(day.precip_chance ?? 0)}%
                      </span>
                      <span className="text-lg font-semibold">{Math.round(day.high_temp ?? day.day_temp ?? 0)}°</span>
                      <span className="text-lg text-gray-500">{Math.round(day.low_temp ?? day.night_temp ?? 0)}°</span>
                      <ChevronDown size={16} className={`text-gray-500 transition-transform ${expandedDay === idx ? 'rotate-180' : ''}`} />
                    </div>
                  </button>
                  {expandedDay === idx && (
                    <div className="px-6 pb-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-gray-800/30 rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Sun size={14} className="text-yellow-400" />
                          <span className="text-gray-300 text-sm font-medium">Daytime</span>
                        </div>
                        <p className="text-2xl font-semibold mb-1">{Math.round(day.day_temp ?? day.high_temp ?? 0)}°F</p>
                        <p className="text-gray-400 text-sm mb-2">{day.day_description || day.description || 'Forecast unavailable'}</p>
                        <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
                          <span>Precip: {Math.round(day.precip_chance ?? 0)}%</span>
                          <span>UV: {day.uvi != null ? Math.round(day.uvi) : '--'}</span>
                          <span>Wind: {Math.round(day.wind_speed ?? 0)} mph</span>
                          <span>Sunrise: {day.sunrise || '--'}</span>
                        </div>
                      </div>
                      <div className="bg-gray-800/30 rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Moon size={14} className="text-blue-300" />
                          <span className="text-gray-300 text-sm font-medium">Overnight</span>
                        </div>
                        <p className="text-2xl font-semibold mb-1">{Math.round(day.night_temp ?? day.low_temp ?? 0)}°F</p>
                        <p className="text-gray-400 text-sm mb-2">{day.night_description || day.description || 'Forecast unavailable'}</p>
                        <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
                          <span>Precip: {Math.round(day.night_precip_pct ?? day.precip_chance ?? 0)}%</span>
                          <span>Humidity: {day.humidity ?? '--'}%</span>
                          <span>Wind: {Math.round(day.night_wind_speed ?? day.wind_speed ?? 0)} mph</span>
                          <span>Sunset: {day.sunset || '--'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {dailyData.length === 0 && (
                <p className="text-gray-500 text-center py-8">14-day forecast data unavailable</p>
              )}
            </div>
          )}
        </section>

        {/* Radar Section */}
        {radarFrames.length > 0 && (
          <section className="bg-gray-900 rounded-2xl border border-gray-800 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Radar size={18} className="text-green-400" />
              <h2 className="text-lg font-semibold">Precipitation Radar</h2>
              <span className="text-gray-500 text-sm ml-auto">Past: {radarFrames.filter((_, i) => i < radarFrames.length / 2).length} frames | Future: {radarFrames.filter((_, i) => i >= radarFrames.length / 2).length} frames</span>
            </div>
            <div className="bg-gray-800 rounded-xl p-4">
              <p className="text-gray-400 text-sm mb-3">
                {radarFrames.length > 0 ? `Latest frame: ${new Date(radarFrames[radarFrames.length - 1]?.time * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : 'No radar data available'}
              </p>
              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500">PAST</span>
                <input
                  type="range"
                  min={0}
                  max={radarFrames.length - 1}
                  defaultValue={radarFrames.length - 1}
                  className="flex-1 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  onChange={(e) => {
                    const idx = parseInt(e.target.value);
                    const frame = radarFrames[idx];
                    if (frame) {
                      const ts = new Date(frame.time * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
                      const el = document.getElementById('radar-time-display');
                      if (el) el.textContent = `Frame: ${ts}${idx >= radarFrames.length / 2 ? ' (Forecast)' : ' (Observed)'}`;
                    }
                  }}
                />
                <span className="text-xs text-gray-500">FORECAST</span>
              </div>
              <p id="radar-time-display" className="text-gray-300 text-sm mt-2 text-center">
                Frame: {radarFrames.length > 0 ? new Date(radarFrames[radarFrames.length - 1]?.time * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '--'}
              </p>
            </div>
          </section>
        )}

        {/* Alerts Banner */}
        {currentData?.alerts && Array.isArray(currentData.alerts) && currentData.alerts.length > 0 && (
          <section className="bg-red-950/50 border border-red-800 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={18} className="text-red-400" />
              <h2 className="text-lg font-semibold text-red-300">Active Weather Alerts</h2>
            </div>
            {(Array.isArray(currentData.alerts) ? currentData.alerts : []).map((alert: any, idx: number) => (
              <div key={idx} className="bg-red-900/30 rounded-lg p-4 mb-2 last:mb-0">
                <p className="text-red-200 font-medium">{alert.event || 'Weather Alert'}</p>
                <p className="text-red-300/70 text-sm mt-1">{alert.description || 'See local authorities for details'}</p>
              </div>
            ))}
          </section>
        )}

        {/* Footer Status */}
        <footer className="text-center py-4 text-gray-600 text-xs">
          <p>Data sources: OpenWeatherMap One Call 3.0 · AirNow · WeatherAPI · RainViewer · Open-Meteo</p>
          <p className="mt-1">Last updated: {new Date().toLocaleTimeString('en-US')}</p>
        </footer>
      </main>
    </div>
  );
};
export default WeatherPremiumDarkThemeDefa_10;