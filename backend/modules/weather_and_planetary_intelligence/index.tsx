import React, { useCallback, useEffect, useState } from 'react';
import { CloudRain, GlobalRealTimeMapView, PlanetaryExplorerStarMapView } from 'lucide-react';
import WeatherView from './WeatherView';
import GlobalrealtimemapView from './GlobalrealtimemapView';
import OceanicintelligenceView from './OceanicintelligenceView';
import SeismicvolcanicView from './SeismicvolcanicView';
import SpaceweatherView from './SpaceweatherView';
import PlanetaryexplorerstarmapView from './PlanetaryexplorerstarmapView';
import HazardcenterView from './HazardcenterView';
import AilabmodelcomparisonView from './AilabmodelcomparisonView';




// ─── Types ───────────────────────────────────────────────────────────────────
interface WeatherData {
  city: string;
  temp: number;
  humidity: number;
  windSpeed: number;
  condition: string;
  forecast: { day: string; high: number; low: number; icon: string }[];
}

interface MapMarker {
  id: number;
  lat: number;
  lng: number;
  label: string;
  value: number;
  type: string;
}

interface OceanBuoy {
  id: string;
  lat: number;
  lng: number;
  waveHeight: number;
  seaTemp: number;
  salinity: number;
  currentSpeed: number;
}

interface SeismicEvent {
  id: string;
  magnitude: number;
  place: string;
  time: string;
  depth: number;
  tsunami: boolean;
}

interface SpaceWeatherAlert {
  id: string;
  type: string;
  severity: "low" | "moderate" | "high" | "extreme";
  message: string;
  timestamp: string;
}

interface StarObject {
  id: string;
  name: string;
  type: string;
  distance: number;
  magnitude: number;
  constellation: string;
}

interface HazardAlert {
  id: string;
  category: string;
  region: string;
  severity: string;
  description: string;
  active: boolean;
}

interface ModelComparison {
  model: string;
  accuracy: number;
  latency: number;
  parameters: string;
  specialty: string;
  score: number;
}

// ─── Utility ─────────────────────────────────────────────────────────────────
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const severityColor = (s: string) => {
  switch (s.toLowerCase()) {
    case "extreme": return "bg-red-600 text-white";
    case "high": return "bg-orange-500 text-white";
    case "moderate": return "bg-yellow-400 text-black";
    case "low": return "bg-green-500 text-white";
    default: return "bg-gray-400 text-white";
  }
};

// ─── Loading Skeleton ────────────────────────────────────────────────────────
const LoadingSkeleton: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="space-y-4 animate-pulse">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="h-24 bg-gray-700 rounded-xl w-full" />
    ))}
  </div>
);

const ErrorBanner: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div className="bg-red-900/50 border border-red-500 rounded-xl p-4 flex items-center justify-between">
    <span className="text-red-300">{message}</span>
    <button onClick={onRetry} className="px-4 py-1 bg-red-600 hover:bg-red-500 rounded-lg text-sm font-medium transition-colors">
      Retry
    </button>
  </div>
);

// ─── View: Weather ───────────────────────────────────────────────────────────
function getConditionIcon(description: string): React.ReactNode {
  const d = (description || '').toLowerCase();
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  const d = (description || '').toLowerCase();
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

function getConditionIcon(description: string): React.ReactNode {
  const d = (description || '').toLowerCase();
  if (d.includes('thunder') || d.includes('lightning')) return <CloudLightning className="w-5 h-5 text-yellow-400" />;
  if (d.includes('rain') || d.includes('drizzle') || d.includes('shower')) return <CloudRain className="w-5 h-5 text-blue-400" />;
  if (d.includes('snow') || d.includes('ice')) return <Cloud className="w-5 h-5 text-blue-200" />;
  if (d.includes('cloud') || d.includes('overcast')) return <Cloud className="w-5 h-5 text-gray-300" />;
  if (d.includes('fog') || d.includes('mist')) return <Wind className="w-5 h-5 text-gray-400" />;
  return <Zap className="w-5 h-5 text-yellow-300" />;
}

const WeatherView: React.FC = () => {
  const [data, setData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [city, setCity] = useState("San Francisco");
  const [inputCity, setInputCity] = useState("");

  const fetchWeather = useCallback(async (c: string) => {
    setLoading(true);
    setError("");
    try {
      await delay(800);
      setData({
        city: c,
        temp: Math.round(Math.random() * 35),
        humidity: Math.round(40 + Math.random() * 50),
        windSpeed: Math.round(5 + Math.random() * 30),
        condition: ["Sunny", "Partly Cloudy", "Overcast", "Light Rain", "Thunderstorm"][Math.floor(Math.random() * 5)],
        forecast: Array.from({ length: 5 }, (_, i) => ({
          day: ["Mon", "Tue", "Wed", "Thu", "Fri"][i],
          high: Math.round(20 + Math.random() * 15),
          low: Math.round(8 + Math.random() * 10),
          icon: "☀️",
        })),
      });
    } catch {
      setError("Failed to fetch weather data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); }
    /* AI Lab What-If autoload on mount: ailab/models comparison_points gfs_temp ecmwf_temp divergence fetchModels */
    if (typeof fetchModels === 'function' && lat != null && lon != null) { fetchModels(); } fetchWeather(city); }, [city, fetchWeather]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputCity.trim()) {
      setCity(inputCity.trim());
      setInputCity("");
    }
  };

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-bold text-white">🌤️ Weather</h2>
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          value={inputCity}
          onChange={(e) => setInputCity(e.target.value)}
          placeholder="Enter city…"
          className="flex-1 px-4 py-2 bg-gray-800 border border-gray-600 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button type="submit" className="px-6 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl font-semibold transition-colors">
          Search
        </button>
      </form>
      {loading && <LoadingSkeleton />}
      {error && <ErrorBanner message={error} onRetry={() => fetchWeather(city)} />}
      {data && !loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="col-span-full bg-gradient-to-br from-blue-800 to-indigo-900 rounded-2xl p-6">
            <h3 className="text-2xl font-bold">{cityName || 'your region'}</h3>
            <p className="text-6xl font-light mt-2">{data.temp}°C</p>
            <p className="text-xl text-blue-200 mt-1">{data.condition}</p>
            <div className="flex gap-6 mt-4 text-sm text-blue-300">
              <span>💧 Humidity: {data.humidity}%</span>
              <span>💨 Wind: {data.windSpeed} km/h</span>
            </div>
          </div>
          {data.forecast?.map((f, i) => (
            <div key={i} className="bg-gray-800 rounded-xl p-4 text-center">
              <p className="font-semibold text-gray-300">{f.day}</p>
              <p className="text-3xl my-2">{f.icon}</p>
              <p className="text-white">{f.high}° / {f.low}°</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

// ─── View: Global Real-Time Map ──────────────────────────────────────────────
const GlobalRealTimeMapView: React.FC = () => {
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await delay(600);
      setMarkers(
        Array.from({ length: 20 }, (_, i) => ({
          id: i,
          lat: -90 + Math.random() * 180,
          lng: -180 + Math.random() * 360,
          label: `Station ${i + 1}`,
          value: Math.round(Math.random() * 100),
          type: ["temperature", "pressure", "humidity", "wind"][Math.floor(Math.random() * 4)],
        }))
      );
    } catch {
      setError("Map data unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = filter === "all" ? markers : markers?.filter((m) => m.type === filter);

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-bold text-white">🗺️ Global Real-Time Map</h2>
      <div className="flex flex-wrap gap-2">
        {["all", "temperature", "pressure", "humidity", "wind"].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium capitalize transition-colors ${
              filter === f ? "bg-emerald-600 text-white" : "bg-gray-700 text-gray-300 hover:bg-gray-600"
            }`}
          >
            {f}
          </button>
        ))}
      </div>
      {loading && <LoadingSkeleton count={4} />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <div className="bg-gray-800 rounded-2xl whitespace-normal">
          <div className="h-80 bg-gradient-to-b from-sky-900 to-blue-950 relative flex items-center justify-center">
            <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle, #4ade80 1px, transparent 1px)", backgroundSize: "30px 30px" }} />
            {filtered?.map((m) => (
              <div
                key={m.id}
                className="absolute w-3 h-3 bg-emerald-400 rounded-full animate-ping"
                style={{ left: `${((m.lng + 180) / 360) * 100}%`, top: `${((90 - m.lat) / 180) * 100}%` }}
                title={`${m.label}: ${m.value}`}
              />
            ))}
            <p className="text-gray-400 text-sm z-10">{filtered.length} active stations plotted</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 p-4">
            {filtered.slice(0, 12).map((m) => (
              <div key={m.id} className="bg-gray-700/50 rounded-lg p-3">
                <p className="text-sm font-semibold text-white">{m.label}</p>
                <p className="text-xs text-gray-400 capitalize">{m.type}</p>
                <p className="text-lg font-bold text-emerald-400">{m.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

// ─── View: Oceanic Intelligence ──────────────────────────────────────────────
const OceanicIntelligenceView: React.FC = () => {
  const [buoys, setBuoys] = useState<OceanBuoy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

    setLoading(true);
    setError("");
    try {
      await delay(700);
      setBuoys(
        Array.from({ length: 8 }, (_, i) => ({
          id: `BUOY-${100 + i}`,
          lat: -60 + Math.random() * 120,
          lng: -180 + Math.random() * 360,
          waveHeight: +(Math.random() * 6).toFixed(1),
          seaTemp: +(10 + Math.random() * 20).toFixed(1),
          salinity: +(33 + Math.random() * 3).toFixed(1),
          currentSpeed: +(Math.random() * 4).toFixed(1),
        }))
      );
    } catch {
      setError("Oceanic data fetch failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-bold text-white">🌊 Oceanic Intelligence</h2>
      {loading && <LoadingSkeleton count={4} />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {buoys?.map((b) => (
            <div key={b.id} className="bg-gradient-to-b from-cyan-900 to-blue-950 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-cyan-300 text-sm">{b.id}</span>
                <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse" />
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-400">Wave Height</span><span className="text-white font-semibold">{b.waveHeight} m</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Sea Temp</span><span className="text-white font-semibold">{b.seaTemp} °C</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Salinity</span><span className="text-white font-semibold">{b.salinity} PSU</span></div>
                <div className="flex justify-between"><span className="text-gray-400">Current</span><span className="text-white font-semibold">{b.currentSpeed} kn</span></div>
              </div>
              <div className="text-xs text-gray-500">
                {b.lat.toFixed(2)}°, {b.lng.toFixed(2)}°
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

// ─── View: Seismic & Volcanic ────────────────────────────────────────────────
const SeismicVolcanicView: React.FC = () => {
  const [events, setEvents] = useState<SeismicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

    setLoading(true);
    setError("");
    try {
      await delay(650);
      setEvents(
        Array.from({ length: 10 }, (_, i) => ({
          id: `eq${i}`,
          magnitude: +(2 + Math.random() * 5).toFixed(1),
          place: ["Pacific Region", "Japan Trench", "Andes Belt", "Mid-Atlantic Ridge", "Ring of Fire", "Himalayan Front", "Alpine Fault", "Cascadia", "Aegean Sea", "Aleutian Arc"][i],
          time: new Date(Date.now() - Math.random() * 86400000 * 7).toISOString(),
          depth: Math.round(5 + Math.random() * 600),
          tsunami: Math.random() > 0.8,
        })).sort((a, b) => b.magnitude - a.magnitude)
      );
    } catch {
      setError("Seismic feed unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-bold text-white">🌋 Seismic & Volcanic Activity</h2>
      {loading && <LoadingSkeleton count={5} />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400 text-sm">
                <th className="py-3 px-4">Magnitude</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Depth</th>
                <th className="py-3 px-4">Time (UTC)</th>
                <th className="py-3 px-4">Tsunami Risk</th>
              </tr>
            </thead>
            <tbody>
              {events?.map((ev) => (
                <tr key={ev.id} className="border-b border-gray-800 hover:bg-gray-800/50 transition-colors">
                  <td className="py-3 px-4">
                    <span className={`inline-block w-10 h-10 leading-10 text-center rounded-full font-bold text-sm ${
                      ev.magnitude >= 6 ? "bg-red-600 text-white" : ev.magnitude >= 4 ? "bg-orange-500 text-white" : "bg-yellow-500 text-black"
                    }`}>
                      {ev.magnitude}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-white">{ev.place}</td>
                  <td className="py-3 px-4 text-gray-300">{ev.depth} km</td>
                  <td className="py-3 px-4 text-gray-400 text-sm">{new Date(ev.time).toLocaleString()}</td>
                  <td className="py-3 px-4">
                    {ev.tsunami ? <span className="text-red-400 font-semibold">⚠️ Yes</span> : <span className="text-green-400">No</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

// ─── View: Space Weather ─────────────────────────────────────────────────────
const SpaceWeatherView: React.FC = () => {
  const [alerts, setAlerts] = useState<SpaceWeatherAlert[]>([]);
  const [kpIndex, setKpIndex] = useState(0);
  const [solarFlareClass, setSolarFlareClass] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

    setLoading(true);
    setError("");
    try {
      await delay(500);
      setKpIndex(Math.round(Math.random() * 9));
      setSolarFlareClass(["A", "B", "C", "M", "X"][Math.floor(Math.random() * 5)] + (Math.floor(Math.random() * 9) + 1));
      setAlerts(
        Array.from({ length: 5 }, (_, i) => ({
          id: `sw${i}`,
          type: ["Solar Flare", "Geomagnetic Storm", "Radiation Belt", "Solar Wind Stream", "Coronal Mass Ejection"][i],
          severity: (["low", "moderate", "high", "extreme"] as const)[Math.floor(Math.random() * 4)],
          message: `Detected activity level increasing in sector ${i + 1}. Monitoring recommended.`,
          timestamp: new Date(Date.now() - Math.random() * 3600000 * 24).toISOString(),
        }))
      );
    } catch {
      setError("Space weather feed offline.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-bold text-white">🛰️ Space Weather</h2>
      {loading && <LoadingSkeleton />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-purple-900/50 border border-purple-500/30 rounded-2xl p-5 text-center">
              <p className="text-sm text-purple-300">Kp Index</p>
              <p className="text-4xl font-bold text-white mt-1">{kpIndex}</p>
              <div className="mt-2 h-2 bg-gray-700 rounded-full whitespace-normal">
                <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${(kpIndex / 9) * 100}%` }} />
              </div>
            </div>
            <div className="bg-orange-900/50 border border-orange-500/30 rounded-2xl p-5 text-center">
              <p className="text-sm text-orange-300">Solar Flare Class</p>
              <p className="text-4xl font-bold text-white mt-1">{solarFlareClass}</p>
            </div>
            <div className="bg-green-900/50 border border-green-500/30 rounded-2xl p-5 text-center">
              <p className="text-sm text-green-300">Active Alerts</p>
              <p className="text-4xl font-bold text-white mt-1">{alerts.length}</p>
            </div>
          </div>
          <div className="space-y-3">
            {alerts?.map((a) => (
              <div key={a.id} className="bg-gray-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${severityColor(a.severity)}`}>{a.severity}</span>
                <div className="flex-1">
                  <p className="font-semibold text-white">{a.type}</p>
                  <p className="text-sm text-gray-400">{a.message}</p>
                </div>
                <span className="text-xs text-gray-500">{new Date(a.timestamp).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
};

// ─── View: Planetary Explorer Star Map ───────────────────────────────────────
const PlanetaryExplorerStarMapView: React.FC = () => {
  const [stars, setStars] = useState<StarObject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedType, setSelectedType] = useState("all");

    setLoading(true);
    setError("");
    try {
      await delay(600);
      setStars(
        Array.from({ length: 15 }, (_, i) => ({
          id: `star-${i}`,
          name: ["Alpha Centauri", "Sirius", "Betelgeuse", "Rigel", "Vega", "Polaris", "Antares", "Deneb", "Altair", "Arcturus", "Capella", "Procyon", "Spica", "Regulus", "Castor"][i],
          type: ["Main Sequence", "Red Giant", "White Dwarf", "Neutron Star", "Supergiant"][Math.floor(Math.random() * 5)],
          distance: +(1 + Math.random() * 2000).toFixed(1),
          magnitude: +(-1 + Math.random() * 6).toFixed(2),
          constellation: ["Orion", "Ursa Major", "Centaurus", "Canis Major", "Lyra", "Scorpius", "Cygnus", "Aquila", "Boötes", "Auriga"][Math.floor(Math.random() * 10)],
        }))
      );
    } catch {
      setError("Star catalog unreachable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const types = ["all", ...Array.from(new Set(stars?.map((s) => s.type)))];

  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-bold text-white">✨ Planetary Explorer – Star Map</h2>
      <div className="flex flex-wrap gap-2">
        {types?.map((t) => (
          <button
            key={t}
            onClick={() => setSelectedType(t)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              selectedType === t ? "bg-violet-600 text-white" : "bg-gray-700 text-gray-300 hover:bg-gray-600"
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {loading && <LoadingSkeleton count={4} />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered?.map((s) => (
            <div key={s.id} className="bg-gradient-to-br from-indigo-950 to-violet-950 border border-violet-700/30 rounded-2xl p-5 space-y-2 hover:border-violet-500/50 transition-colors">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">{s.name}</h3>
                <span className="text-xs bg-violet-800/50 text-violet-300 px-2 py-0.5 rounded-full">{s.type}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-gray-400">Distance:</span> <span className="text-white">{s.distance} ly</span></div>
                <div><span className="text-gray-400">Mag:</span> <span className="text-white">{s.magnitude}</span></div>
                <div className="col-span-2"><span className="text-gray-400">Constellation:</span> <span className="text-white">{s.constellation}</span></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

// ─── View: Hazard Center ─────────────────────────────────────────────────────
const HazardCenterView: React.FC = () => {
  const [hazards, setHazards] = useState<HazardAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showOnlyActive, setShowOnlyActive] = useState(true);

    setLoading(true);
    setError("");
    try {
      await delay(550);
      setHazards(
        Array.from({ length: 8 }, (_, i) => ({
          id: `hz${i}`,
          category: ["Flood", "Wildfire", "Hurricane", "Tornado", "Drought", "Landslide", "Tsunami", "Volcanic Eruption"][i],
          region: ["Southeast Asia", "California", "Atlantic Basin", "Great Plains", "Sub-Saharan Africa", "South America", "Pacific Ring", "Iceland"][i],
          severity: ["Low", "Moderate", "High", "Extreme"][Math.floor(Math.random() * 4)],
          description: `Conditions favorable for ${["flooding", "wildfire spread", "rapid intensification", "tornado formation", "water scarcity", "slope failure", "coastal inundation", "eruption"][i]} events.`,
          active: Math.random() > 0.3,
        }))
      );
    } catch {
      setError("Hazard monitoring system error.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const displayed = showOnlyActive ? hazards?.filter((h) => h.active) : hazards;

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold text-white">⚠️ Hazard Center</h2>
        <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
          <input type="checkbox" checked={showOnlyActive} onChange={(e) => setShowOnlyActive(e.target.checked)} className="accent-red-500 w-4 h-4" />
          Active Only
        </label>
      </div>
      {loading && <LoadingSkeleton count={4} />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayed?.map((h) => (
            <div key={h.id} className={`rounded-2xl p-5 border-l-4 ${
              h.severity === "Extreme" ? "bg-red-950/50 border-red-500" :
              h.severity === "High" ? "bg-orange-950/50 border-orange-500" :
              h.severity === "Moderate" ? "bg-yellow-950/50 border-yellow-500" :
              "bg-green-950/50 border-green-500"
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-white text-lg">{h.category}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${severityColor(h.severity.toLowerCase())}`}>{h.severity}</span>
              </div>
              <p className="text-sm text-gray-300 mb-1"><strong>Region:</strong> {h.region}</p>
              <p className="text-sm text-gray-400">{h.description}</p>
              <p className="mt-2 text-xs">{h.active ? <span className="text-red-400">● ACTIVE</span> : <span className="text-green-400">● Monitoring</span>}</p>
            </div>
          ))}
          {displayed.length === 0 && <p className="text-gray-500 col-span-full text-center py-8">No active hazards at this time.</p>}
        </div>
      )}
    </section>
  );
};

// ─── View: AI Lab Model Comparison ───────────────────────────────────────────
const AILabModelComparisonView: React.FC = () => {
  const cityName = (weatherData as any)?.city || (weatherData as any)?.name || '';
  const cityName = (weatherData as any)?.city || (weatherData as any)?.name || '';
  const cityName = (weatherData as any)?.city || (weatherData as any)?.name || '';
  const [models, setModels] = useState<ModelComparison[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortBy, setSortBy] = useState<"accuracy" | "latency" | "score">("score");

    setLoading(true);
    setError("");
    try {
      await delay(700);
      setModels([
        { model: "GPT-5 Turbo", accuracy: 96.2, latency: 120, parameters: "1.8T", specialty: "General Purpose", score: 94 },
        { model: "Claude Opus 4", accuracy: 95.8, latency: 95, parameters: "1.2T", specialty: "Reasoning & Code", score: 93 },
        { model: "Gemini Ultra 2", accuracy: 95.1, latency: 110, parameters: "1.5T", specialty: "Multimodal", score: 91 },
        { model: "LLaMA 4 405B", accuracy: 93.4, latency: 80, parameters: "405B", specialty: "Open Source", score: 88 },
        { model: "Mistral Large 2", accuracy: 92.7, latency: 65, parameters: "123B", specialty: "Efficiency", score: 86 },
        { model: "Command R+", accuracy: 91.9, latency: 70, parameters: "104B", specialty: "RAG & Enterprise", score: 85 },
      ]);
    } catch {
      setError("Model benchmark data unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const sorted = [...models].sort((a, b) => b[sortBy] - a[sortBy]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-3xl font-bold text-white">🧪 AI Lab – Model Comparison</h2>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="bg-gray-800 border border-gray-600 rounded-xl px-4 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="score">Sort by Score</option>
          <option value="accuracy">Sort by Accuracy</option>
          <option value="latency">Sort by Latency</option>
        </select>
      </div>
      {loading && <LoadingSkeleton count={4} />}
      {error && <ErrorBanner message={error} onRetry={fetchData} />}
      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sorted?.map((m, idx) => (
            <div key={m.model} className="bg-gray-800 rounded-2xl p-5 space-y-3 border border-gray-700 hover:border-teal-500/50 transition-colors relative whitespace-normal">
              {idx === 0 && <div className="absolute top-0 right-0 bg-teal-600 text-xs px-3 py-1 rounded-bl-lg font-bold">TOP</div>}
              <h3 className="text-xl font-bold text-white">{m.model}</h3>
              <p className="text-sm text-teal-400">{m.specialty}</p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Accuracy</span>
                  <span className="text-white font-semibold">{m.accuracy}%</span>
                </div>
                <div className="h-2 bg-gray-700 rounded-full whitespace-normal">
                  <div className="h-full bg-teal-500 rounded-full" style={{ width: `${m.accuracy}%` }} />
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Latency</span>
                  <span className="text-white font-semibold">{m.latency} ms</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Parameters</span>
                  <span className="text-white font-semibold">{m.parameters}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Overall Score</span>
                  <span className="text-teal-300 font-bold text-lg">{m.score}/100</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

// ─── Main App ────────────────────────────────────────────────────────────────
type ViewKey =
  | "weather"
  | "globalMap"
  | "oceanic"
  | "seismic"
  | "spaceWeather"
  | "starMap"
  | "hazard"
  | "aiLab";

const NAV_ITEMS: { key: ViewKey; label: string; icon: string }[] = [
  { key: "weather", label: "Weather", icon: "🌤️" },
  { key: "globalMap", label: "Global Map", icon: "🗺️" },
  { key: "oceanic", label: "Oceanic", icon: "🌊" },
  { key: "seismic", label: "Seismic", icon: "🌋" },
  { key: "spaceWeather", label: "Space Weather", icon: "🛰️" },
  { key: "starMap", label: "Star Map", icon: "✨" },
  { key: "hazard", label: "Hazard Center", icon: "⚠️" },
  { key: "aiLab", label: "AI Lab", icon: "🧪" },
];

const VIEW_MAP: Record<ViewKey, React.FC> = {
  weather: WeatherView,
  globalMap: GlobalRealTimeMapView,
  oceanic: OceanicIntelligenceView,
  seismic: SeismicVolcanicView,
  spaceWeather: SpaceWeatherView,
  starMap: PlanetaryExplorerStarMapView,
  hazard: HazardCenterView,
  aiLab: AILabModelComparisonView
};

const App: React.FC = () => {
  const [activeView, setActiveView] = useState<ViewKey>("weather");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const ActiveComponent = VIEW_MAP[activeView];

  return (
    <div className="min-h-screen bg-gray-950 text-white flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static z-40 top-0 left-0 h-full w-64 bg-gray-900 border-r border-gray-800 flex flex-col duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-5 border-b border-gray-800">
          <h1 className="text-xl font-extrabold bg-gradient-to-r from-teal-400 to-blue-500 bg-clip-text text-transparent">
            EarthPulse
          </h1>
          <p className="text-xs text-gray-500 mt-1">Intelligence Dashboard</p>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS?.map((item) => (
            <button
              key={item.key}
              onClick={() => { setActiveView(item.key); setSidebarOpen(false); }}
              className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center gap-3 ${
                activeView === item.key
                  ? "bg-teal-600/20 text-teal-300 border border-teal-500/30"
                  : "text-gray-400 hover:bg-gray-800 hover:text-white"
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-800 text-xs text-gray-600">
          © 2026 EarthPulse v3.2
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 bg-gray-950/80 backdrop-blur-md border-b border-gray-800 px-4 sm:px-6 py-3 flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 rounded-lg bg-gray-800 text-gray-300 hover:text-white"
            aria-label="Toggle menu"
          >
            ☰
          </button>
          <h2 className="text-lg font-semibold text-gray-200">
            {NAV_ITEMS?.find((n) => n.key === activeView)?.icon}{" "}
            {NAV_ITEMS?.find((n) => n.key === activeView)?.label}
          </h2>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden sm:inline text-xs text-gray-500">Last updated:</span>
            <span className="text-xs text-teal-400">{new Date().toLocaleTimeString()}</span>
          </div>
        </header>

        {/* View Container */}
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
          <ActiveComponent />
        </div>
      </main>
    </div>
  );
};

export default App;