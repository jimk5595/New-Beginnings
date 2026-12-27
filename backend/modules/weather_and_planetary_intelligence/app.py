import urllib.parse
import os
import re
import json
import math
import asyncio
import logging
import traceback
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse

logger = logging.getLogger("weather_and_planetary_intelligence")

# ---------------------------------------------------------------------------
# API Keys & Endpoints (loaded from environment)
# ---------------------------------------------------------------------------
AIR_NOW_KEY = os.getenv("AIR_NOW_KEY", "")
CURRENT_FORECAST_URL = os.getenv("CURRENT_FORECAST_URL", "https://api.openweathermap.org/data/3.0/onecall")
DAILY_AGGREGATION_URL = os.getenv("DAILY_AGGREGATION_URL", "https://api.openweathermap.org/data/3.0/onecall/day_summary")
ECMWF_OPEN_URL = os.getenv("ECMWF_OPEN_URL", "https://api.open-meteo.com/v1/forecast")
GEFS_URL = os.getenv("GEFS_URL", "https://api.open-meteo.com/v1/forecast")
GFS_URL = os.getenv("GFS_URL", "https://api.open-meteo.com/v1/forecast")
HISTORICAL_URL = os.getenv("HISTORICAL_URL", "https://archive-api.open-meteo.com/v1/archive")
HRRR_URL = os.getenv("HRRR_URL", "https://api.open-meteo.com/v1/forecast")
HUMAN_READABLE_OVERVIEW_URL = os.getenv("HUMAN_READABLE_OVERVIEW_URL", "https://api.openweathermap.org/data/3.0/onecall")
HYCOM_URL = os.getenv("HYCOM_URL", "https://ncss.hycom.org/thredds/ncss/GLBy0.08/expt_93.0/uv3z")
ICON_URL = os.getenv("ICON_URL", "https://api.open-meteo.com/v1/forecast")
JPL_HORIZONS_URL = os.getenv("JPL_HORIZONS_URL", "https://ssd.jpl.nasa.gov/api/horizons.api")
MSM_URL = os.getenv("MSM_URL", "https://api.open-meteo.com/v1/forecast")
NAM_URL = os.getenv("NAM_URL", "https://api.open-meteo.com/v1/forecast")
NASA_API = os.getenv("NASA_API", "")
NASA_EXOPLANET_ARCHIVE_URL = os.getenv("NASA_EXOPLANET_ARCHIVE_URL", "https://exoplanetarchive.ipac.caltech.edu/TAP/sync")
NASA_FIRMS = os.getenv("NASA_FIRMS", "https://firms.modaps.eosdis.nasa.gov/api/area/world")
NOAA_SWPC_URL = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
OPEN_METEO_SUITE_URL = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
OPEN_WEATHER_MAP_KEY = os.getenv("OPEN_WEATHER_MAP_KEY", "")
USGS_EARTHQUAKES_URL = os.getenv("USGS_EARTHQUAKES_URL", f'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=2.5&starttime={(datetime.utcnow()-timedelta(days=7)).strftime("%Y-%m-%d")}&orderby=time&limit=500')
USGS_VOLCANOES_URL = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")
WAVEWATCH_III_URL = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")
WEATHER_API = os.getenv("WEATHER_API", "")

# ---------------------------------------------------------------------------
# Persona Loading
# ---------------------------------------------------------------------------
PERSONA_DIR = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"


async def _load_persona(filename: str) -> str:
    """Load a persona .md file from the personas directory."""
    try:
        path = PERSONA_DIR / filename
        if path.exists():
            return path.read_text(encoding="utf-8")
        logger.warning(f"Persona file not found: {path}")
        return ""
    except Exception as e:
        logger.error(f"Error loading persona {filename}: {e}")
        return ""


# ---------------------------------------------------------------------------
# Safe LLM Call Wrapper
# ---------------------------------------------------------------------------
async def _safe_call_llm(
    prompt: str,
    persona_file: str = "",
    persona_name: str = "System",
    model_name: str = "default",
    max_tokens: int = 65536,
) -> str:
    """Wrapper around call_llm_async with error handling and markdown stripping."""
    try:
        from core.llm_client import call_llm_async
        system_instruction = await _load_persona(persona_file) if persona_file else ""
        result = await _safe_call_llm(
            model_name=model_name,
            prompt=prompt,
            system_instruction=system_instruction,
            persona_name=persona_name,
            max_tokens=max_tokens,
        )
        text = result.get("text", "") if isinstance(result, dict) else str(result)
        return strip_markdown(text)
    except Exception as e:
        logger.error(f"LLM call failed for {persona_name}: {e}")
        return f"Analysis unavailable — {persona_name} could not process request."


def strip_markdown(text: str) -> str:
    """Strip markdown formatting from LLM output for clean plain-text rendering."""
    if not text:
        return ""
    text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
    text = re.sub(r'\*(.*?)\*', r'\1', text)
    text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
    text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)
    text = re.sub(r'`([^`]*)`', r'\1', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


# ---------------------------------------------------------------------------
# Unit Conversion Helpers
# ---------------------------------------------------------------------------
def celsius_to_fahrenheit(c: float) -> float:
    return round(c * 9.0 / 5.0 + 32.0, 2)


def fahrenheit_to_celsius(f: float) -> float:
    return round((f - 32.0) * 5.0 / 9.0, 2)


def mps_to_mph(ms: float) -> float:
    return round(ms * 2.23694, 2)


def mph_to_mps(mph: float) -> float:
    return round(mph / 2.23694, 2)


def kelvin_to_fahrenheit(k: float) -> float:
    return round((k - 273.15) * 9.0 / 5.0 + 32.0, 2)


def ms_to_knots(ms: float) -> float:
    return round(ms * 1.94384, 2)


def meters_to_miles(m: float) -> float:
    return round(m * 0.000621371, 2)


def hpa_to_inhg(hpa: float) -> float:
    return round(hpa * 0.02953, 2)


def mm_to_inches(mm: float) -> float:
    return round(mm / 25.4, 3)


def deg_to_compass(deg: float) -> str:
    """Convert wind direction degrees to compass label."""
    dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
            "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
    idx = int((deg % 360) / 22.5)
    return dirs[idx]


# ---------------------------------------------------------------------------
# WMO Weather Code Mapping
# ---------------------------------------------------------------------------
WMO_CODE_MAP: Dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


def wmo_code_to_description(code: int) -> str:
    """Map WMO weather interpretation code to human-readable description."""
    return WMO_CODE_MAP.get(code, "Unknown conditions")


def build_forecast_description(
    condition: str,
    temp_high: float,
    temp_low: float,
    precip_pct: float,
    wind_speed: float,
    wind_dir_deg: float,
) -> str:
    """Build a rich natural-language forecast sentence (12+ words)."""
    dir_label = deg_to_compass(wind_dir_deg)
    parts = [
        f"Expect {condition.lower()} conditions",
        f"with a {round(precip_pct)}% chance of precipitation",
        f", high of {round(temp_high)}°F and low of {round(temp_low)}°F",
        f", {dir_label} winds at {round(wind_speed)} mph.",
    ]
    return "".join(parts)


# ---------------------------------------------------------------------------
# Ensemble Computation Helpers
# ---------------------------------------------------------------------------
def compute_ensemble(temps: List[Optional[float]]) -> Tuple[float, float, str, int]:
    """
    Compute ensemble temperature from multiple model outputs.
    Returns (ensemble_temp, spread, confidence_label, model_count).
    Excludes None values (failed calls).
    """
    valid = [t for t in temps if t is not None and t != 0.0]
    if not valid:
        return 0.0, 0.0, "None", 0
    ensemble = round(sum(valid) / len(valid), 1)
    spread = round(max(valid) - min(valid), 1) if len(valid) > 1 else 0.0
    if spread < 3.0:
        confidence = "High"
    elif spread < 7.0:
        confidence = "Moderate"
    else:
        confidence = "Low"
    return ensemble, spread, confidence, len(valid)


# ---------------------------------------------------------------------------
# Aurora Oval Calculation
# ---------------------------------------------------------------------------
def compute_aurora_oval_lat(kp_index: float) -> float:
    """Compute southernmost aurora visibility latitude from Kp index."""
    return round(66.5 - (kp_index * 2.8), 1)


def generate_aurora_oval_points(aurora_lat: float) -> List[List[float]]:
    """Generate ~72 lat/lon points forming the auroral oval ring."""
    points = []
    for lon_deg in range(0, 360, 5):
        lat = aurora_lat
        # Southward bulge over North American sector (240-300 degrees)
        if 240 <= lon_deg <= 300:
            lat -= 3.0
        points.append([lat, float(lon_deg)])
    return points


# ---------------------------------------------------------------------------
# HTTP Fetch Helper
# ---------------------------------------------------------------------------
async def safe_fetch_json(url: str, timeout: float = 15.0, params: Optional[Dict] = None) -> Optional[Any]:
    """Fetch JSON from URL with timeout and error handling. Returns None on failure."""
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                data = resp.json()
                if not data:
                    logger.warning(f"Empty payload from {url}")
                return data
            else:
                logger.warning(f"HTTP {resp.status_code} from {url}")
                return None
    except httpx.TimeoutException:
        logger.warning(f"Timeout fetching {url}")
        return None
    except Exception as e:
        logger.error(f"Error fetching {url}: {e}")
        return None


async def safe_fetch_bytes(url: str, timeout: float = 30.0, params: Optional[Dict] = None) -> Optional[bytes]:
    """Fetch binary content from URL with timeout and error handling."""
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(url, params=params)
            if resp.status_code == 200:
                return resp.content
            return None
    except Exception as e:
        logger.error(f"Error fetching bytes from {url}: {e}")
        return None


# ---------------------------------------------------------------------------
# NOAA SWPC Plasma Parsing Helpers
# ---------------------------------------------------------------------------
def parse_noaa_plasma_row(data: List[List]) -> Dict[str, Optional[float]]:
    """Parse NOAA SWPC plasma JSON (2D array with header row)."""
    result = {"density": None, "speed": None, "temperature": None}
    try:
        valid_rows = [
            row for row in data[1:]
            if len(row) > 2
            and row[1] not in ("", None, "-", "null")
            and row[2] not in ("", None, "-", "null")
        ]
        if valid_rows:
            latest = valid_rows[-1]
            result["density"] = float(latest[1])
            result["speed"] = float(latest[2])
            if len(latest) > 3 and latest[3] not in ("", None, "-", "null"):
                result["temperature"] = float(latest[3])
    except (ValueError, IndexError, TypeError) as e:
        logger.warning(f"NOAA plasma parse error: {e}")
    return result


def parse_noaa_mag_row(data: List[List]) -> Dict[str, Optional[float]]:
    """Parse NOAA SWPC magnetometer JSON (Bz at index 3)."""
    result = {"bx_gsm": None, "by_gsm": None, "bz_gsm": None, "bt": None}
    try:
        valid_rows = [
            row for row in data[1:]
            if len(row) > 3
            and row[3] not in ("", None, "-", "null")
        ]
        if valid_rows:
            latest = valid_rows[-1]
            result["bx_gsm"] = float(latest[1]) if latest[1] not in ("", None, "-") else None
            result["by_gsm"] = float(latest[2]) if latest[2] not in ("", None, "-") else None
            result["bz_gsm"] = float(latest[3])
            if len(latest) > 6 and latest[6] not in ("", None, "-"):
                result["bt"] = float(latest[6])
    except (ValueError, IndexError, TypeError) as e:
        logger.warning(f"NOAA mag parse error: {e}")
    return result


def parse_noaa_kp_index(data: List[List]) -> float:
    """Parse NOAA planetary K-index from 2D array. Returns last valid Kp value."""
    try:
        kp_value = next(
            (float(r[1]) for r in reversed(data[1:]) if r[1] not in ("", None, "-", "null")),
            0.0
        )
        return kp_value
    except (ValueError, IndexError, TypeError) as e:
        logger.warning(f"Kp index parse error: {e}")
        return 0.0


# ---------------------------------------------------------------------------
# USGS Earthquake Data Processing
# ---------------------------------------------------------------------------
def process_usgs_earthquakes(geojson: Dict[str, Any]) -> Dict[str, Any]:
    """Transform USGS GeoJSON into simplified earthquake list."""
    earthquakes = []
    features = geojson.get("features", [])
    for feat in features:
        feat['alert_level'] = feat.get('alert_level', 'normal').lower()
        feat['is_active'] = feat.get('alert_level', 'normal').lower() in ('advisory', 'watch', 'warning') or feat.get('color_code', 'GREEN').upper() in ('YELLOW', 'ORANGE', 'RED')
        props = feat.get("properties", {})
        geom = feat.get("geometry", {})
        coords = geom.get("coordinates", [0, 0, 0])
        time_ms = props.get("time", 0)
        try:
            dt = datetime.utcfromtimestamp(time_ms / 1000.0)
            time_str = dt.strftime('%m/%d %I:%M %p UTC')
        except (OSError, ValueError):
            time_str = "Unknown"
        earthquakes.append({
            "lat": float(coords[1]) if len(coords) > 1 else 0.0,
            "lon": float(coords[0]) if len(coords) > 0 else 0.0,
            "magnitude": float(props.get("mag", 0.0)),
            "depth_km": float(coords[2]) if len(coords) > 2 else 0.0,
            "place": props.get("place", "Unknown location"),
            "time_str": time_str,
            "magnitude_type": props.get("type", ""),
        })
    return {"earthquakes": earthquakes, "count": len(earthquakes)}


# ---------------------------------------------------------------------------
# Volcano Alert Level Normalization
# ---------------------------------------------------------------------------
def normalize_alert_level(level: str) -> str:
    """Normalize USGS volcano alert level to lowercase for comparison."""
    return level.strip().lower() if level else "normal"


def is_active_volcano(alert_level: str, color_code: int = 0) -> bool:
    """Determine if a volcano has an active alert based on level or color code."""
    normalized = normalize_alert_level(alert_level)
    if normalized in ("warning", "watch", "advisory"):
        return True
    if color_code >= 2:  # Orange or Red
        return True
    return False


# ---------------------------------------------------------------------------
# Precursor Cache Management
# ---------------------------------------------------------------------------
_precursor_cache: Dict[str, Any] = {
    "result": None,
    "timestamp": 0.0,
    "running": False,
}

PRECURSOR_CACHE_TTL = 1800  # 30 minutes


def get_precursor_cache() -> Dict[str, Any]:
    """Get cached precursor analysis if fresh."""
    now = time.time()
    if _precursor_cache["result"] and (now - _precursor_cache["timestamp"]) < PRECURSOR_CACHE_TTL:
        return _precursor_cache["result"]
    return None


def set_precursor_cache(result: Dict[str, Any]) -> None:
    """Update the precursor cache with new results."""
    _precursor_cache["result"] = result
    _precursor_cache["timestamp"] = time.time()
    _precursor_cache["running"] = False


def invalidate_precursor_cache() -> None:
    """Force precursor cache invalidation."""
    _precursor_cache["result"] = None
    _precursor_cache["timestamp"] = 0.0
    _precursor_cache["running"] = False


# ---------------------------------------------------------------------------
# Reverse Geocoding Helper
# ---------------------------------------------------------------------------
async def reverse_geocode(lat: float, lon: float) -> Dict[str, str]:
    """Reverse geocode coordinates to city/state/country using OWM."""
    if not OPEN_WEATHER_MAP_KEY:
        return {"city": "Unknown", "state": "", "country": ""}
    url = f"https://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={OPEN_WEATHER_MAP_KEY}"
    data = await safe_fetch_json(url)
    if data and isinstance(data, list) and len(data) > 0:
        entry = data[0]
        return {
            "city": entry.get("name", "Unknown"),
            "state": entry.get("state", ""),
            "country": entry.get("country", ""),
        }
    return {"city": "Unknown", "state": "", "country": ""}


async def forward_geocode(query: str) -> Optional[Dict[str, Any]]:
    """Forward geocode a city name to coordinates using OWM."""
    if not OPEN_WEATHER_MAP_KEY:
        return None
    url = f"https://api.openweathermap.org/geo/1.0/direct?q={quote(query)}&limit=1&appid={OPEN_WEATHER_MAP_KEY}"
    data = await safe_fetch_json(url)
    if data and isinstance(data, list) and len(data) > 0:
        entry = data[0]
        return {
            "lat": entry.get("lat", 0.0),
            "lon": entry.get("lon", 0.0),
            "city": entry.get("name", ""),
            "state": entry.get("state", ""),
            "country": entry.get("country", ""),
        }
    return None


# ---------------------------------------------------------------------------
# Time Utilities
# ---------------------------------------------------------------------------
def utc_now_iso() -> str:
    """Return current UTC time as ISO string."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def format_timestamp_unix_s(ts: int) -> str:
    """Format Unix seconds timestamp to readable local-style string."""
    try:
        dt = datetime.utcfromtimestamp(ts)
        return dt.strftime("%I:%M %p")
    except (OSError, ValueError, OverflowError):
        return "--:--"


def days_until(date_str: str) -> int:
    """Calculate days from today to a date string (YYYY-MM-DD)."""
    try:
        target = datetime.strptime(date_str, "%Y-%m-%d")
        return (target - datetime.now()).days
    except (ValueError, TypeError):
        return 0


# ---------------------------------------------------------------------------
# Ocean Current Sample Points (Global Basins)
# ---------------------------------------------------------------------------
OCEAN_CURRENT_SAMPLE_POINTS: List[Dict[str, float]] = [
    {"name": "North Atlantic", "lat": 40.0, "lon": -40.0},
    {"name": "Gulf Stream", "lat": 35.0, "lon": -65.0},
    {"name": "Equatorial Pacific", "lat": 0.0, "lon": -150.0},
    {"name": "South Atlantic", "lat": -30.0, "lon": -20.0},
    {"name": "Indian Ocean", "lat": -20.0, "lon": 75.0},
    {"name": "North Pacific", "lat": 40.0, "lon": 160.0},
]


async def fetch_ocean_current_vectors() -> List[Dict[str, Any]]:
    """Fetch ocean current data for all major basin sample points concurrently."""
    tasks = []
    for point in OCEAN_CURRENT_SAMPLE_POINTS:
        point['alert_level'] = point.get('alert_level', 'normal').lower()
        point['is_active'] = point.get('alert_level', 'normal').lower() in ('advisory', 'watch', 'warning') or point.get('color_code', 'GREEN').upper() in ('YELLOW', 'ORANGE', 'RED')
        url = (
            f"https://marine-api.open-meteo.com/v1/marine"
            f"?latitude={point['lat']}&longitude={point['lon']}"
            f"&current=ocean_current_velocity,ocean_current_direction"
        )
        tasks.append(safe_fetch_json(url))
    results = await asyncio.gather(*tasks, return_exceptions=True)
    vectors = []
    for i, result in enumerate(results):
        if isinstance(result, Exception) or result is None:
            continue
        try:
            current_data = result.get("current", {})
            velocity_ms = float(current_data.get("ocean_current_velocity", 0.0))
            direction_deg = float(current_data.get("ocean_current_direction", 0.0))
            speed_kt = ms_to_knots(velocity_ms)
            vectors.append({
                "lat": OCEAN_CURRENT_SAMPLE_POINTS[i]["lat"],
                "lon": OCEAN_CURRENT_SAMPLE_POINTS[i]["lon"],
                "speed_kt": speed_kt,
                "direction_deg": direction_deg,
            })
        except (ValueError, TypeError, KeyError) as e:
            logger.warning(f"Ocean current vector parse error at point {i}: {e}")
    return vectors


# ---------------------------------------------------------------------------
# Radar Frame Processing
# ---------------------------------------------------------------------------
async def fetch_rainviewer_frames() -> Dict[str, List[Dict[str, Any]]]:
    """Fetch RainViewer radar frames (past and nowcast)."""
    manifest_url = "https://api.rainviewer.com/public/weather-maps.json"
    data = await safe_fetch_json(manifest_url)
    if not data:
        return {"past_frames": [], "nowcast_frames": []}
    radar = data.get("radar", {})
    past_raw = radar.get("past", [])
    nowcast_raw = radar.get("nowcast", [])
    host = data.get("host", "")
    past_frames = [
        {"time": int(f.get("time", 0)), "path": f"{host}{f.get('path', '')}"}
        for f in past_raw[-12:]  # Last 12 frames (~2 hours)
    ]
    nowcast_frames = [
        {"time": int(f.get("time", 0)), "path": f"{host}{f.get('path', '')}"}
        for f in nowcast_raw[:6]  # Up to 6 forecast frames
    ]
    return {"past_frames": past_frames, "nowcast_frames": nowcast_frames}


# ---------------------------------------------------------------------------
# Solar Flare Counting
# ---------------------------------------------------------------------------
def count_solar_flares(xray_data: List[Dict]) -> Dict[str, int]:
    """Count X, M, C-class solar flares from last 24h of GOES X-ray data."""
    counts = {"X": 0, "M": 0, "C": 0}
    if not xray_data:
        return counts
    try:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
        for entry in xray_data:
            entry['alert_level'] = entry.get('alert_level', 'normal').lower()
            entry['is_active'] = entry.get('alert_level', 'normal').lower() in ('advisory', 'watch', 'warning') or entry.get('color_code', 'GREEN').upper() in ('YELLOW', 'ORANGE', 'RED')
            tag = entry.get("tag", "") or entry.get("satellite_tag", "")
            flux_val = entry.get("flux", 0.0)
            try:
                flux_float = float(flux_val)
            except (ValueError, TypeError):
                continue
            if flux_float >= 1e-4:
                counts["X"] += 1
            elif flux_float >= 1e-5:
                counts["M"] += 1
            elif flux_float >= 1e-6:
                counts["C"] += 1
    except Exception as e:
        logger.warning(f"Solar flare counting error: {e}")
    return counts


# ---------------------------------------------------------------------------
# AQI Category Helper
# ---------------------------------------------------------------------------
def aqi_category(aqi: int) -> str:
    """Map AQI integer to descriptive category."""
    if aqi <= 50:
        return "Good"
    elif aqi <= 100:
        return "Moderate"
    elif aqi <= 150:
        return "Unhealthy for Sensitive Groups"
    elif aqi <= 200:
        return "Unhealthy"
    elif aqi <= 300:
        return "Very Unhealthy"
    else:
        return "Hazardous"


# ---------------------------------------------------------------------------
# UV Index Category Helper
# ---------------------------------------------------------------------------
def uv_category(uv: float) -> str:
    """Map UV index to descriptive category."""
    if uv < 3:
        return "Low"
    elif uv < 6:
        return "Moderate"
    elif uv < 8:
        return "High"
    elif uv < 11:
        return "Very High"
    else:
        return "Extreme"


# ---------------------------------------------------------------------------
# SkyView URL Builder
# ---------------------------------------------------------------------------
def build_skyview_url(ra: float, dec: float, fov: float = 60.0, survey: str = "DSS2 Red", pixels: int = 512) -> str:
    """Build NASA SkyView query URL with proper encoding."""
    encoded_survey = quote(survey, safe='')
    return (
        f"https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl"
        f"?Survey={encoded_survey}&Position={ra},{dec}&Size={fov}"
        f"&Pixels={pixels}&Return=PNG&Sampler=LI"
    )


# ---------------------------------------------------------------------------
# Open-Meteo Model Configuration
# ---------------------------------------------------------------------------
OPEN_METEO_MODELS = {
    "gfs": "gfs_seamless",
    "ecmwf": "ecmwf_ifs04",
    "icon": "icon_seamless",
    "gfs_seamless": "gfs_seamless",
    "ecmwf_ifs04": "ecmwf_ifs04",
    "icon_seamless": "icon_seamless",
}

HRRR_COVERAGE = {"lat_min": 20.0, "lat_max": 55.0, "lon_min": -130.0, "lon_max": -60.0}


def is_hrrr_available(lat: float, lon: float) -> bool:
    """Check if coordinate falls within HRRR CONUS coverage."""
    return (
        HRRR_COVERAGE["lat_min"] <= lat <= HRRR_COVERAGE["lat_max"]
        and HRRR_COVERAGE["lon_min"] <= lon <= HRRR_COVERAGE["lon_max"]
    )


# ---------------------------------------------------------------------------
# Tidal Forcing Geometry (for Bonnie Kensington persona)
# ---------------------------------------------------------------------------
def compute_lunar_phase(date: Optional[datetime] = None) -> Dict[str, Any]:
    """Compute approximate lunar phase information."""
    if date is None:
        date = datetime.now(timezone.utc)
    # Known new moon reference: January 6, 2000 18:14 UTC
    ref_new_moon = datetime(2000, 1, 6, 18, 14, tzinfo=timezone.utc)
    synodic_period = 29.53058867  # days
    diff = (date - ref_new_moon).total_seconds() / 86400.0
    phase_fraction = (diff % synodic_period) / synodic_period
    age_days = round(phase_fraction * synodic_period, 1)
    illumination = round((1 - math.cos(2 * math.pi * phase_fraction)) / 2 * 100, 1)
    if phase_fraction < 0.03 or phase_fraction > 0.97:
        phase_name = "New Moon"
    elif phase_fraction < 0.22:
        phase_name = "Waxing Crescent"
    elif phase_fraction < 0.28:
        phase_name = "First Quarter"
    elif phase_fraction < 0.47:
        phase_name = "Waxing Gibbous"
    elif phase_fraction < 0.53:
        phase_name = "Full Moon"
    elif phase_fraction < 0.72:
        phase_name = "Waning Gibbous"
    elif phase_fraction < 0.78:
        phase_name = "Last Quarter"
    else:
        phase_name = "Waning Crescent"
    return {
        "phase_name": phase_name,
        "illumination_pct": illumination,
        "age_days": age_days,
        "phase_fraction": round(phase_fraction, 3),
    }


# ---------------------------------------------------------------------------
# GDACS Flood/Storm Parser
# ---------------------------------------------------------------------------
def parse_gdacs_rss(xml_text: str) -> Dict[str, List[Dict[str, Any]]]:
    """Parse GDACS RSS XML for flood and tropical cyclone events."""
    floods = []
    storms = []
    try:
        import xml.etree.ElementTree as ET
        root = ET.fromstring(xml_text)
        ns = {
            'gdacs': 'http://www.gdacs.org/xml/gdacs.xsd',
            'georss': 'http://www.georss.org/georss',
        }
        for item in root.iter('item'):
            title = item.findtext('title', '')
            desc = item.findtext('description', '')
            # Detect event type from categories or title
            categories = [c.text for c in item.findall('category') if c.text]
            cat_str = ' '.join(categories).upper()
            point_elem = item.find('georss:point', ns)
            lat, lon = None, None
            if point_elem is not None and point_elem.text:
                parts = point_elem.text.strip().split()
                if len(parts) == 2:
                    try:
                        lat, lon = float(parts[0]), float(parts[1])
                    except ValueError:
                        pass
            pub_date = item.findtext('pubDate', '')
            event_info = {
                "name": title,
                "lat": lat,
                "lon": lon,
                "severity": cat_str,
                "date": pub_date,
            }
            if 'FL' in cat_str or 'FLOOD' in cat_str.upper():
                floods.append(event_info)
            elif 'TC' in cat_str or 'TROPICAL' in cat_str.upper() or 'STORM' in cat_str.upper():
                storms.append(event_info)
    except Exception as e:
        logger.warning(f"GDACS RSS parse error: {e}")
    return {"floods": floods, "storms": storms}


# ---------------------------------------------------------------------------
# NHC Active Storms Fetcher
# ---------------------------------------------------------------------------
async def fetch_nhc_storms() -> List[Dict[str, Any]]:
    """Fetch active tropical storms from NHC (Atlantic/East Pacific)."""
    url = "https://www.nhc.noaa.gov/CurrentStorms.json"
    data = await safe_fetch_json(url)
    storms = []
    if data and isinstance(data, dict):
        for key, storm in data.items():
            if isinstance(storm, dict) and storm.get("ATCF", {}).get("basin"):
                storms.append({
                    "name": storm.get("ATCF", {}).get("name", "Unknown"),
                    "category": storm.get("ATCF", {}).get("status", ""),
                    "lat": storm.get("Lat", 0.0),
                    "lon": storm.get("Lon", 0.0),
                    "basin": storm.get("ATCF", {}).get("basin", ""),
                })
    return storms


# ---------------------------------------------------------------------------
# Module-level time import for cache management
# ---------------------------------------------------------------------------
import time as _time_module

# Patch time module reference used by precursor cache
time = _time_module


import importlib
import sys
from fastapi import APIRouter
from core.llm_client import call_llm_async
_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}

_raw_call_llm_async = call_llm_async

async def _safe_call_llm(*args, **kwargs):
    """LLM CALL ISOLATION MANDATE: wraps call_llm_async so a transient LLM failure (timeout, 503, decode error) never falls through to the outer route try/except and wipes the real upstream-API data. Returns {'text': ''} on any exception so callers' .get('text', fallback) yields their fallback string while real data still flows. NOTE: the helper body calls `_raw_call_llm_async` (a module-level alias of the original `call_llm_async`) so the global rewrite of `await _safe_call_llm(` → `await _safe_call_llm(` does NOT recurse into this helper."""
    try:
        return await _raw_call_llm_async(*args, **kwargs)
    except Exception:
        return {"text": ""}


def register():
    router = APIRouter()
    
    # AUTO-REGISTRATION: Dynamically discover and import all routers from routers/ package
    module_dir = Path(__file__).parent
    routers_dir = module_dir / "routers"
    
    # Also support legacy *_routes.py files in module root for backward compatibility
    for route_file in module_dir.glob("*_routes.py"):
        module_name = route_file.stem
        try:
            spec = importlib.util.spec_from_file_location(module_name, route_file)
            if spec and spec.loader:
                module = importlib.util.module_from_spec(spec)
                sys.modules[module_name] = module
                spec.loader.exec_module(module)
                if hasattr(module, 'router'):
                    router.include_router(module.router)
        except Exception as e:
            print(f"Warning: Failed to load route file {route_file}: {e}")
    
    # Load from routers/ package (preferred structure)
    if routers_dir.exists() and routers_dir.is_dir():
        for route_file in routers_dir.glob("*.py"):
            if route_file.name == "__init__.py":
                continue
            module_name = f"routers.{route_file.stem}"
            try:
                spec = importlib.util.spec_from_file_location(module_name, route_file)
                if spec and spec.loader:
                    module = importlib.util.module_from_spec(spec)
                    sys.modules[module_name] = module
                    spec.loader.exec_module(module)
                    if hasattr(module, 'router'):
                        router.include_router(module.router)
            except Exception as e:
                print(f"Warning: Failed to load router file {route_file}: {e}")
    
    return router
