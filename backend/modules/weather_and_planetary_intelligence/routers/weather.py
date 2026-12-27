# DOMAIN: routers/weather.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/weather/current")
async def weather_current(lat: float, lon: float):
    import os, asyncio, httpx, re
    from datetime import datetime
    from fastapi import HTTPException

    owm_key = os.getenv('OPEN_WEATHER_MAP_KEY', '')
    wapi_key = os.getenv('WEATHER_API', '')
    om_base = os.getenv('OPEN_METEO_SUITE_URL', 'https://api.open-meteo.com/v1/forecast')
    _failed_sources = []

    async def fetch_owm():
        url = f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&exclude=minutely&appid={owm_key}&units=imperial"
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(url)
            return r.json() if r.status_code == 200 else None

    async def fetch_om():
        url = f"{om_base}?latitude={lat}&longitude={lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=1"
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(url)
            return r.json() if r.status_code == 200 else None

    async def fetch_wapi():
        url = f"https://api.weatherapi.com/v1/current.json?key={wapi_key}&q={lat},{lon}"
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(url)
            return r.json() if r.status_code == 200 else None

    async def fetch_geocode():
        url = f"https://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={owm_key}"
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(url)
            return r.json() if r.status_code == 200 else []

    try:
        owm_res, om_res, wapi_res, geo_res = await asyncio.gather(
            fetch_owm(), fetch_om(), fetch_wapi(), fetch_geocode(), return_exceptions=True
        )
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))

    owm_succeeded = not isinstance(owm_res, Exception) and owm_res is not None
    om_succeeded = not isinstance(om_res, Exception) and om_res is not None
    wapi_succeeded = not isinstance(wapi_res, Exception) and wapi_res is not None

    city, state, country = "", "", ""
    if not isinstance(geo_res, Exception) and isinstance(geo_res, list) and len(geo_res) > 0:
        g = geo_res[0]
        city = g.get("name", "")
        country = g.get("country", "")
        state = g.get("state", "")
    else:
        _failed_sources.append("geocode")

    owm_temp = feels_like = wind_speed_mph = wind_gust_mph = humidity = dew_point_f = pressure_val = uvi_val = visibility_mi = 0.0
    wind_deg = 0
    condition_seed = "unknown"
    today_high = today_low = 0.0
    sunrise_str = sunset_str = ""

    if owm_succeeded:
        cur = owm_res.get("current", {})
        owm_temp = round(float(cur.get("temp", 0.0)), 1)
        feels_like = round(float(cur.get("feels_like", owm_temp)), 1)
        wind_speed_mph = round(float((cur.get("wind_speed", 0.0) or 0.0)), 1)
        wind_gust_mph = round(float((cur.get("wind_gust", 0.0) or 0.0) * 2.23694), 1) if cur.get("wind_gust") else None
        wind_deg = int(cur.get("wind_deg", 0) or 0)
        humidity = int(cur.get("humidity", 0) or 0)
        dp_k = float(cur.get("dew_point", 273.15) or 273.15)
        dew_point_f = round((dp_k - 273.15) * 9.0 / 5.0 + 32.0, 1)
        pressure_val = float(cur.get("pressure", 0) or 0)
        uvi_val = float(cur.get("uvi", 0) or 0)
        vis_m = float(cur.get("visibility", 0) or 0)
        visibility_mi = round(vis_m * 0.000621371, 1)
        wlist = cur.get("weather", [])
        condition_seed = wlist[0].get("description", "unknown") if wlist else "unknown"
        daily_list = owm_res.get("daily", [])
        if len(daily_list) > 0:
            d0 = daily_list[0]
            today_high = round(float(d0.get("temp", {}).get("max", 0.0)), 1)
            today_low = round(float(d0.get("temp", {}).get("min", 0.0)), 1)
            sr_ts = d0.get("sunrise", 0)
            ss_ts = d0.get("sunset", 0)
            sunrise_str = datetime.fromtimestamp(sr_ts).strftime('%I:%M %p') if sr_ts else ""
            sunset_str = datetime.fromtimestamp(ss_ts).strftime('%I:%M %p') if ss_ts else ""
    else:
        _failed_sources.append("owm")

    om_temp = om_feels = om_wind = om_wind_dir = om_humidity = None
    if om_succeeded:
        oc = om_res.get("current", {})
        om_temp = round(float(oc.get("temperature_2m", 0.0) or 0.0), 1)
        om_feels = round(float(oc.get("apparent_temperature", 0.0) or 0.0), 1)
        om_wind = round(float(oc.get("wind_speed_10m", 0.0) or 0.0), 1)
        om_wind_dir = int(oc.get("wind_direction_10m", 0) or 0)
        om_humidity = int(oc.get("relative_humidity_2m", 0) or 0)
        od = om_res.get("daily", {})
        tmax_arr = od.get("temperature_2m_max", [])
        tmin_arr = od.get("temperature_2m_min", [])
        sr_arr = od.get("sunrise", [])
        ss_arr = od.get("sunset", [])
        uv_arr = od.get("uv_index_max", [])
        if not today_high and len(tmax_arr) > 0 and tmax_arr[0] is not None:
            today_high = round(float(tmax_arr[0]), 1)
        if not today_low and len(tmin_arr) > 0 and tmin_arr[0] is not None:
            today_low = round(float(tmin_arr[0]), 1)
        if not sunrise_str and len(sr_arr) > 0 and sr_arr[0]:
            sunrise_str = str(sr_arr[0])[-5:] + " (local)"
        if not sunset_str and len(ss_arr) > 0 and ss_arr[0]:
            sunset_str = str(ss_arr[0])[-5:] + " (local)"
        if not uvi_val and len(uv_arr) > 0 and uv_arr[0] is not None:
            uvi_val = round(float(uv_arr[0]), 1)
    else:
        _failed_sources.append("openmeteo")

    wapi_temp = None
    if wapi_succeeded:
        wc = wapi_res.get("current", {})
        wapi_temp = round(float(wc.get("temp_f", 0.0) or 0.0), 1)
    else:
        _failed_sources.append("weatherapi")

    temps = [t for t in [owm_temp if owm_succeeded else None, om_temp, wapi_temp] if t is not None]
    ensemble_temp = round(sum(temps) / len(temps), 1) if temps else 0.0
    spread = round(max(temps) - min(temps), 1) if len(temps) > 1 else 0.0
    confidence = "High" if spread < 3 else "Moderate" if spread < 7 else "Low"

    if not owm_succeeded and om_feels is not None:
        feels_like = om_feels
        wind_speed_mph = om_wind or 0.0
        wind_deg = om_wind_dir or 0
        humidity = om_humidity or 0

    dirs = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"]
    wind_dir_label = dirs[int((wind_deg + 11.25) // 22.5) % 16]
    spd_desc = "light" if wind_speed_mph < 8 else "moderate" if wind_speed_mph < 18 else "strong" if wind_speed_mph < 30 else "severe"

    description = (
        f"{condition_seed.capitalize()} with temperatures at {ensemble_temp} degrees F, "
        f"feeling like {feels_like} degrees F, with {spd_desc} {wind_dir_label} winds at "
        f"{wind_speed_mph} mph and humidity holding at {humidity}%."
    )
    description = re.sub(r'\*\*(.*?)\*\*', r'\1', description)
    description = re.sub(r'^#{1,6}\s+', '', description, flags=re.MULTILINE)

    now_utc = datetime.utcnow()
    current_time_str = now_utc.strftime('%I:%M %p') + " UTC"
    moon_phase_val = None
    if owm_succeeded:
        moon_phase_val = owm_res.get("current", {}).get("moon_phase")

    aqi_val = None
    pollen_tree = pollen_grass = pollen_ragweed = None
    if wapi_succeeded:
        aqi_val = wapi_res.get("current", {}).get("air_quality", {}).get("us-epa-index")
        pol = wapi_res.get("current", {}).get("air_quality", {})
        pollen_tree = pol.get("pollen_tree") if isinstance(pol, dict) else None

    if len(_failed_sources) >= 4:
        raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

    # Returns: {city: str, state: str, country: str, temp: float, feels_like: float, description: str, high: float, low: float, sunrise: str_HH_MM_AM, sunset: str_HH_MM_AM, wind_speed_mph: float, wind_gust_mph: float, wind_deg: int, humidity: int, dew_point: float, pressure: float, uvi: float, visibility: float, confidence: str, model_count: int, spread: float, current_time: str_HH_MM_AM, moon_phase: float, aqi: int, pollen_tree: float, pollen_grass: float, pollen_ragweed: float, owm_api_key: str}
    return {
        "city": city, "state": state, "country": country,
        "temp": ensemble_temp, "feels_like": feels_like,
        "description": description,
        "high": today_high, "low": today_low,
        "sunrise": sunrise_str, "sunset": sunset_str,
        "wind_speed_mph": wind_speed_mph, "wind_gust_mph": wind_gust_mph,
        "wind_deg": wind_deg, "wind_dir_label": wind_dir_label,
        "humidity": humidity, "dew_point": dew_point_f,
        "pressure": pressure_val, "uvi": uvi_val,
        "visibility": visibility_mi,
        "confidence": confidence, "model_count": len(temps), "spread": spread,
        "current_time": current_time_str,
        "moon_phase": moon_phase_val,
        "aqi": aqi_val,
        "pollen_tree": pollen_tree, "pollen_grass": pollen_grass, "pollen_ragweed": pollen_ragweed,
        "owm_api_key": owm_key,
        "status": "ok"
    }

@router.get("/weather/radar")
async def weather_radar(lat: float = 40.7128, lon: float = -74.0060):
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            rv_resp = await client.get("https://api.rainviewer.com/public/weather-maps.json")
            if rv_resp.status_code != 200:
                return {"past_frames": [], "nowcast_frames": [], "owm_api_key": os.getenv("OPEN_WEATHER_MAP_KEY", ""), "status": "error", "message": "RainViewer unavailable"}
            rv_data = rv_resp.json()
            radar = rv_data.get("radar", {})
            past_raw = radar.get("past", [])
            nowcast_raw = radar.get("nowcast", [])
            past_frames = [{"time": int(f["time"]), "path": f["path"]} for f in past_raw[-12:] if f.get("time") and f.get("path")]
            nowcast_frames = [{"time": int(f["time"]), "path": f["path"]} for f in nowcast_raw[:6] if f.get("time") and f.get("path")]
            owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
            cloud_layer_url = ""
            temp_layer_url = ""
            wind_layer_url = ""
            precip_layer_url = ""
            if owm_key:
                cloud_layer_url = f"https://tile.openweathermap.org/map/clouds_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
                temp_layer_url = f"https://tile.openweathermap.org/map/temp_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
                wind_layer_url = f"https://tile.openweathermap.org/map/wind_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
                precip_layer_url = f"https://tile.openweathermap.org/map/precipitation_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
            # Returns: {past_frames: [{time: int_unix_s, path: str}], nowcast_frames: [{time: int_unix_s, path: str}], owm_api_key: str, cloud_layer_url: str, temp_layer_url: str, wind_layer_url: str, precip_layer_url: str, status: str}
            return {"past_frames": past_frames, "nowcast_frames": nowcast_frames, "owm_api_key": owm_key, "cloud_layer_url": cloud_layer_url, "temp_layer_url": temp_layer_url, "wind_layer_url": wind_layer_url, "precip_layer_url": precip_layer_url, "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"past_frames": [], "nowcast_frames": [], "owm_api_key": "", "cloud_layer_url": "", "temp_layer_url": "", "wind_layer_url": "", "precip_layer_url": "", "status": "error", "message": "Service temporarily unavailable"}

@router.get("/weather/radar/layers")
async def weather_radar_layers(lat: float = 40.7128, lon: float = -74.0060):
    try:
        owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        layers = {}
        if owm_key:
            layers["clouds"] = f"https://tile.openweathermap.org/map/clouds_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
            layers["temperature"] = f"https://tile.openweathermap.org/map/temp_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
            layers["wind"] = f"https://tile.openweathermap.org/map/wind_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
            layers["precipitation"] = f"https://tile.openweathermap.org/map/precipitation_new/{{z}}/{{x}}/{{y}}.png?appid={owm_key}"
        base_tiles = {"dark": "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", "light": "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", "satellite": "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"}
        labels_overlay = "https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png"
        # Returns: {layers: {clouds: str, temperature: str, wind: str, precipitation: str}, base_tiles: {dark: str, light: str, satellite: str}, labels_overlay: str, owm_api_key: str}
        return {"layers": layers, "base_tiles": base_tiles, "labels_overlay": labels_overlay, "owm_api_key": owm_key}
    except HTTPException:
        raise
    except Exception:
        return {"layers": {}, "base_tiles": {}, "labels_overlay": "", "owm_api_key": ""}

@router.get("/weather/radar/precipitation_outlook")
async def radar_precipitation_outlook(lat: float = 40.7128, lon: float = -74.0060):
    try:
        om_url = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        url = f"{om_url}?latitude={lat}&longitude={lon}&hourly=precipitation_probability,precipitation&forecast_hours=6&timezone=auto"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url)
            if resp.status_code != 200:
                return {"outlook": [], "status": "error"}
            data = resp.json()
            hourly = data.get("hourly", {})
            times = hourly.get("time", [])
            probs = hourly.get("precipitation_probability", [])
            precip_vals = hourly.get("precipitation", [])
            outlook = []
            for i in range(min(len(times), 6)):
                t_str = times[i] if i < len(times) else ""
                prob_val = (probs[i] or 0.0) if i < len(probs) else 0.0
                precip_val = (precip_vals[i] or 0.0) if i < len(precip_vals) else 0.0
                try:
                    from datetime import datetime as dt_parse
                    parsed = dt_parse.fromisoformat(t_str)
                    label = parsed.strftime("%I:%M %p")
                except Exception:
                    label = t_str
                outlook.append({"hour_label": label, "precip_chance_pct": round(float(prob_val), 1), "precip_mm": round(float(precip_val), 2)})
            # Returns: {outlook: [{hour_label: str_HH_MM_AM, precip_chance_pct: float_0_to_100, precip_mm: float}], status: str}
            return {"outlook": outlook, "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"outlook": [], "status": "error"}

@router.get("/weather/hourly")
async def weather_hourly(lat: float, lon: float):
    import httpx
    import os
    from datetime import datetime

    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
    _failed_sources = []
    items = []

    # --- Source 1: OWM One Call 3.0 ---
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            owm_url = (
                f"https://api.openweathermap.org/data/3.0/onecall"
                f"?lat={lat}&lon={lon}&exclude=minutely,daily&units=imperial&appid={owm_key}"
            )
            owm_res = await client.get(owm_url)
            if owm_res.status_code == 200:
                owm_data = owm_res.json()
                for h in owm_data.get("hourly", [])[:48]:
                    dt = datetime.fromtimestamp(h.get("dt", 0))
                    pop_raw = h.get("pop", 0.0) or 0.0
                    precip_chance = round(float(pop_raw) * 100, 2)
                    temp_val = float(h.get("temp", 0.0) or 0.0)
                    feels_val = float(h.get("feels_like", 0.0) or 0.0)
                    wind_val = float(h.get("wind_speed", 0.0) or 0.0)
                    weather_list = h.get("weather", [{}])
                    desc_seed = weather_list[0].get("description", "conditions") if weather_list else "conditions"
                    description = f"{desc_seed.capitalize()} with temperature at {round(temp_val)} degrees F and {precip_chance}% precipitation chance, winds at {round(wind_val)} mph."
                    items.append({
                        "time": dt.strftime("%I:%M %p"),
                        "temp": round(temp_val, 1),
                        "feels_like": round(feels_val, 1),
                        "description": description,
                        "precip_chance": precip_chance,
                        "wind_speed": round(wind_val, 1),
                        "wind_dir": int(h.get("wind_deg", 0) or 0),
                        "humidity": int(h.get("humidity", 0) or 0),
                        "weather_code": str(weather_list[0].get("id", "")) if weather_list else "",
                    })
            else:
                _failed_sources.append(f"OWM status {owm_res.status_code}")
    except Exception as e:
        _failed_sources.append(f"OWM error: {str(e)[:80]}")

    # --- Source 2: Open-Meteo fallback when OWM returned nothing ---
    if not items:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                om_url = (
                    f"{om_base}?latitude={lat}&longitude={lon}"
                    f"&hourly=temperature_2m,apparent_temperature,"
                    f"precipitation_probability,wind_speed_10m,"
                    f"wind_direction_10m,relative_humidity_2m,weathercode"
                    f"&temperature_unit=fahrenheit&wind_speed_unit=mph"
                    f"&timezone=auto&forecast_days=2"
                )
                om_res = await client.get(om_url)
                if om_res.status_code == 200:
                    oh = om_res.json().get("hourly", {})
                    times = oh.get("time", [])
                    temps = oh.get("temperature_2m", [])
                    feels = oh.get("apparent_temperature", [])
                    pops = oh.get("precipitation_probability", [])
                    winds = oh.get("wind_speed_10m", [])
                    wdirs = oh.get("wind_direction_10m", [])
                    humids = oh.get("relative_humidity_2m", [])
                    codes = oh.get("weathercode", [])
                    for i in range(min(48, len(times))):
                        t_str = times[i] if i < len(times) else ""
                        try:
                            dt = datetime.fromisoformat(t_str)
                            time_label = dt.strftime("%I:%M %p")
                        except Exception:
                            time_label = t_str[-5:] if len(t_str) >= 5 else "--:-- --"
                        temp_v = float((temps[i] if i < len(temps) and temps[i] is not None else 0.0) or 0.0)
                        feels_v = float((feels[i] if i < len(feels) and feels[i] is not None else 0.0) or 0.0)
                        pop_v = float((pops[i] if i < len(pops) and pops[i] is not None else 0.0) or 0.0)
                        wind_v = float((winds[i] if i < len(winds) and winds[i] is not None else 0.0) or 0.0)
                        wdir_v = int((wdirs[i] if i < len(wdirs) and wdirs[i] is not None else 0) or 0)
                        humid_v = int((humids[i] if i < len(humids) and humids[i] is not None else 0) or 0)
                        code_v = int((codes[i] if i < len(codes) and codes[i] is not None else 0) or 0)
                        cond_text = _wmo_code_to_text(code_v)
                        description = (
                            f"{cond_text} with a {round(pop_v)}% chance of precipitation, "
                            f"temperature at {round(temp_v)} degrees F, "
                            f"winds at {round(wind_v)} mph."
                        )
                        items.append({
                            "time": time_label,
                            "temp": round(temp_v, 1),
                            "feels_like": round(feels_v, 1),
                            "description": description,
                            "precip_chance": round(pop_v, 2),
                            "wind_speed": round(wind_v, 1),
                            "wind_dir": wdir_v,
                            "humidity": humid_v,
                            "weather_code": str(code_v),
                        })
                else:
                    _failed_sources.append(f"Open-Meteo status {om_res.status_code}")
        except Exception as e:
            _failed_sources.append(f"Open-Meteo error: {str(e)[:80]}")

    if len(_failed_sources) >= 2:
        from fastapi import HTTPException
        raise HTTPException(status_code=503, detail=f"All hourly sources failed: {_failed_sources}")

    # Returns: {items: [{time: str_HH_MM_AM, temp: float, feels_like: float, description: str, precip_chance: float_0_to_100, wind_speed: float, wind_dir: int, humidity: int, weather_code: str}], count: int}
    return {"items": items, "count": len(items)}


def _wmo_code_to_text(code):
    """Map WMO weather interpretation code to human-readable condition text."""
    mapping = {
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
        71: "Slight snowfall",
        73: "Moderate snowfall",
        75: "Heavy snowfall",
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
    return mapping.get(code, "Mixed conditions")

@router.get("/weather/daily")
async def weather_daily(lat: float, lon: float):
    import os, asyncio, httpx, re
    from datetime import datetime
    from fastapi import HTTPException

    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
    _failed_sources = []
    _total_sources = 2

    owm_days = []
    om_days_raw = []

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"https://api.openweathermap.org/data/3.0/onecall"
                f"?lat={lat}&lon={lon}&exclude=minutely,current,hourly,alerts&appid={owm_key}"
            )
            if r.status_code == 200:
                daily_list = r.json().get("daily", [])[:8]
                for d in daily_list:
                    ts = d.get("dt", 0)
                    day_lbl = datetime.fromtimestamp(ts).strftime("%A, %b %d").replace(" 0", " ")
                    temp_obj = d.get("temp", {})
                    day_temp = round(float((temp_obj.get("max") or 0.0)), 1)
                    night_temp = round(float((temp_obj.get("min") or 0.0)), 1)
                    feels_day = round(float((temp_obj.get("day") or 0.0)), 1)
                    feels_night = round(float((temp_obj.get("night") or 0.0)), 1)
                    cond_main = ""
                    cond_desc = ""
                    wlist = d.get("weather", [{}])
                    if wlist:
                        cond_main = wlist[0].get("main", "")
                        cond_desc = wlist[0].get("description", "")
                    pop_val = round(float(d.get("pop", 0.0)) * 100, 2)
                    precip_amt = round(float(d.get("rain", 0.0) + d.get("snow", 0.0)), 2)
                    wind_spd = round(float((d.get("wind_speed") or 0.0)) * 2.23694, 1)
                    wind_gust = round(float((d.get("gust") or 0.0)) * 2.23694, 1)
                    wind_deg = int(d.get("wind_deg", 0))
                    humidity = int(d.get("humidity", 0))
                    uvi_val = round(float(d.get("uvi", 0.0)), 1)
                    sunrise_ts = int(d.get("sunrise", 0))
                    sunset_ts = int(d.get("sunset", 0))
                    sr_str = datetime.fromtimestamp(sunrise_ts).strftime("%I:%M %p") if sunrise_ts else "--"
                    ss_str = datetime.fromtimestamp(sunset_ts).strftime("%I:%M %p") if sunset_ts else "--"
                    moon_phase = float(d.get("moon_phase", 0.0))
                    wind_dirs = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"]
                    wind_dir_label = wind_dirs[int((wind_deg + 11) / 22) % 16]
                    day_desc = (
                        f"Expect {cond_desc} conditions with a {round(pop_val)}% chance of precipitation, "
                        f"high of {day_temp}F and low of {night_temp}F, winds at {wind_spd} mph from the {wind_dir_label}."
                    )
                    night_desc = (
                        f"Overnight {cond_desc}, temperatures dropping to {night_temp}F, "
                        f"humidity around {humidity}%, winds easing to {round(wind_spd * 0.7, 1)} mph."
                    )
                    owm_days.append({
                        "date": day_lbl, "day_temp": day_temp, "night_temp": night_temp,
                        "feels_day": feels_day, "feels_night": feels_night,
                        "condition": cond_main, "description": day_desc, "night_description": night_desc,
                        "day_precip_pct": pop_val, "night_precip_pct": pop_val,
                        "precip_amount": precip_amt, "day_wind_speed": wind_spd,
                        "night_wind_speed": round(wind_spd * 0.7, 1), "wind_gust": wind_gust,
                        "wind_deg": wind_deg, "wind_dir_label": wind_dir_label,
                        "humidity": humidity, "uvi": uvi_val,
                        "sunrise": sr_str, "sunset": ss_str, "moon_phase": moon_phase,
                        "source": "owm"
                    })
    except Exception as e:
        _failed_sources.append(f"OWM: {str(e)}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r2 = await client.get(
                f"{om_base}?latitude={lat}&longitude={lon}"
                f"&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,"
                f"apparent_temperature_min,precipitation_probability_max,precipitation_sum,"
                f"windspeed_10m_max,winddirection_10m_dominant,uv_index_max,"
                f"sunrise,sunset,relative_humidity_2m_mean,weathercode"
                f"&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=16"
            )
            if r2.status_code == 200:
                dd = r2.json().get("daily", {})
                times = dd.get("time", [])
                t_max = dd.get("temperature_2m_max", [])
                t_min = dd.get("temperature_2m_min", [])
                a_max = dd.get("apparent_temperature_max", [])
                a_min = dd.get("apparent_temperature_min", [])
                p_pop = dd.get("precipitation_probability_max", [])
                p_sum = dd.get("precipitation_sum", [])
                w_spd = dd.get("windspeed_10m_max", [])
                w_dir = dd.get("winddirection_10m_dominant", [])
                uv_i = dd.get("uv_index_max", [])
                sr_arr = dd.get("sunrise", [])
                ss_arr = dd.get("sunset", [])
                hum_arr = dd.get("relative_humidity_2m_mean", [])
                wc_arr = dd.get("weathercode", [])
                wmo_map = {
                    0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",
                    45:"Fog",48:"Depositing rime fog",51:"Light drizzle",53:"Moderate drizzle",
                    55:"Dense drizzle",56:"Light freezing drizzle",57:"Dense freezing drizzle",
                    61:"Slight rain",63:"Moderate rain",65:"Heavy rain",
                    66:"Light freezing rain",67:"Heavy freezing rain",
                    71:"Slight snow",73:"Moderate snow",75:"Heavy snow",
                    77:"Snow grains",80:"Slight rain showers",81:"Moderate rain showers",
                    82:"Violent rain showers",85:"Slight snow showers",86:"Heavy snow showers",
                    95:"Thunderstorm",96:"Thunderstorm with slight hail",99:"Thunderstorm with heavy hail"
                }
                start_idx = len(owm_days)
                for i in range(start_idx, min(len(times), 14)):
                    dt_obj = datetime.fromisoformat(times[i])
                    day_lbl = dt_obj.strftime("%A, %b %d").replace(" 0", " ")
                    hi = round(float((t_max[i] if i < len(t_max) and t_max[i] is not None else 0.0)), 1)
                    lo = round(float((t_min[i] if i < len(t_min) and t_min[i] is not None else 0.0)), 1)
                    fd = round(float((a_max[i] if i < len(a_max) and a_max[i] is not None else 0.0)), 1)
                    fn = round(float((a_min[i] if i < len(a_min) and a_min[i] is not None else 0.0)), 1)
                    pp = round(float((p_pop[i] if i < len(p_pop) and p_pop[i] is not None else 0.0)), 2)
                    pa = round(float((p_sum[i] if i < len(p_sum) and p_sum[i] is not None else 0.0)), 2)
                    ws = round(float((w_spd[i] if i < len(w_spd) and w_spd[i] is not None else 0.0)), 1)
                    wd = int((w_dir[i] if i < len(w_dir) and w_dir[i] is not None else 0))
                    uvv = round(float((uv_i[i] if i < len(uv_i) and uv_i[i] is not None else 0.0)), 1)
                    hm = int((hum_arr[i] if i < len(hum_arr) and hum_arr[i] is not None else 0))
                    wc = int((wc_arr[i] if i < len(wc_arr) and wc_arr[i] is not None else -1))
                    cond_txt = wmo_map.get(wc, "Mixed conditions")
                    wind_dirs = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"]
                    wl = wind_dirs[int((wd + 11) / 22) % 16]
                    sr_s = "--"
                    ss_s = "--"
                    if i < len(sr_arr) and sr_arr[i]:
                        try:
                            sr_s = datetime.fromisoformat(sr_arr[i]).strftime("%I:%M %p")
                        except Exception:
                            pass
                    if i < len(ss_arr) and ss_arr[i]:
                        try:
                            ss_s = datetime.fromisoformat(ss_arr[i]).strftime("%I:%M %p")
                        except Exception:
                            pass
                    day_desc = (
                        f"Expect {cond_txt} conditions with a {round(pp)}% chance of precipitation, "
                        f"high of {hi}F and low of {lo}F, winds at {ws} mph from the {wl}."
                    )
                    night_desc = (
                        f"Overnight {cond_txt}, temperatures dropping to {lo}F, "
                        f"humidity around {hm}%, winds easing to {round(ws * 0.7, 1)} mph."
                    )
                    om_days_raw.append({
                        "date": day_lbl, "day_temp": hi, "night_temp": lo,
                        "feels_day": fd, "feels_night": fn,
                        "condition": cond_txt, "description": day_desc, "night_description": night_desc,
                        "day_precip_pct": pp, "night_precip_pct": pp,
                        "precip_amount": pa, "day_wind_speed": ws,
                        "night_wind_speed": round(ws * 0.7, 1), "wind_gust": 0.0,
                        "wind_deg": wd, "wind_dir_label": wl,
                        "humidity": hm, "uvi": uvv,
                        "sunrise": sr_s, "sunset": ss_s, "moon_phase": 0.0,
                        "source": "openmeteo"
                    })
    except Exception as e:
        _failed_sources.append(f"OpenMeteo: {str(e)}")

    if len(_failed_sources) >= _total_sources:
        raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

    combined = owm_days + om_days_raw
    combined = combined[:14]

    while len(combined) < 14:
        last = combined[-1] if combined else {"date":"--","day_temp":0,"night_temp":0,"feels_day":0,"feels_night":0,"condition":"","description":"Forecast data unavailable for this period.","night_description":"Forecast data unavailable.","day_precip_pct":0,"night_precip_pct":0,"precip_amount":0,"day_wind_speed":0,"night_wind_speed":0,"wind_gust":0,"wind_deg":0,"wind_dir_label":"--","humidity":0,"uvi":0,"sunrise":"--","sunset":"--","moon_phase":0,"source":"none"}
        combined.append(dict(last))

    # Returns: {days: [{date: str_day_mon_date, day_temp: float, night_temp: float, feels_day: float, feels_night: float, condition: str, description: str, night_description: str, day_precip_pct: float_0_to_100, night_precip_pct: float_0_to_100, precip_amount: float, day_wind_speed: float, night_wind_speed: float, wind_gust: float, wind_deg: float, wind_dir_label: str, humidity: float, uvi: float, sunrise: str_HH_MM_AM, sunset: str_HH_MM_AM, moon_phase: float}], count: int}
    return {"days": combined, "count": len(combined)}

@router.get("/weather/alerts")
async def weather_alerts(lat: float, lon: float):
    _failed_sources = []
    owm_key = os.getenv('OPEN_WEATHER_MAP_KEY', '')
    alerts = []

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            url = f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&exclude=minutely,daily&appid={owm_key}&units=imperial"
            res = await client.get(url)
            if res.status_code == 200:
                data = res.json()
                for a in data.get("alerts", []):
                    sender = a.get("sender_name", "")
                    event = a.get("event", "Unknown Hazard")
                    severity = "Severe"
                    ev_lower = event.lower()
                    if any(w in ev_lower for w in ["extreme", "tornado", "hurricane", "tsunami"]):
                        severity = "Extreme"
                    elif any(w in ev_lower for w in ["warning", "severe", "danger"]):
                        severity = "Warning"
                    elif any(w in ev_lower for w in ["watch", "advisory"]):
                        severity = "Watch"
                    start_ts = a.get("start", 0)
                    end_ts = a.get("end", 0)
                    start_str = datetime.fromtimestamp(start_ts).strftime('%I:%M %p') if start_ts else "N/A"
                    end_str = datetime.fromtimestamp(end_ts).strftime('%I:%M %p') if end_ts else "N/A"
                    date_str = datetime.fromtimestamp(start_ts).strftime('%A, %b %d').replace(' 0', ' ') if start_ts else ""
                    desc_raw = a.get("description", "")
                    desc_clean = re.sub(r'\*\*(.*?)\*\*', r'\1', desc_raw)
                    desc_clean = re.sub(r'^#{1,6}\s+', '', desc_clean, flags=re.MULTILINE)
                    desc_words = len(desc_clean.split())
                    if desc_words < 15:
                        desc_clean = f"{event} affecting the area from {start_str} to {end_str}. Residents should monitor conditions closely and follow local guidance."
                    alerts.append({
                        "event": event,
                        "severity": severity,
                        "sender": sender,
                        "start_time": start_str,
                        "end_time": end_str,
                        "date": date_str,
                        "start_ts": int(start_ts),
                        "end_ts": int(end_ts),
                        "description": desc_clean.strip(),
                        "tags": a.get("tags", [])
                    })
            else:
                _failed_sources.append(f"OWM alerts HTTP {res.status_code}")
    except Exception as e:
        _failed_sources.append(f"OWM alerts: {str(e)}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            nws_url = f"https://api.weather.gov/alerts/active?point={lat},{lon}"
            res = await client.get(nws_url, headers={"User-Agent": "NewBeginnings/1.0"})
            if res.status_code == 200:
                nws_data = res.json()
                existing_events = {a["event"].lower() for a in alerts}
                for feat in nws_data.get("features", []):
                    props = feat.get("properties", {})
                    evt = props.get("event", "Unknown")
                    if evt.lower() not in existing_events:
                        sev_raw = props.get("severity", "Unknown")
                        onset_ts = props.get("onset")
                        ends_ts = props.get("ends")
                        onset_str = ""
                        ends_str = ""
                        date_str = ""
                        if onset_ts:
                            try:
                                dt_o = datetime.fromisoformat(onset_ts.replace("Z", "+00:00"))
                                onset_str = dt_o.strftime('%I:%M %p')
                                date_str = dt_o.strftime('%A, %b %d').replace(' 0', ' ')
                            except Exception:
                                pass
                        if ends_ts:
                            try:
                                dt_e = datetime.fromisoformat(ends_ts.replace("Z", "+00:00"))
                                ends_str = dt_e.strftime('%I:%M %p')
                            except Exception:
                                pass
                        headline = props.get("headline", "")
                        desc_raw = props.get("description", headline)
                        desc_clean = re.sub(r'\*\*(.*?)\*\*', r'\1', desc_raw)
                        desc_clean = re.sub(r'^#{1,6}\s+', '', desc_clean, flags=re.MULTILINE)
                        if len(desc_clean.split()) < 15:
                            desc_clean = f"{evt} issued by {props.get('senderName','NWS')}. Area affected: {props.get('areaDesc','your region')}. Expected from {onset_str or 'now'} through {ends_str or 'further notice'}. Follow official guidance."
                        alerts.append({
                            "event": evt,
                            "severity": sev_raw,
                            "sender": props.get("senderName", ""),
                            "start_time": onset_str,
                            "end_time": ends_str,
                            "date": date_str,
                            "start_ts": int(dt_o.timestamp()) if onset_ts and 'dt_o' in dir() else 0,
                            "end_ts": int(dt_e.timestamp()) if ends_ts and 'dt_e' in dir() else 0,
                            "description": desc_clean.strip(),
                            "tags": [props.get("category", "")]
                        })
            else:
                _failed_sources.append(f"NWS alerts HTTP {res.status_code}")
    except Exception as e:
        _failed_sources.append(f"NWS alerts: {str(e)}")

    if len(_failed_sources) >= 2:
        raise HTTPException(status_code=503, detail=f"All alert sources failed: {_failed_sources}")

    severity_order = {"Extreme": 0, "Warning": 1, "Severe": 2, "Watch": 3, "Advisory": 4}
    alerts.sort(key=lambda x: severity_order.get(x.get("severity", ""), 5))

    # Returns: {alerts: [{event: str, severity: str, sender: str, start_time: str_HH_MM_AM, end_time: str_HH_MM_AM, date: str_day_mon_date, start_ts: int, end_ts: int, description: str, tags: list}], count: int, has_active: bool}
    return {"alerts": alerts, "count": len(alerts), "has_active": len(alerts) > 0}

@router.get("/ai/explain")
async def ai_explain_forecast(lat: float, lon: float):
    try:
        persona_path = Path(__file__).parent.parent.parent / 'personas' / 'weather_and_planetary_intelligence' / 'dr_aeris_caldwell.md'
        persona_system = persona_path.read_text(encoding='utf-8') if persona_path.exists() else 'You are Dr. Aeris Caldwell, a senior meteorologist providing plain-English weather briefings.'

        owm_key = os.getenv('OPEN_WEATHER_MAP_KEY', '')
        om_base = os.getenv('OPEN_METEO_SUITE_URL', 'https://api.open-meteo.com/v1/forecast')
        wapi_key = os.getenv('WEATHER_API', '')

        current_data = {}
        hourly_data = []
        daily_data = []
        alerts_summary = ""
        _sources_ok = 0
        _total_sources = 4

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                url = f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&exclude=minutely&appid={owm_key}&units=imperial"
                res = await client.get(url)
                if res.status_code == 200:
                    d = res.json()
                    cur = d.get("current", {})
                    current_data = {
                        "temp": round(float(cur.get("temp", 0)), 1),
                        "feels_like": round(float(cur.get("feels_like", 0)), 1),
                        "humidity": int(cur.get("humidity", 0)),
                        "wind_speed": round(float((cur.get("wind_speed", 0) or 0)) * 2.23694, 1),
                        "wind_deg": int(cur.get("wind_deg", 0)),
                        "condition": cur.get("weather", [{}])[0].get("description", "unknown") if cur.get("weather") else "unknown",
                        "cloud_cover": int(cur.get("cloud_cover", 0)),
                        "visibility_mi": round(float(cur.get("visibility", 0)) * 0.000621371, 1),
                        "uvi": float(cur.get("uvi", 0))
                    }
                    for h in (d.get("hourly", []) or [])[:12]:
                        hourly_data.append({
                            "time": datetime.fromtimestamp(h.get("dt", 0)).strftime('%I:%M %p'),
                            "temp": round(float(h.get("temp", 0)), 1),
                            "precip_chance": round(float(h.get("pop", 0)) * 100, 1)
                        })
                    for day in (d.get("daily", []) or [])[:7]:
                        dt_obj = day.get("dt", 0)
                        temp_day = day.get("temp", {})
                        daily_data.append({
                            "date": datetime.fromtimestamp(dt_obj).strftime('%A, %b %d').replace(' 0', ' '),
                            "high": round(float(temp_day.get("max", 0)), 1),
                            "low": round(float(temp_day.get("min", 0)), 1),
                            "precip_pct": round(float(day.get("pop", 0)) * 100, 1),
                            "condition": day.get("weather", [{}])[0].get("main", "") if day.get("weather") else ""
                        })
                    al = d.get("alerts", [])
                    if al:
                        alerts_summary = "; ".join([a.get("event", "?") for a in al[:5]])
                    _sources_ok += 1
        except Exception:
            pass

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                om_url = f"{om_base}?latitude={lat}&longitude={lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weathercode&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7"
                res = await client.get(om_url)
                if res.status_code == 200:
                    od = res.json()
                    oc = od.get("current", {})
                    if not current_data:
                        current_data = {
                            "temp": round(float(oc.get("temperature_2m", 0) or 0), 1),
                            "feels_like": round(float(oc.get("apparent_temperature", 0) or 0), 1),
                            "humidity": int(oc.get("relative_humidity_2m", 0) or 0),
                            "wind_speed": round(float(oc.get("wind_speed_10m", 0) or 0), 1),
                            "wind_deg": int(oc.get("wind_direction_10m", 0) or 0),
                            "condition": "from model data",
                            "cloud_cover": 0,
                            "visibility_mi": 0,
                            "uvi": 0
                        }
                    dd = od.get("daily", {})
                    times = dd.get("time", [])
                    highs = dd.get("temperature_2m_max", [])
                    lows = dd.get("temperature_2m_min", [])
                    pops = dd.get("precipitation_probability_max", [])
                    if not daily_data and times:
                        for i in range(min(len(times), 7)):
                            try:
                                dt_p = datetime.fromisoformat(times[i])
                                daily_data.append({
                                    "date": dt_p.strftime('%A, %b %d').replace(' 0', ' '),
                                    "high": round(float(highs[i] or 0), 1),
                                    "low": round(float(lows[i] or 0), 1),
                                    "precip_pct": round(float(pops[i] or 0), 1),
                                    "condition": "model forecast"
                                })
                            except Exception:
                                pass
                    _sources_ok += 1
        except Exception:
            pass

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                geo_url = f"https://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={owm_key}"
                res = await client.get(geo_url)
                city_name = ""
                state_name = ""
                country = ""
                if res.status_code == 200:
                    gd = res.json()
                    if gd:
                        city_name = gd[0].get("name", "")
                        state_name = gd[0].get("state", "")
                        country = gd[0].get("country", "")
                loc_str = f"{city_name}, {state_name}" if state_name else f"{city_name}, {country}" if city_name else f"lat={lat}, lon={lon}"
        except Exception:
            loc_str = f"lat={lat}, lon={lon}"

        if wapi_key:
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    wa_url = f"https://api.weatherapi.com/v1/current.json?key={wapi_key}&q={lat},{lon}&unit_group=us"
                    res = await client.get(wa_url)
                    if res.status_code == 200:
                        wd = res.json()
                        cc = wd.get("current", {})
                        current_data["wapi_temp"] = round(float(cc.get("temp_f", 0)), 1)
                        current_data["wapi_condition"] = cc.get("condition", {}).get("text", "")
                        current_data["gust_mph"] = round(float(cc.get("gust_mph", 0)), 1)
                        _sources_ok += 1
            except Exception:
                pass

        if _sources_ok == 0:
            raise HTTPException(status_code=503, detail="All weather sources failed for AI explanation")

        wind_dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
        w_idx = int((current_data.get("wind_deg", 0) + 11.25) / 22.5) % 16
        wind_dir_label = wind_dirs[w_idx]

        data_block = f"""CURRENT CONDITIONS at {loc_str} ({lat}, {lon}):
Temperature: {current_data.get('temp', '--')}F, Feels like: {current_data.get('feels_like', '--')}F
Humidity: {current_data.get('humidity', '--')}%
Wind: {current_data.get('wind_speed', '--')} mph from {wind_dir_label} ({current_data.get('wind_deg', '--')} deg)
Condition: {current_data.get('condition', 'unknown')}
Cloud cover: {current_data.get('cloud_cover', '--')}%
Visibility: {current_data.get('visibility_mi', '--')} miles
UV Index: {current_data.get('uvi', '--')}
Gusts: {current_data.get('gust_mph', 'N/A')} mph
WeatherAPI condition: {current_data.get('wapi_condition', 'N/A')}

HOURLY FORECAST (next 12 hours):
{chr(10).join([f"  {h['time']}: {h['temp']}F, precip {h['precip_chance']}%" for h in hourly_data[:12]])}

7-DAY FORECAST:
{chr(10).join([f"  {d['date']}: High {d['high']}F / Low {d['low']}F, precip {d['precip_pct']}%, {d['condition']}" for d in daily_data[:7]])}

ACTIVE ALERTS: {alerts_summary if alerts_summary else 'None'}

Generate a comprehensive plain-English summary of today's complete forecast. Cover: current conditions, what to expect over the next several hours, the broader weekly trend, any alerts or hazards, clothing/activity recommendations, and overall confidence level. Write naturally as if briefing a friend - no jargon, no bullet points, just clear conversational prose."""

        llm_result = await _safe_call_llm(
            model_name=os.getenv('QWEN_PLUS_MODEL', 'qwen4-max'),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name='Dr. Aeris Caldwell'
        )

        raw_text = llm_result.get('text', '').strip() if isinstance(llm_result, dict) else str(llm_result).strip()
        clean_text = re.sub(r'\*\*(.*?)\*\*', r'\1', raw_text)
        clean_text = re.sub(r'\*(.*?)\*', r'\1', clean_text)
        clean_text = re.sub(r'^#{1,6}\s+', '', clean_text, flags=re.MULTILINE)
        clean_text = re.sub(r'^[-*]\s+', '', clean_text, flags=re.MULTILINE)
        clean_text = re.sub(r'`([^`]*)`', r'\1', clean_text)
        clean_text = clean_text.strip()

        # Returns: {explanation: str, location: str, timestamp: str}
        return {
            "explanation": clean_text,
            "location": loc_str,
            "timestamp": datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "explanation": "Forecast explanation is temporarily unavailable. Please check back shortly.",
            "location": "",
            "timestamp": datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
        }

@router.get("/ailab/models")
async def ailab_models(lat: float, lon: float):
    import os, httpx, asyncio
    from fastapi import HTTPException
    om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
    comparison_points = []
    models_map = {"gfs_seamless": "GFS", "ecmwf_ifs04": "ECMWF", "icon_seamless": "ICON"}
    in_conus = 20 <= lat <= 55 and -130 <= lon <= -60
    if in_conus:
        models_map["hrrr"] = "HRRR"
    tasks = {}
    for model_id in models_map:
        url = f"{om_base}?latitude={lat}&longitude={lon}&hourly=temperature_2m&models={model_id}&temperature_unit=fahrenheit&timezone=auto&forecast_days=1"
        tasks[model_id] = url

    async def fetch_model(model_id, url):
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
                if r.status_code == 200:
                    return model_id, r.json().get("hourly", {}).get("temperature_2m", [])
        except Exception:
            pass
        return model_id, []

    results = await asyncio.gather(*[fetch_model(mid, u) for mid, u in tasks.items()], return_exceptions=True)
    model_data = {}
    for res in results:
        if not isinstance(res, Exception):
            model_data[res[0]] = res[1]

    ref_model = "gfs_seamless"
    ref_temps = model_data.get(ref_model, [])
    hours_count = min(24, len(ref_temps))
    for i in range(hours_count):
        point = {"hour": f"+{i}h"}
        for mid, label in models_map.items():
            arr = model_data.get(mid, [])
            val = arr[i] if i < len(arr) and arr[i] is not None else None
            field = mid.replace("_seamless", "").replace("_ifs04", "") + "_temp"
            point[field] = round(float(val), 1) if val is not None else None
        comparison_points.append(point)

    if not comparison_points:
        raise HTTPException(status_code=503, detail="All model sources failed")
    # Returns: {comparison_points: [{hour: str, gfs_temp: float, ecmwf_temp: float, icon_temp: float, hrrr_temp: float}], location: str}
    return {"comparison_points": comparison_points, "location": f"{lat},{lon}"}

@router.get("/ai/weather/narrative")
async def ai_weather_narrative(lat: float, lon: float):
    import os, httpx, asyncio, re
    from pathlib import Path
    from fastapi import HTTPException

    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
    persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_aeris_caldwell.md"
    persona_system = persona_path.read_text(encoding="utf-8") if persona_path.exists() else "You are Dr. Aeris Caldwell, Chief Meteorologist analyzing multi-model weather data."

    async def fetch_all():
        tasks = []
        if owm_key:
            tasks.append(httpx.AsyncClient(timeout=15.0).get(f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&exclude=minutely&units=imperial&appid={owm_key}"))
        tasks.append(httpx.AsyncClient(timeout=15.0).get(f"{om_base}?latitude={lat}&longitude={lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&forecast_days=3&temperature_unit=fahrenheit&wind_speed_unit=mph"))
        results = await asyncio.gather(*tasks, return_exceptions=True)
        return results

    try:
        results = await fetch_all()
        data_block = f"Location: lat={lat}, lon={lon}\n\n"
        for i, r in enumerate(results):
            if isinstance(r, Exception) or not hasattr(r, "status_code"):
                continue
            if r.status_code == 200:
                j = r.json()
                if "current" in j:
                    cur = j["current"]
                    data_block += f"Source {i+1} Current: {cur}\n"
                if "daily" in j:
                    data_block += f"Source {i+1} Daily: {j['daily']}\n"

        llm_result = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"), prompt=data_block + "\n\nGenerate a comprehensive meteorological analysis. Include current assessment, 72-hour outlook, and confidence level.", system_instruction=persona_system, persona_name="Dr. Aeris Caldwell")
        text = llm_result.get("text", "").strip() if isinstance(llm_result, dict) else str(llm_result).strip()
        text = re.sub(r"\*\*(.*?)\*\*", r"\1", text)
        text = re.sub(r"^#{1,6}\s+", "", text, flags=re.MULTILINE)
        text = re.sub(r"^[-*]\s+", "", text, flags=re.MULTILINE)

        # Returns: {analysis: str, persona: str, timestamp: str}
        from datetime import datetime
        return {"analysis": text, "persona": "Dr. Aeris Caldwell", "timestamp": datetime.utcnow().isoformat() + "Z"}
    except HTTPException:
        raise
    except Exception as e:
        return {"analysis": "Weather analysis temporarily unavailable.", "persona": "Dr. Aeris Caldwell", "timestamp": ""}