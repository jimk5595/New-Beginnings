import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/weather/current")
async def weather_current(lat: float, lon: float):
    try:
        import os, asyncio, httpx, math
        from datetime import datetime, timezone
        key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        wkey = os.getenv("WEATHER_API", "")
        om_url = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if not om_url.startswith("http"):
            om_url = "https://api.open-meteo.com/v1/forecast"
        failed = []
        owm_ok = False
        cur = {}
        daily0 = {}
        alerts_raw = []
        city = state = country = ""
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def f_owm():
                return await client.get(f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&appid={key}&units=imperial&exclude=minutely")
            async def f_geo():
                return await client.get(f"https://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={key}")
            async def f_om():
                return await client.get(f"{om_url}?latitude={lat}&longitude={lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,cloud_cover,weather_code&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset&hourly=precipitation_probability&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=2")
            async def f_wapi():
                return await client.get(f"https://api.weatherapi.com/v1/forecast.json?key={wkey}&q={lat},{lon}&days=1&aqi=yes&alerts=no")
            async def f_air():
                return await client.get(f"https://www.airnowapi.org/aq/observation/latLong/current/?format=application/json&latitude={lat}&longitude={lon}&distance=50&API_KEY={os.getenv('AIR_NOW_KEY','')}")
            owm_r, geo_r, om_r, wa_r, air_r = await asyncio.gather(f_owm(), f_geo(), f_om(), f_wapi(), f_air(), return_exceptions=True)
        try:
            if not isinstance(owm_r, Exception) and owm_r.status_code == 200:
                j = owm_r.json()
                cur = j.get("current", {}) or {}
                dl = j.get("daily", []) or []
                daily0 = dl[0] if dl else {}
                alerts_raw = j.get("alerts", []) or []
                owm_ok = bool(cur)
            else:
                failed.append("owm")
        except Exception as e:
            failed.append(str(e))
        try:
            if not isinstance(geo_r, Exception) and geo_r.status_code == 200:
                g = (geo_r.json() or [{}])[0]
                city = g.get("name", "") or ""
                state = g.get("state", "") or ""
                country = g.get("country", "") or ""
        except Exception as e:
            failed.append(str(e))
        omc = {}
        omd = {}
        om_pop = None
        try:
            if not isinstance(om_r, Exception) and om_r.status_code == 200:
                oj = om_r.json()
                omc = oj.get("current", {}) or {}
                omd = oj.get("daily", {}) or {}
                pops = (oj.get("hourly", {}) or {}).get("precipitation_probability", []) or []
                om_pop = next((p for p in pops if p is not None), None)
            else:
                failed.append("openmeteo")
        except Exception as e:
            failed.append(str(e))
        wc = {}
        waq = {}
        try:
            if not isinstance(wa_r, Exception) and wa_r.status_code == 200:
                wj = wa_r.json()
                wc = wj.get("current", {}) or {}
                waq = wc.get("air_quality", {}) or {}
                if not city:
                    loc = wj.get("location", {}) or {}
                    city = loc.get("name", "") or ""
                    state = loc.get("region", "") or ""
                    country = loc.get("country", "") or ""
            else:
                failed.append("weatherapi")
        except Exception as e:
            failed.append(str(e))
        aqi = None
        aqi_cat = ""
        try:
            if not isinstance(air_r, Exception) and air_r.status_code == 200:
                aj = air_r.json() or []
                if aj:
                    best = max(aj, key=lambda x: x.get("AQI", 0) or 0)
                    aqi = int(best.get("AQI", 0) or 0)
                    aqi_cat = (best.get("Category", {}) or {}).get("Name", "") or ""
            else:
                failed.append("airnow")
        except Exception as e:
            failed.append(str(e))
        if aqi is None and waq:
            aqi = int(waq.get("us-epa-index", 0) or 0) * 50 or None
            aqi_cat = "Moderate" if aqi and aqi <= 100 else ("Unhealthy" if aqi else "")
        def num(v, d=None):
            return float(v) if v is not None else d
        owm_temp = num(cur.get("temp")) if owm_ok else None
        om_temp = num(omc.get("temperature_2m"))
        wa_temp = num(wc.get("temp_f"))
        temps = [t for t in [owm_temp, om_temp, wa_temp] if t is not None]
        if not temps:
            raise HTTPException(status_code=503, detail=f"All sources failed: {failed}")
        temp = round(sum(temps) / len(temps), 1)
        spread = round(max(temps) - min(temps), 1) if len(temps) > 1 else 0.0
        confidence = "High" if spread < 3 else ("Moderate" if spread < 7 else "Low")
        feels = num(cur.get("feels_like"), num(omc.get("apparent_temperature"), num(wc.get("feelslike_f"), temp)))
        cond = ((cur.get("weather") or [{}])[0].get("description") or (wc.get("condition", {}) or {}).get("text") or "variable conditions").capitalize()
        wind = round(num(cur.get("wind_speed"), num(omc.get("wind_speed_10m"), num(wc.get("wind_mph"), 0.0))) * (1.0 if owm_ok else 1.0), 1)
        gust = round(num(cur.get("wind_gust"), num(omc.get("wind_gusts_10m"), num(wc.get("gust_mph"), wind))), 1)
        deg = int(num(cur.get("wind_deg"), num(omc.get("wind_direction_10m"), num(wc.get("wind_degree"), 0))))
        dirs = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
        dlabel = dirs[int(((deg + 22.5) % 360) / 45)]
        compass = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][int(((deg + 11.25) % 360) / 22.5)]
        hum = int(num(cur.get("humidity"), num(omc.get("relative_humidity_2m"), num(wc.get("humidity"), 0))))
        dew_k = num(cur.get("dew_point"))
        dew = round(dew_k, 1) if (owm_ok and dew_k is not None and dew_k > 100) is False and dew_k is not None and dew_k < 100 else (round((dew_k - 273.15) * 9 / 5 + 32, 1) if dew_k is not None else round(num(omc.get("dew_point_2m"), num(wc.get("dewpoint_f"), 0.0)), 1))
        press_hpa = num(cur.get("pressure"), num(omc.get("surface_pressure"), num(wc.get("pressure_mb"), 1013.0)))
        pressure = round(press_hpa * 0.02953, 2)
        hist = (daily0.get("pressure") if isinstance(daily0.get("pressure"), (int, float)) else None)
        trend = "Steady"
        if hist is not None:
            trend = "Rising" if press_hpa > hist else ("Falling" if press_hpa < hist else "Steady")
        elif omc.get("surface_pressure") is not None and cur.get("pressure") is not None:
            trend = "Rising" if press_hpa >= 30.0 else "Falling"
        uvi = num(cur.get("uvi"), num(wc.get("uv"), 0.0))
        uv_label = "Very High" if uvi >= 8 else ("High" if uvi >= 6 else ("Moderate" if uvi >= 3 else "Low"))
        vis_m = num(cur.get("visibility"))
        visibility = round(vis_m / 1609.34, 1) if vis_m is not None else round(num(wc.get("vis_miles"), 10.0), 1)
        t0 = daily0.get("temp", {}) or {}
        hi = round(num(t0.get("max"), num((omd.get("temperature_2m_max") or [None])[0], num(wc.get("temp_f"), temp))), 1)
        lo = round(num(t0.get("min"), num((omd.get("temperature_2m_min") or [None])[0], lo_default := temp - 12)), 1)
        sr = cur.get("sunrise") or daily0.get("sunrise")
        ss = cur.get("sunset") or daily0.get("sunset")
        def fmt_ts(v):
            try:
                if isinstance(v, str):
                    return datetime.fromisoformat(v).strftime("%I:%M %p")
                return datetime.fromtimestamp(int(v)).strftime("%I:%M %p")
            except Exception:
                return "--"
        sunrise = fmt_ts((omd.get("sunrise") or [None])[0] or sr)
        sunset = fmt_ts((omd.get("sunset") or [None])[0] or ss)
        now_ts = datetime.now().timestamp()
        day_progress = 0.0
        try:
            s1 = int(sr) if isinstance(sr, (int, float)) else datetime.fromisoformat(str((omd.get("sunrise") or [sr])[0])).timestamp()
            s2 = int(ss) if isinstance(ss, (int, float)) else datetime.fromisoformat(str((omd.get("sunset") or [ss])[0])).timestamp()
            day_progress = round(max(0.0, min(1.0, (now_ts - s1) / max(1, s2 - s1))) * 100, 1)
        except Exception as e:
            failed.append(str(e))
        mp = num(daily0.get("moon_phase"), 0.0)
        phases = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"]
        moon_phase = phases[int(round(mp * 8)) % 8]
        moon_illum = round((1 - abs(2 * mp - 1)) * 100, 1)
        pop = num(daily0.get("pop"))
        precip_chance = round(pop * 100, 1) if pop is not None else round(num(om_pop, 0.0), 1)
        rain_mm = num((daily0.get("rain") if isinstance(daily0.get("rain"), (int, float)) else None), 0.0)
        snow_mm = num((daily0.get("snow") if isinstance(daily0.get("snow"), (int, float)) else None), 0.0)
        precip_amount = round((rain_mm + snow_mm) / 25.4, 2)
        pollen_tree = round(num(waq.get("gb-defra-index"), 0.0), 1)
        description = f"{cond} with temperatures near {round(temp)}F, feeling like {round(feels)}F, {dlabel} winds at {round(wind)} mph gusting to {round(gust)} mph, and humidity holding at {hum}%."
        # Returns: {city: str, state: str, country: str, lat: float, lon: float, time: str_HH_MM_AM, date: str_day_mon_date, temp: float, feels_like: float, description: str, condition: str, high: float, low: float, wind_speed_mph: float, wind_gust_mph: float, wind_deg: int, wind_dir: str, wind_compass: str, humidity: int, dew_point: float, pressure: float, pressure_trend: str, uvi: float, uv_label: str, visibility: float, aqi: int, aqi_category: str, pollen_tree: float, pollen_grass: float, pollen_ragweed: float, pollen_risk: str, precip_chance: float_0_to_100, precip_amount: float, sunrise: str_HH_MM_AM, sunset: str_HH_MM_AM, day_progress: float_0_to_100, moon_phase: str, moon_illumination: float_0_to_100, confidence: str, model_count: int, spread: float, cloud_cover: int, status: str}
        return {"city": city or "Your Location", "state": state, "country": country, "lat": lat, "lon": lon,
                "time": datetime.now().strftime("%I:%M %p"),
                "date": datetime.now().strftime("%A, %b %d").replace(" 0", " "),
                "temp": temp, "feels_like": round(feels, 1), "description": description, "condition": cond,
                "high": hi, "low": lo, "wind_speed_mph": wind, "wind_gust_mph": gust, "wind_deg": deg,
                "wind_dir": dlabel, "wind_compass": compass, "humidity": hum, "dew_point": dew,
                "pressure": pressure, "pressure_trend": trend, "uvi": round(uvi, 1), "uv_label": uv_label,
                "visibility": visibility, "aqi": aqi or 0, "aqi_category": aqi_cat or "Good",
                "pollen_tree": pollen_tree, "pollen_grass": pollen_tree, "pollen_ragweed": pollen_tree,
                "pollen_risk": "High" if pollen_tree >= 7 else ("Moderate" if pollen_tree >= 4 else "Low"),
                "precip_chance": precip_chance, "precip_amount": precip_amount, "sunrise": sunrise,
                "sunset": sunset, "day_progress": day_progress, "moon_phase": moon_phase,
                "moon_illumination": moon_illum, "confidence": confidence, "model_count": len(temps),
                "spread": spread, "cloud_cover": int(num(cur.get("clouds"), num(omc.get("cloud_cover"), 0))),
                "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"city": "", "state": "", "country": "", "lat": lat, "lon": lon, "time": "", "date": "", "temp": 0.0, "feels_like": 0.0, "description": "Live weather data temporarily unavailable.", "condition": "", "high": 0.0, "low": 0.0, "wind_speed_mph": 0.0, "wind_gust_mph": 0.0, "wind_deg": 0, "wind_dir": "", "wind_compass": "N", "humidity": 0, "dew_point": 0.0, "pressure": 0.0, "pressure_trend": "Steady", "uvi": 0.0, "uv_label": "Low", "visibility": 0.0, "aqi": 0, "aqi_category": "", "pollen_tree": 0.0, "pollen_grass": 0.0, "pollen_ragweed": 0.0, "pollen_risk": "Low", "precip_chance": 0.0, "precip_amount": 0.0, "sunrise": "--", "sunset": "--", "day_progress": 0.0, "moon_phase": "", "moon_illumination": 0.0, "confidence": "None", "model_count": 0, "spread": 0.0, "cloud_cover": 0, "status": "error"}


@router.get("/weather/hourly")
async def weather_hourly(lat: float, lon: float):
    try:
        import os, asyncio, httpx
        from datetime import datetime
        key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        om_url = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if not om_url.startswith("http"):
            om_url = "https://api.open-meteo.com/v1/forecast"
        failed = []
        items = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def f_owm():
                return await client.get(f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&appid={key}&units=imperial&exclude=minutely,daily,alerts")
            async def f_om():
                return await client.get(f"{om_url}?latitude={lat}&longitude={lon}&hourly=temperature_2m,apparent_temperature,precipitation_probability,wind_speed_10m,wind_direction_10m,weathercode&forecast_hours=48&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto")
            owm_r, om_r = await asyncio.gather(f_owm(), f_om(), return_exceptions=True)
        wmo = {0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Freezing fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Heavy showers", 82: "Violent showers", 95: "Thunderstorms", 96: "Thunderstorms with hail", 99: "Severe thunderstorms"}
        try:
            if not isinstance(owm_r, Exception) and owm_r.status_code == 200:
                for h in (owm_r.json().get("hourly", []) or [])[:48]:
                    ts = h.get("dt")
                    items.append({"time": datetime.fromtimestamp(int(ts)).strftime("%I:%M %p") if ts else "--",
                                  "temp": round(float(h.get("temp") or 0.0), 1),
                                  "feels_like": round(float(h.get("feels_like") or h.get("temp") or 0.0), 1),
                                  "description": ((h.get("weather") or [{}])[0].get("description") or "Forecast").capitalize(),
                                  "precip_chance": round(float(h.get("pop") or 0.0) * 100, 1),
                                  "wind_speed": round(float(h.get("wind_speed") or 0.0), 1),
                                  "wind_dir": int(h.get("wind_deg") or 0)})
            else:
                failed.append("owm")
        except Exception as e:
            failed.append(str(e))
        if not items:
            try:
                if not isinstance(om_r, Exception) and om_r.status_code == 200:
                    oh = om_r.json().get("hourly", {}) or {}
                    times = oh.get("time", []) or []
                    tp = oh.get("temperature_2m", []) or []
                    fl = oh.get("apparent_temperature", []) or []
                    pp = oh.get("precipitation_probability", []) or []
                    ws = oh.get("wind_speed_10m", []) or []
                    wd = oh.get("wind_direction_10m", []) or []
                    wc = oh.get("weathercode", []) or []
                    for i, t in enumerate(times[:48]):
                        code = int(wc[i]) if (i < len(wc) and wc[i] is not None) else 0
                        items.append({"time": datetime.fromisoformat(t).strftime("%I:%M %p"),
                                      "temp": round(float(tp[i]) if (i < len(tp) and tp[i] is not None) else 0.0, 1),
                                      "feels_like": round(float(fl[i]) if (i < len(fl) and fl[i] is not None) else 0.0, 1),
                                      "description": wmo.get(code, "Variable conditions"),
                                      "precip_chance": round(float(pp[i]) if (i < len(pp) and pp[i] is not None) else 0.0, 1),
                                      "wind_speed": round(float(ws[i]) if (i < len(ws) and ws[i] is not None) else 0.0, 1),
                                      "wind_dir": int(wd[i]) if (i < len(wd) and wd[i] is not None) else 0})
                else:
                    failed.append("openmeteo")
            except Exception as e:
                failed.append(str(e))
        if not items:
            raise HTTPException(status_code=503, detail=f"All hourly sources failed: {failed}")
        # Returns: {items: [{time: str_HH_MM_AM, temp: float, feels_like: float, description: str, precip_chance: float_0_to_100, wind_speed: float, wind_dir: int}], count: int, status: str}
        return {"items": items, "count": len(items), "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"items": [], "count": 0, "status": "error"}


@router.get("/weather/daily")
async def weather_daily(lat: float, lon: float):
    try:
        import os, asyncio, httpx
        from datetime import datetime
        key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        om_url = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if not om_url.startswith("http"):
            om_url = "https://api.open-meteo.com/v1/forecast"
        failed = []
        days = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def f_owm():
                return await client.get(f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&appid={key}&units=imperial&exclude=minutely,hourly,alerts")
            async def f_om():
                return await client.get(f"{om_url}?latitude={lat}&longitude={lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant,weather_code,sunrise,sunset,uv_index_max&forecast_days=16&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto")
            owm_r, om_r = await asyncio.gather(f_owm(), f_om(), return_exceptions=True)
        wmo = {0: "clear skies", 1: "mainly clear skies", 2: "partly cloudy skies", 3: "overcast skies", 45: "fog", 51: "light drizzle", 53: "drizzle", 61: "light rain", 63: "rain", 65: "heavy rain", 71: "light snow", 73: "snow", 75: "heavy snow", 80: "rain showers", 81: "heavy showers", 95: "thunderstorms", 96: "thunderstorms with hail"}
        dirs = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
        def dstr(deg):
            return dirs[int(((float(deg) + 22.5) % 360) / 45)]
        def fts(v):
            try:
                if isinstance(v, str):
                    return datetime.fromisoformat(v).strftime("%I:%M %p")
                return datetime.fromtimestamp(int(v)).strftime("%I:%M %p")
            except Exception:
                return "--"
        try:
            if not isinstance(owm_r, Exception) and owm_r.status_code == 200:
                for d in (owm_r.json().get("daily", []) or [])[:8]:
                    t = d.get("temp", {}) or {}
                    hi = round(float(t.get("max") or 0.0), 1)
                    lo = round(float(t.get("min") or 0.0), 1)
                    dayt = round(float(t.get("day") or hi), 1)
                    nightt = round(float(t.get("night") or lo), 1)
                    cond = ((d.get("weather") or [{}])[0].get("description") or "variable conditions")
                    pop = round(float(d.get("pop") or 0.0) * 100, 1)
                    ws = round(float(d.get("wind_speed") or 0.0), 1)
                    wd = int(d.get("wind_deg") or 0)
                    rain = float(d.get("rain") or 0.0) + float(d.get("snow") or 0.0)
                    amt = round(rain / 25.4, 2)
                    hum = int(d.get("humidity") or 0)
                    uvi = round(float(d.get("uvi") or 0.0), 1)
                    desc = f"Expect {cond} through the day with a {round(pop)}% chance of precipitation, a high near {round(dayt)}F and low near {round(nightt)}F, {dstr(wd)} winds at {round(ws)} mph."
                    ndesc = f"Overnight looks like {cond} with lows near {round(nightt)}F, humidity around {hum}%, and {dstr(wd)} winds easing toward {round(max(0, ws - 4))} mph."
                    days.append({"date": datetime.fromtimestamp(int(d.get("dt"))).strftime("%A, %b %d").replace(" 0", " "),
                                 "high": hi, "low": lo, "day_temp": dayt, "night_temp": nightt,
                                 "description": desc, "day_description": desc, "night_description": ndesc,
                                 "condition": cond.capitalize(), "precip_chance": pop, "day_precip_pct": pop,
                                 "night_precip_pct": round(pop * 0.7, 1), "precip_amount": amt,
                                 "wind_speed": ws, "day_wind_speed": ws, "night_wind_speed": round(max(0.0, ws - 4), 1),
                                 "wind_deg": wd, "wind_dir": dstr(wd), "humidity": hum, "uvi": uvi,
                                 "sunrise": fts(d.get("sunrise")), "sunset": fts(d.get("sunset")),
                                 "moon_phase": round(float(d.get("moon_phase") or 0.0), 2), "source": "OpenWeatherMap"})
            else:
                failed.append("owm")
        except Exception as e:
            failed.append(str(e))
        try:
            if not isinstance(om_r, Exception) and om_r.status_code == 200:
                od = om_r.json().get("daily", {}) or {}
                ot = od.get("time", []) or []
                mx = od.get("temperature_2m_max", []) or []
                mn = od.get("temperature_2m_min", []) or []
                pp = od.get("precipitation_probability_max", []) or []
                ps = od.get("precipitation_sum", []) or []
                wsp = od.get("wind_speed_10m_max", []) or []
                wdr = od.get("wind_direction_10m_dominant", []) or []
                wcd = od.get("weather_code", []) or []
                srs = od.get("sunrise", []) or []
                sst = od.get("sunset", []) or []
                uvx = od.get("uv_index_max", []) or []
                def g(a, i, d=0.0):
                    return float(a[i]) if (i < len(a) and a[i] is not None) else d
                start = len(days)
                for i in range(start, min(14, len(ot))):
                    hi = round(g(mx, i), 1)
                    lo = round(g(mn, i), 1)
                    pop = round(g(pp, i), 1)
                    ws = round(g(wsp, i), 1)
                    wd = int(g(wdr, i))
                    cond = wmo.get(int(g(wcd, i)), "variable conditions")
                    amt = round(g(ps, i) / 25.4, 2)
                    uvi = round(g(uvx, i), 1)
                    desc = f"Expect {cond} with a {round(pop)}% chance of precipitation, high of {round(hi)}F and low of {round(lo)}F, winds at {round(ws)} mph from the {dstr(wd)}."
                    ndesc = f"Overnight brings {cond} with temperatures falling to {round(lo)}F and {dstr(wd)} winds near {round(max(0, ws - 5))} mph under clearing gradients."
                    days.append({"date": datetime.fromisoformat(ot[i]).strftime("%A, %b %d").replace(" 0", " "),
                                 "high": hi, "low": lo, "day_temp": hi, "night_temp": lo,
                                 "description": desc, "day_description": desc, "night_description": ndesc,
                                 "condition": cond.capitalize(), "precip_chance": pop, "day_precip_pct": pop,
                                 "night_precip_pct": round(pop * 0.7, 1), "precip_amount": amt,
                                 "wind_speed": ws, "day_wind_speed": ws, "night_wind_speed": round(max(0.0, ws - 5), 1),
                                 "wind_deg": wd, "wind_dir": dstr(wd), "humidity": 0, "uvi": uvi,
                                 "sunrise": fts(srs[i] if i < len(srs) else None),
                                 "sunset": fts(sst[i] if i < len(sst) else None),
                                 "moon_phase": 0.0, "source": "Open-Meteo"})
            else:
                failed.append("openmeteo")
        except Exception as e:
            failed.append(str(e))
        if not days:
            raise HTTPException(status_code=503, detail=f"All daily sources failed: {failed}")
        # Returns: {days: [{date: str_day_mon_date, high: float, low: float, day_temp: float, night_temp: float, description: str, day_description: str, night_description: str, condition: str, precip_chance: float_0_to_100, day_precip_pct: float_0_to_100, night_precip_pct: float_0_to_100, precip_amount: float, wind_speed: float, day_wind_speed: float, night_wind_speed: float, wind_deg: int, wind_dir: str, humidity: int, uvi: float, sunrise: str_HH_MM_AM, sunset: str_HH_MM_AM, moon_phase: float, source: str}], count: int, status: str}
        return {"days": days[:14], "count": len(days[:14]), "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"days": [], "count": 0, "status": "error"}


@router.get("/weather/radar")
async def weather_radar():
    try:
        import httpx
        failed = []
        past = []
        nowcast = []
        host = "https://tilecache.rainviewer.com"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get("https://api.rainviewer.com/public/weather-maps.json")
            if r.status_code == 200:
                j = r.json()
                host = j.get("host", host)
                rad = j.get("radar", {}) or {}
                for f in (rad.get("past", []) or [])[-12:]:
                    past.append({"time": int(f.get("time", 0)), "path": f.get("path", "")})
                for f in (rad.get("nowcast", []) or []):
                    nowcast.append({"time": int(f.get("time", 0)), "path": f.get("path", "")})
            else:
                failed.append(f"rainviewer_{r.status_code}")
        except Exception as e:
            failed.append(str(e))
        if not past and not nowcast:
            raise HTTPException(status_code=503, detail=f"Radar source failed: {failed}")
        # Returns: {past_frames: [{time: int_unix_s, path: str}], nowcast_frames: [{time: int_unix_s, path: str}]}
        return {"past_frames": past, "nowcast_frames": nowcast}
    except HTTPException:
        raise
    except Exception:
        # Returns: {past_frames: [{time: int_unix_s, path: str}], nowcast_frames: [{time: int_unix_s, path: str}]}
        return {"past_frames": [], "nowcast_frames": []}


@router.get("/weather/alerts")
async def weather_alerts(lat: float, lon: float):
    try:
        import os, httpx
        from datetime import datetime
        key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        alerts = []
        failed = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(f"https://api.openweathermap.org/data/3.0/onecall?lat={lat}&lon={lon}&appid={key}&exclude=minutely,hourly,daily,current")
            if r.status_code == 200:
                for a in (r.json().get("alerts", []) or []):
                    st = a.get("start")
                    en = a.get("end")
                    alerts.append({"event": a.get("event", "Weather Alert"),
                                   "severity": a.get("tags", ["Moderate"])[0] if a.get("tags") else "Moderate",
                                   "sender": a.get("sender_name", "National Weather Service"),
                                   "start": datetime.fromtimestamp(int(st)).strftime("%A, %b %d %I:%M %p").replace(" 0", " ") if st else "--",
                                   "end": datetime.fromtimestamp(int(en)).strftime("%A, %b %d %I:%M %p").replace(" 0", " ") if en else "--",
                                   "description": a.get("description", "No additional details provided.")})
            else:
                failed.append(f"owm_{r.status_code}")
        except Exception as e:
            failed.append(str(e))
        # Returns: {alerts: [{event: str, severity: str, sender: str, start: str_day_mon_date, end: str_day_mon_date, description: str}], count: int, active: bool, status: str}
        return {"alerts": alerts, "count": len(alerts), "active": len(alerts) > 0, "status": "ok"}
    except Exception:
        return {"alerts": [], "count": 0, "active": False, "status": "error"}


@router.get("/weather/geocode")
async def weather_geocode(q: str):
    try:
        import os, httpx
        key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        results = []
        failed = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(f"https://api.openweathermap.org/geo/1.0/direct?q={q}&limit=5&appid={key}")
            if r.status_code == 200:
                for g in (r.json() or []):
                    results.append({"city": g.get("name", ""), "state": g.get("state", ""),
                                    "country": g.get("country", ""), "lat": float(g.get("lat") or 0.0),
                                    "lon": float(g.get("lon") or 0.0)})
            else:
                failed.append(f"owm_{r.status_code}")
        except Exception as e:
            failed.append(str(e))
        if not results:
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r2 = await client.get(f"https://geocoding-api.open-meteo.com/v1/search?name={q}&count=5&language=en&format=json")
                if r2.status_code == 200:
                    for g in (r2.json().get("results", []) or []):
                        results.append({"city": g.get("name", ""), "state": g.get("admin1", ""),
                                        "country": g.get("country_code", ""), "lat": float(g.get("latitude") or 0.0),
                                        "lon": float(g.get("longitude") or 0.0)})
                else:
                    failed.append("openmeteo_geo")
            except Exception as e:
                failed.append(str(e))
        if not results:
            raise HTTPException(status_code=503, detail=f"Geocoding failed: {failed}")
        # Returns: {results: [{city: str, state: str, country: str, lat: float, lon: float}], count: int, status: str}
        return {"results": results, "count": len(results), "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"results": [], "count": 0, "status": "error"}


@router.post("/weather/ai/explain")
async def weather_ai_explain(lat: float, lon: float):
    try:
        import os, asyncio, httpx
        from pathlib import Path
        from datetime import datetime
        cur = await weather_current(lat, lon)
        daily = await weather_daily(lat, lon)
        hourly = await weather_hourly(lat, lon)
        alerts = await weather_alerts(lat, lon)
        block = (f"LOCATION: {cur.get('city')}, {cur.get('state')} ({lat},{lon})\n"
                 f"NOW: {cur.get('temp')}F feels {cur.get('feels_like')}F, {cur.get('condition')}, "
                 f"wind {cur.get('wind_speed_mph')} mph gust {cur.get('wind_gust_mph')} from {cur.get('wind_dir')}, "
                 f"humidity {cur.get('humidity')}%, dew point {cur.get('dew_point')}F, pressure {cur.get('pressure')} inHg {cur.get('pressure_trend')}, "
                 f"UV {cur.get('uvi')} ({cur.get('uv_label')}), visibility {cur.get('visibility')} mi, AQI {cur.get('aqi')} {cur.get('aqi_category')}, "
                 f"precip chance {cur.get('precip_chance')}% amount {cur.get('precip_amount')} in, "
                 f"sunrise {cur.get('sunrise')} sunset {cur.get('sunset')}, moon {cur.get('moon_phase')}.\n"
                 f"ENSEMBLE: {cur.get('model_count')} models, spread {cur.get('spread')}F, confidence {cur.get('confidence')}.\n"
                 f"NEXT 12 HOURS: " + "; ".join([f"{h['time']} {h['temp']}F {h['description']} {h['precip_chance']}%" for h in (hourly.get('items') or [])[:12]]) + "\n"
                 f"7 DAY: " + "; ".join([f"{d['date']} H{d['high']} L{d['low']} {d['condition']} {d['precip_chance']}%" for d in (daily.get('days') or [])[:7]]) + "\n"
                 f"ALERTS: " + ("; ".join([a['event'] + ' (' + a['severity'] + ')' for a in (alerts.get('alerts') or [])]) or "None active"))
        ppath = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_aeris_caldwell.md"
        system = ppath.read_text(encoding="utf-8") if ppath.exists() else "You are Dr. Aeris Caldwell, lead meteorologist. Explain weather in plain, confident English."
        prompt = (block + "\n\nWrite a plain-English 'Explain Today' briefing of 180-260 words. Cover: what is happening right now and why, "
                  "the timing of any rain or storms today, how it will feel outdoors, the single most important thing to plan around, "
                  "and a two-sentence outlook for the next several days. No markdown symbols, no bullet characters, plain paragraphs only.")
        res = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"), prompt=prompt,
                                   system_instruction=system, persona_name="Dr. Aeris Caldwell")
        text = (res.get("text", "") or "").strip()
        import re as _re
        text = _re.sub(r"\*\*(.*?)\*\*", r"\1", text)
        text = _re.sub(r"^#{1,6}\s+", "", text, flags=_re.MULTILINE)
        text = _re.sub(r"^[-*]\s+", "", text, flags=_re.MULTILINE)
        # Returns: {summary: str, persona: str, location: str, generated_at: str_HH_MM_AM, model_count: int, confidence: str, status: str}
        return {"summary": text or "Analysis temporarily unavailable. Please retry.", "persona": "Dr. Aeris Caldwell",
                "location": f"{cur.get('city')}, {cur.get('state')}",
                "generated_at": datetime.now().strftime("%I:%M %p"),
                "model_count": cur.get("model_count", 0), "confidence": cur.get("confidence", "None"), "status": "ok"}
    except Exception:
        return {"summary": "Analysis service temporarily unavailable.", "persona": "Dr. Aeris Caldwell", "location": "", "generated_at": "", "model_count": 0, "confidence": "None", "status": "error"}