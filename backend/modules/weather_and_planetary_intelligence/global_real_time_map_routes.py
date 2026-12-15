import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/map/layers")
async def map_layers():
    try:
        import os, httpx, asyncio
        owm = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        firms = os.getenv("NASA_FIRMS", "")
        swpc = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if not swpc.startswith("http"):
            swpc = "https://services.swpc.noaa.gov"
        failed = []
        radar_host = None
        kp = None
        async with httpx.AsyncClient(timeout=15.0) as client:
            try:
                r = await client.get("https://api.rainviewer.com/public/weather-maps.json")
                if r.status_code == 200:
                    radar_host = r.json().get("host")
                else:
                    failed.append("rainviewer")
            except Exception as e:
                failed.append(str(e))
            try:
                r = await client.get(f"{swpc}/products/noaa-planetary-k-index.json")
                d = r.json()
                kp = float(next((row[1] for row in reversed(d[1:]) if row[1] not in ("", None, "-")), 0.0))
            except Exception as e:
                failed.append(str(e))
        aurora_lat = round(66.5 - ((kp or 0.0) * 2.8), 1)
        # Returns: {owm_api_key: str, radar_host: str, firms_available: bool, aurora_oval_lat: float, layers: [{id: str, group: str, label: str, kind: str, url: str}], status: str}
        return {
            "owm_api_key": owm,
            "radar_host": radar_host or "https://tilecache.rainviewer.com",
            "firms_available": bool(firms),
            "aurora_oval_lat": aurora_lat,
            "layers": [
                {"id": "radar", "group": "Weather", "label": "Live Radar", "kind": "raster", "url": f"{radar_host or 'https://tilecache.rainviewer.com'}/v2/radar/nowcast_0/256/{{z}}/{{x}}/{{y}}/2/1_1.png"},
                {"id": "clouds", "group": "Weather", "label": "Cloud Cover", "kind": "tile", "url": "https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png"},
                {"id": "temp", "group": "Weather", "label": "Temperature Gradient", "kind": "tile", "url": "https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png"},
                {"id": "wind", "group": "Weather", "label": "Wind Speed / Direction", "kind": "tile", "url": "https://tile.openweathermap.org/map/wind_new/{z}/{x}/{y}.png"},
                {"id": "precip", "group": "Weather", "label": "Precipitation Intensity", "kind": "tile", "url": "https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png"},
                {"id": "sst", "group": "Ocean", "label": "Sea Surface Temperature", "kind": "tile", "url": "https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png"},
            ],
            "status": "ok" if len(failed) < 2 else "degraded",
        }
    except Exception:
        return {"owm_api_key": "", "radar_host": "https://tilecache.rainviewer.com", "firms_available": False, "aurora_oval_lat": 66.5, "layers": [], "status": "error"}


@router.get("/weather/radar")
async def weather_radar():
    try:
        import httpx
        past, nowcast = [], []
        host = "https://tilecache.rainviewer.com"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get("https://api.rainviewer.com/public/weather-maps.json")
                if r.status_code == 200:
                    j = r.json()
                    host = j.get("host", host)
                    rad = j.get("radar", {}) or {}
                    for f in (rad.get("past") or [])[-13:]:
                        past.append({"time": int(f.get("time", 0)), "path": f.get("path", "")})
                    for f in (rad.get("nowcast") or []):
                        nowcast.append({"time": int(f.get("time", 0)), "path": f.get("path", "")})
        except Exception:
            past, nowcast = [], []
        # Returns: {past_frames: [{time: int_unix_s, path: str}], nowcast_frames: [{time: int_unix_s, path: str}]}
        return {"past_frames": past, "nowcast_frames": nowcast}
    except Exception:
        return {"past_frames": [], "nowcast_frames": []}


@router.get("/weather/wind")
async def weather_wind():
    try:
        import httpx, asyncio, os
        base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in base:
            base = "https://api.open-meteo.com/v1/forecast"
        pts = [(40, -40), (35, -65), (0, -150), (-30, -20), (-20, 75), (40, 160), (51, 0), (-34, 151), (35, 139), (19, -99)]
        out = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def one(la, lo):
                try:
                    u = f"{base}?latitude={la}&longitude={lo}&current=wind_speed_10m,wind_direction_10m,temperature_2m&wind_speed_unit=mph&temperature_unit=fahrenheit"
                    r = await client.get(u)
                    if r.status_code != 200:
                        return None
                    c = r.json().get("current", {}) or {}
                    sp = c.get("wind_speed_10m")
                    di = c.get("wind_direction_10m")
                    tp = c.get("temperature_2m")
                    if sp is None or di is None:
                        return None
                    return {"lat": la, "lon": lo, "speed_mph": round(float(sp), 1), "direction_deg": round(float(di), 1), "temp_f": round(float(tp), 1) if tp is not None else None}
                except Exception:
                    return None
            res = await asyncio.gather(*[one(a, b) for a, b in pts])
            out = [x for x in res if x]
        # Returns: {vectors: [{lat: float, lon: float, speed_mph: float, direction_deg: float, temp_f: float}], count: int}
        return {"vectors": out, "count": len(out)}
    except Exception:
        return {"vectors": [], "count": 0}


@router.get("/earth/fires")
async def earth_fires():
    try:
        import os, httpx, csv, io
        key = os.getenv("NASA_FIRMS", "") or os.getenv("NASA_API", "")
        fires = []
        err = ""
        if key:
            try:
                url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/VIIRS_SNPP_NRT/world/1"
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(url)
                    if r.status_code == 200:
                        rd = csv.DictReader(io.StringIO(r.text))
                        for i, row in enumerate(rd):
                            if i >= 900:
                                break
                            try:
                                fires.append({
                                    "lat": float(row.get("latitude") or 0),
                                    "lon": float(row.get("longitude") or 0),
                                    "brightness": float(row.get("bright_ti4") or row.get("brightness") or 0),
                                    "frp": float(row.get("frp") or 0),
                                    "confidence": str(row.get("confidence") or ""),
                                    "acq_date": str(row.get("acq_date") or ""),
                                    "daynight": str(row.get("daynight") or ""),
                                })
                            except Exception:
                                continue
                    else:
                        err = f"firms_http_{r.status_code}"
            except Exception as e:
                err = str(e)
        else:
            err = "no_firms_key"
        # Returns: {fires: [{lat: float, lon: float, brightness: float, frp: float, confidence: str, acq_date: str, daynight: str}], count: int, message: str}
        return {"fires": fires, "count": len(fires), "message": err}
    except Exception:
        return {"fires": [], "count": 0, "message": "Service temporarily unavailable"}


@router.get("/earth/surface")
async def earth_surface():
    try:
        import httpx, asyncio, os
        base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in base:
            base = "https://api.open-meteo.com/v1/forecast"
        pts = [(60, -100), (45, 10), (30, 80), (-10, 25), (-25, 135), (0, -60), (55, 90), (20, -10)]
        out = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def one(la, lo):
                try:
                    u = (f"{base}?latitude={la}&longitude={lo}"
                         "&current=temperature_2m,soil_moisture_0_to_1cm,soil_temperature_0cm,snowfall,cloud_cover"
                         "&temperature_unit=fahrenheit")
                    r = await client.get(u)
                    if r.status_code != 200:
                        return None
                    c = r.json().get("current", {}) or {}
                    g = lambda k: (float(c[k]) if c.get(k) is not None else None)
                    return {"lat": la, "lon": lo, "surface_temp_f": g("temperature_2m"), "soil_moisture": g("soil_moisture_0_to_1cm"), "soil_temp_f": g("soil_temperature_0cm"), "snowfall_cm": g("snowfall"), "cloud_cover_pct": g("cloud_cover")}
                except Exception:
                    return None
            res = await asyncio.gather(*[one(a, b) for a, b in pts])
            out = [x for x in res if x]
        # Returns: {points: [{lat: float, lon: float, surface_temp_f: float, soil_moisture: float, soil_temp_f: float, snowfall_cm: float, cloud_cover_pct: float}], count: int}
        return {"points": out, "count": len(out)}
    except Exception:
        return {"points": [], "count": 0}


@router.get("/ocean/current")
async def ocean_current(lat: float = 40.0, lon: float = -40.0):
    try:
        import httpx, asyncio, os
        marine = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")
        if "marine-api.open-meteo.com" not in marine:
            marine = "https://marine-api.open-meteo.com/v1/marine"
        pts = [(40, -40), (35, -65), (0, -150), (-30, -20), (-20, 75), (40, 160)]
        vectors, cur, daily = [], {}, []
        failed = []
        compass = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def vec(la, lo):
                try:
                    u = f"{marine}?latitude={la}&longitude={lo}&current=ocean_current_velocity,ocean_current_direction"
                    r = await client.get(u)
                    if r.status_code != 200:
                        return None
                    c = r.json().get("current", {}) or {}
                    v, d = c.get("ocean_current_velocity"), c.get("ocean_current_direction")
                    if v is None or d is None:
                        return None
                    return {"lat": la, "lon": lo, "speed_kt": round(float(v) * 1.944, 2), "direction_deg": round(float(d), 1)}
                except Exception:
                    return None
            async def local():
                try:
                    u = (f"{marine}?latitude={lat}&longitude={lon}"
                         "&current=wave_height,wave_period,swell_wave_height,swell_wave_direction,ocean_current_velocity,ocean_current_direction,sea_surface_temperature"
                         "&daily=wave_height_max,wave_period_max&forecast_days=7&timezone=auto")
                    r = await client.get(u)
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            vr, lj = await asyncio.gather(asyncio.gather(*[vec(a, b) for a, b in pts]), local())
            vectors = [x for x in vr if x]
            if not vectors:
                failed.append("current_vectors")
            if lj:
                c = lj.get("current", {}) or {}
                gv = lambda k: (float(c[k]) if c.get(k) is not None else None)
                sd = gv("swell_wave_direction")
                cur = {
                    "wave_height_ft": round((gv("wave_height") or 0.0) * 3.28084, 2),
                    "wave_period_s": gv("wave_period"),
                    "swell_height_ft": round((gv("swell_wave_height") or 0.0) * 3.28084, 2),
                    "swell_direction_deg": sd,
                    "swell_direction_label": compass[int(((sd or 0) + 11.25) // 22.5) % 16],
                    "sea_surface_temp_f": round((gv("sea_surface_temperature") or 0.0) * 9 / 5 + 32, 1) if gv("sea_surface_temperature") is not None else None,
                    "current_speed_kt": round((gv("ocean_current_velocity") or 0.0) * 1.944, 2),
                    "current_direction_deg": gv("ocean_current_direction"),
                }
                dd = lj.get("daily", {}) or {}
                times = dd.get("time") or []
                wh = dd.get("wave_height_max") or []
                wp = dd.get("wave_period_max") or []
                for i, t in enumerate(times[:7]):
                    hv = wh[i] if (i < len(wh) and wh[i] is not None) else 0.0
                    pv = wp[i] if (i < len(wp) and wp[i] is not None) else 0.0
                    daily.append({"date": str(t), "wave_height_ft": round(float(hv) * 3.28084, 2), "wave_period_s": round(float(pv), 1)})
            else:
                failed.append("marine_local")
        # Returns: {current_vectors: [{lat: float, lon: float, speed_kt: float, direction_deg: float}], wave_height_ft: float, wave_period_s: float, swell_height_ft: float, swell_direction_deg: float, swell_direction_label: str, sea_surface_temp_f: float, current_speed_kt: float, current_direction_deg: float, daily_forecast: [{date: str, wave_height_ft: float, wave_period_s: float}], owm_api_key: str, status: str}
        return {
            "current_vectors": vectors,
            "wave_height_ft": cur.get("wave_height_ft", 0.0),
            "wave_period_s": cur.get("wave_period_s"),
            "swell_height_ft": cur.get("swell_height_ft", 0.0),
            "swell_direction_deg": cur.get("swell_direction_deg"),
            "swell_direction_label": cur.get("swell_direction_label", "--"),
            "sea_surface_temp_f": cur.get("sea_surface_temp_f"),
            "current_speed_kt": cur.get("current_speed_kt", 0.0),
            "current_direction_deg": cur.get("current_direction_deg"),
            "daily_forecast": daily,
            "owm_api_key": os.getenv("OPEN_WEATHER_MAP_KEY", ""),
            "status": "ok" if len(failed) < 2 else "degraded",
        }
    except Exception:
        return {"current_vectors": [], "wave_height_ft": 0.0, "wave_period_s": None, "swell_height_ft": 0.0, "swell_direction_deg": None, "swell_direction_label": "--", "sea_surface_temp_f": None, "current_speed_kt": 0.0, "current_direction_deg": None, "daily_forecast": [], "owm_api_key": "", "status": "error"}


@router.get("/hazards/")
async def hazards_summary():
    try:
        import httpx, asyncio, os, re
        from datetime import datetime
        import xml.etree.ElementTree as ET
        eq_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "earthquake.usgs.gov" not in eq_url:
            eq_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        vol_url = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")
        if "volcanoes.usgs.gov" not in vol_url:
            vol_url = "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes"
        quakes, volcanoes, floods, storms = [], [], [], []
        failed = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def get_eq():
                try:
                    r = await client.get(eq_url)
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            async def get_vol():
                try:
                    r = await client.get(vol_url)
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            async def get_gdacs():
                try:
                    r = await client.get("https://www.gdacs.org/xml/rss.xml")
                    return r.text if r.status_code == 200 else None
                except Exception:
                    return None
            async def get_nhc():
                try:
                    r = await client.get("https://www.nhc.noaa.gov/CurrentStorms.json")
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            ej, vj, gx, nj = await asyncio.gather(get_eq(), get_vol(), get_gdacs(), get_nhc())
        if ej:
            for f in (ej.get("features") or []):
                try:
                    p = f.get("properties", {}) or {}
                    co = (f.get("geometry", {}) or {}).get("coordinates") or [0, 0, 0]
                    ts = p.get("time")
                    quakes.append({
                        "lat": float(co[1]), "lon": float(co[0]),
                        "magnitude": float(p.get("mag") or 0.0),
                        "depth_km": round(float(co[2] or 0.0), 1),
                        "place": str(p.get("place") or "Unknown region"),
                        "time_str": datetime.utcfromtimestamp(float(ts) / 1000.0).strftime("%m/%d %I:%M %p UTC") if ts else "",
                        "url": str(p.get("url") or ""),
                    })
                except Exception:
                    continue
        else:
            failed.append("usgs_eq")
        if isinstance(vj, list):
            for v in vj:
                try:
                    lvl = str(v.get("alert_level") or "Normal").lower()
                    if lvl in ("normal", "background", ""):
                        continue
                    volcanoes.append({
                        "name": str(v.get("vName") or v.get("name") or "Volcano"),
                        "lat": float(v.get("latitude") or 0), "lon": float(v.get("longitude") or 0),
                        "alert_level": lvl,
                        "color_code": str(v.get("color_code") or "").lower(),
                        "region": str(v.get("subregion") or v.get("region") or ""),
                    })
                except Exception:
                    continue
        else:
            failed.append("usgs_vol")
        if gx:
            try:
                root = ET.fromstring(gx)
                ns = {"gdacs": "http://www.gdacs.org", "georss": "http://www.georss.org/georss"}
                for it in root.iter("item"):
                    et = it.find("gdacs:eventtype", ns)
                    typ = (et.text or "").strip() if et is not None else ""
                    title = it.findtext("title") or ""
                    pt = it.find("georss:point", ns)
                    la = it.find("gdacs:latitude", ns)
                    lo = it.find("gdacs:longitude", ns)
                    lat = lon = None
                    if pt is not None and pt.text:
                        parts = pt.text.split()
                        if len(parts) >= 2:
                            lat, lon = float(parts[0]), float(parts[1])
                    elif la is not None and lo is not None:
                        lat, lon = float(la.text or 0), float(lo.text or 0)
                    if lat is None or lon is None:
                        continue
                    sev = it.find("gdacs:alertlevel", ns)
                    sev_txt = (sev.text or "Green") if sev is not None else "Green"
                    dt = it.findtext("pubDate") or ""
                    rec = {"lat": lat, "lon": lon, "name": title, "severity": sev_txt, "date": dt}
                    if typ == "FL":
                        floods.append(rec)
                    elif typ == "TC":
                        storms.append(rec)
            except Exception as e:
                failed.append(str(e))
        else:
            failed.append("gdacs")
        if nj:
            try:
                for s in (nj.get("activeStorms") or []):
                    la, lo = s.get("latitude"), s.get("longitude")
                    if la is None or lo is None:
                        continue
                    storms.append({"lat": float(la), "lon": float(lo), "name": str(s.get("name") or "Cyclone"), "severity": str(s.get("classification") or "TC"), "date": str(s.get("lastUpdate") or "")})
            except Exception as e:
                failed.append(str(e))
        else:
            failed.append("nhc")
        # Returns: {earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str, url: str}], earthquake_count: int, volcanoes: [{name: str, lat: float, lon: float, alert_level: str, color_code: str, region: str}], volcano_count: int, floods: [{lat: float, lon: float, name: str, severity: str, date: str}], flood_count: int, storms: [{lat: float, lon: float, name: str, severity: str, date: str}], storm_count: int, status: str}
        return {
            "earthquakes": quakes, "earthquake_count": len(quakes),
            "volcanoes": volcanoes, "volcano_count": len(volcanoes),
            "floods": floods, "flood_count": len(floods),
            "storms": storms, "storm_count": len(storms),
            "status": "ok" if len(failed) < 4 else "degraded",
        }
    except Exception:
        return {"earthquakes": [], "earthquake_count": 0, "volcanoes": [], "volcano_count": 0, "floods": [], "flood_count": 0, "storms": [], "storm_count": 0, "status": "error"}


@router.get("/space/current")
async def space_current():
    try:
        import httpx, asyncio, os
        swpc = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if not swpc.startswith("http"):
            swpc = "https://services.swpc.noaa.gov"
        swpc = swpc.rstrip("/")
        kp = None; speed = None; density = None; bz = None; flux = None
        flares = {"X": 0, "M": 0, "C": 0}
        failed = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def g(path):
                try:
                    r = await client.get(f"{swpc}{path}")
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            kj, pj, mj, xj, fj = await asyncio.gather(
                g("/products/noaa-planetary-k-index.json"),
                g("/products/solar-wind/plasma-7-day.json"),
                g("/products/solar-wind/mag-7-day.json"),
                g("/json/goes/primary/xrays-1-day.json"),
                g("/json/f107_cm_flux.json"),
            )
        if isinstance(kj, list) and len(kj) > 1:
            try:
                kp = float(next((r[1] for r in reversed(kj[1:]) if r[1] not in ("", None, "-")), 0.0))
            except Exception:
                failed.append("kp_parse")
        else:
            failed.append("kp")
        if isinstance(pj, list) and len(pj) > 1:
            try:
                rows = [r for r in pj[1:] if len(r) > 2 and r[2] not in ("", None, "-", "null")]
                if rows:
                    speed = float(rows[-1][2])
                    drows = [r for r in pj[1:] if len(r) > 1 and r[1] not in ("", None, "-", "null")]
                    density = float(drows[-1][1]) if drows else None
                else:
                    failed.append("plasma_empty")
            except Exception:
                failed.append("plasma_parse")
        else:
            failed.append("plasma")
        if isinstance(mj, list) and len(mj) > 1:
            try:
                rows = [r for r in mj[1:] if len(r) > 3 and r[3] not in ("", None, "-", "null")]
                bz = float(rows[-1][3]) if rows else None
            except Exception:
                failed.append("mag_parse")
        else:
            failed.append("mag")
        if isinstance(xj, list):
            try:
                peak = {}
                for row in xj:
                    if not isinstance(row, dict):
                        continue
                    f = row.get("flux")
                    sat = str(row.get("satellite") or "")
                    if f is None:
                        continue
                    f = float(f)
                    if f <= 0:
                        continue
                    cls = "X" if f >= 1e-4 else "M" if f >= 1e-5 else "C" if f >= 1e-6 else "A"
                    if cls == "A":
                        continue
                    if f > peak.get(cls, 0.0):
                        peak[cls] = f
                for c in ("X", "M", "C"):
                    flares[c] = 1 if peak.get(c) else 0
            except Exception:
                failed.append("xrays_parse")
        else:
            failed.append("xrays")
        if isinstance(fj, list) and fj:
            try:
                last = fj[-1]
                flux = float(last.get("flux") or 0.0)
            except Exception:
                failed.append("flux_parse")
        else:
            failed.append("flux")
        aurora_lat = round(66.5 - ((kp or 0.0) * 2.8), 1)
        oval = []
        for lon_deg in range(0, 360, 5):
            shift = -3.0 if 240 <= lon_deg <= 300 else 0.0
            oval.append({"lat": round(aurora_lat + shift, 2), "lon": float(lon_deg - 180)})
        # Returns: {kp_index: float, solar_wind_speed_km_s: float, plasma_density: float, imf_bz_nt: float, radio_flux_sfu: float, solar_flares_24h: {X: int, M: int, C: int}, aurora_oval_lat: float, aurora_oval: [{lat: float, lon: float}], status: str}
        return {
            "kp_index": kp, "solar_wind_speed_km_s": speed, "plasma_density": density,
            "imf_bz_nt": bz, "radio_flux_sfu": flux, "solar_flares_24h": flares,
            "aurora_oval_lat": aurora_lat, "aurora_oval": oval,
            "status": "ok" if len(failed) < 5 else "degraded",
        }
    except Exception:
        return {"kp_index": None, "solar_wind_speed_km_s": None, "plasma_density": None, "imf_bz_nt": None, "radio_flux_sfu": None, "solar_flares_24h": {"X": 0, "M": 0, "C": 0}, "aurora_oval_lat": 66.5, "aurora_oval": [], "status": "error"}


@router.get("/space/iss")
async def space_iss():
    try:
        import httpx
        from datetime import datetime
        pos = None
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get("https://api.wheretheiss.at/v1/satellites/25544")
                if r.status_code == 200:
                    j = r.json()
                    ts = j.get("timestamp")
                    pos = {
                        "lat": float(j.get("latitude") or 0.0),
                        "lon": float(j.get("longitude") or 0.0),
                        "altitude_km": round(float(j.get("altitude") or 0.0), 1),
                        "velocity_km_h": round(float(j.get("velocity") or 0.0), 1),
                        "visibility": str(j.get("visibility") or ""),
                        "time_str": datetime.utcfromtimestamp(float(ts)).strftime("%I:%M %p UTC") if ts else "",
                    }
        except Exception:
            pos = None
        if pos is None:
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get("http://api.open-notify.org/iss-now.json")
                    if r.status_code == 200:
                        j = r.json()
                        p = j.get("iss_position", {}) or {}
                        ts = j.get("timestamp")
                        pos = {"lat": float(p.get("latitude") or 0.0), "lon": float(p.get("longitude") or 0.0), "altitude_km": 420.0, "velocity_km_h": 27600.0, "visibility": "unknown", "time_str": datetime.utcfromtimestamp(float(ts)).strftime("%I:%M %p UTC") if ts else ""}
            except Exception:
                pos = None
        # Returns: {lat: float, lon: float, altitude_km: float, velocity_km_h: float, visibility: str, time_str: str_HH_MM_AM, status: str}
        if pos:
            pos["status"] = "ok"
            return pos
        return {"lat": 0.0, "lon": 0.0, "altitude_km": 0.0, "velocity_km_h": 0.0, "visibility": "", "time_str": "", "status": "error"}
    except Exception:
        return {"lat": 0.0, "lon": 0.0, "altitude_km": 0.0, "velocity_km_h": 0.0, "visibility": "", "time_str": "", "status": "error"}


@router.get("/map/event_detail")
async def map_event_detail(lat: float, lon: float, kind: str = "weather"):
    try:
        import httpx, asyncio, os
        om = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in om:
            om = "https://api.open-meteo.com/v1/forecast"
        marine = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")
        if "marine-api.open-meteo.com" not in marine:
            marine = "https://marine-api.open-meteo.com/v1/marine"
        wx = None; sea = None; city = ""
        failed = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            async def get_wx():
                try:
                    u = (f"{om}?latitude={lat}&longitude={lon}"
                         "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation,cloud_cover,pressure_msl"
                         "&temperature_unit=fahrenheit&wind_speed_unit=mph")
                    r = await client.get(u)
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            async def get_sea():
                try:
                    u = f"{marine}?latitude={lat}&longitude={lon}&current=wave_height,wave_period,sea_surface_temperature,ocean_current_velocity"
                    r = await client.get(u)
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            async def get_geo():
                try:
                    k = os.getenv("OPEN_WEATHER_MAP_KEY", "")
                    if not k:
                        return None
                    r = await client.get(f"https://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={k}")
                    return r.json() if r.status_code == 200 else None
                except Exception:
                    return None
            wj, sj, gj = await asyncio.gather(get_wx(), get_sea(), get_geo())
        if wj:
            c = wj.get("current", {}) or {}
            gv = lambda k: (float(c[k]) if c.get(k) is not None else None)
            wx = {"temp_f": gv("temperature_2m"), "humidity_pct": gv("relative_humidity_2m"), "wind_mph": gv("wind_speed_10m"), "wind_deg": gv("wind_direction_10m"), "precip_mm": gv("precipitation"), "cloud_pct": gv("cloud_cover"), "pressure_hpa": gv("pressure_msl")}
        else:
            failed.append("openmeteo")
        if sj:
            c = sj.get("current", {}) or {}
            gv2 = lambda k: (float(c[k]) if c.get(k) is not None else None)
            sst = gv2("sea_surface_temperature")
            sea = {"wave_height_ft": round((gv2("wave_height") or 0.0) * 3.28084, 2), "wave_period_s": gv2("wave_period"), "sst_f": round(sst * 9 / 5 + 32, 1) if sst is not None else None, "current_kt": round((gv2("ocean_current_velocity") or 0.0) * 1.944, 2)}
        else:
            failed.append("marine")
        if isinstance(gj, list) and gj:
            g0 = gj[0]
            city = ", ".join([str(g0.get("name") or ""), str(g0.get("state") or g0.get("country") or "")]).strip(", ")
        else:
            failed.append("geocode")
        summary = f"Conditions at {round(lat, 2)}, {round(lon, 2)}: " + (f"{wx['temp_f']}F, winds {wx['wind_mph']} mph." if wx else "atmospheric feed unavailable.")
        # Returns: {lat: float, lon: float, kind: str, location_name: str, weather: {temp_f: float, humidity_pct: float, wind_mph: float, wind_deg: float, precip_mm: float, cloud_pct: float, pressure_hpa: float}, ocean: {wave_height_ft: float, wave_period_s: float, sst_f: float, current_kt: float}, summary: str, status: str}
        return {"lat": lat, "lon": lon, "kind": kind, "location_name": city, "weather": wx, "ocean": sea, "summary": summary, "status": "ok" if len(failed) < 3 else "degraded"}
    except Exception:
        return {"lat": lat, "lon": lon, "kind": kind, "location_name": "", "weather": None, "ocean": None, "summary": "", "status": "error"}

@router.get("/map/events")
async def map_events():
    try:
        import os, asyncio, httpx, json, math
        from datetime import datetime, timezone
        _failed = []
        quakes, fires, storms = [], [], []

        async def fetch_quakes():
            url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
            if "earthquake.usgs.gov" not in url or ".geojson" not in url:
                url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
                return r.json() if r.status_code == 200 else {}

        async def fetch_fires():
            key = os.getenv("NASA_FIRMS", "")
            if not key:
                return {}
            url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/VIIRS_SNPP_NRT/world/1"
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
                return {"csv": r.text} if r.status_code == 200 else {}

        async def fetch_storms():
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as c:
                r = await c.get("https://www.nhc.noaa.gov/CurrentStorms.json")
                return r.json() if r.status_code == 200 else {}

        qres, fres, sres = await asyncio.gather(fetch_quakes(), fetch_fires(), fetch_storms(), return_exceptions=True)

        if isinstance(qres, Exception):
            _failed.append(f"usgs:{qres}")
        else:
            for f in (qres.get("features") or [])[:400]:
                p = f.get("properties") or {}
                g = f.get("geometry") or {}
                co = g.get("coordinates") or [0, 0, 0]
                lon = float(co[0] or 0); lat = float(co[1] or 0)
                depth = float(co[2] or 0) if len(co) > 2 else 0.0
                mag = float(p.get("mag") or 0)
                tms = p.get("time")
                tstr = ""
                if tms:
                    tstr = datetime.utcfromtimestamp(float(tms) / 1000.0).strftime("%m/%d %I:%M %p UTC")
                if mag >= 7: impact = "Severe shaking expected across a wide region; structural damage likely near the epicenter and tsunami potential if offshore."
                elif mag >= 6: impact = "Strong shaking capable of damaging poorly built structures within roughly 100 km of the epicenter."
                elif mag >= 5: impact = "Moderate shaking felt widely; light damage possible to vulnerable buildings close to the epicenter."
                elif mag >= 4: impact = "Light shaking felt by many people nearby; damage is unlikely."
                else: impact = "Minor event, generally felt only very close to the epicenter with no expected damage."
                if depth < 30: impact += " Shallow depth amplifies surface shaking intensity."
                elif depth > 100: impact += " Deep focus reduces surface shaking but widens the felt area."
                quakes.append({"id": f.get("id", ""), "lat": lat, "lon": lon, "magnitude": round(mag, 1), "depth_km": round(depth, 1), "place": p.get("place") or "Unknown location", "time_str": tstr, "tsunami_flag": int(p.get("tsunami") or 0), "felt_reports": int(p.get("felt") or 0), "alert_level": (p.get("alert") or "none"), "impact_assessment": impact})

        if isinstance(fres, Exception):
            _failed.append(f"firms:{fres}")
        elif fres.get("csv"):
            lines = fres["csv"].strip().split("\n")
            hdr = [h.strip() for h in lines[0].split(",")] if lines else []
            idx = {k: hdr.index(k) for k in ("latitude", "longitude", "bright_ti4", "acq_date", "acq_time", "confidence", "frp", "daynight") if k in hdr}
            seen = set()
            for ln in lines[1:]:
                parts = ln.split(",")
                if len(parts) < len(hdr): continue
                try:
                    lat = float(parts[idx["latitude"]]); lon = float(parts[idx["longitude"]])
                except Exception:
                    continue
                cell = (round(lat, 1), round(lon, 1))
                if cell in seen: continue
                seen.add(cell)
                frp = float(parts[idx["frp"]]) if "frp" in idx and parts[idx["frp"]] not in ("", "null") else 0.0
                conf = parts[idx["confidence"]] if "confidence" in idx else "n"
                size_acres = round(frp * 12.5, 1)
                if frp > 200: threat = "Extreme - large active fire front with rapid spread potential; evacuations may be warranted nearby."
                elif frp > 50: threat = "High - significant heat signature indicating an established fire with active spread."
                elif frp > 10: threat = "Moderate - established hotspot, likely a contained or slow-moving burn."
                else: threat = "Low - small hotspot, possibly agricultural burning or a flare."
                containment = "Uncontained - active satellite detection within the last 24 hours" if frp > 10 else "Likely smoldering or controlled - low radiative power"
                ad = parts[idx["acq_date"]] if "acq_date" in idx else ""
                at = parts[idx["acq_time"]] if "acq_time" in idx else "0000"
                at = at.zfill(4)
                fires.append({"id": f"fire_{lat}_{lon}", "lat": lat, "lon": lon, "brightness_k": float(parts[idx["bright_ti4"]]) if "bright_ti4" in idx and parts[idx["bright_ti4"]] not in ("", "null") else None, "frp_mw": round(frp, 1), "estimated_size_acres": size_acres, "containment": containment, "threat_level": threat, "confidence": conf, "detected_date": ad, "detected_time_utc": f"{at[:2]}:{at[2:]} UTC", "day_night": parts[idx["daynight"]] if "daynight" in idx else ""})
                if len(fires) >= 300: break

        if isinstance(sres, Exception):
            _failed.append(f"nhc:{sres}")
        else:
            for s in (sres.get("activeStorms") or []):
                try:
                    lat = float(s.get("lat") or 0); lon = float(s.get("lon") or 0)
                except Exception:
                    lat, lon = 0.0, 0.0
                vmax = float(s.get("vmax") or 0)
                mslp = float(s.get("mslp") or 0) if s.get("mslp") not in (None, "", "N/A") else None
                if vmax >= 137: cat = "Category 5 hurricane"
                elif vmax >= 113: cat = "Category 4 hurricane"
                elif vmax >= 96: cat = "Category 3 hurricane"
                elif vmax >= 83: cat = "Category 2 hurricane"
                elif vmax >= 64: cat = "Category 1 hurricane"
                elif vmax >= 34: cat = "Tropical storm"
                else: cat = "Tropical depression"
                movement = s.get("movement") or {}
                mdir = movement.get("dir") if isinstance(movement, dict) else None
                mspd = movement.get("speed") if isinstance(movement, dict) else None
                track_txt = f"Moving {mdir} degrees at {mspd} mph." if mdir is not None else "Movement data pending from the forecast center."
                zone = s.get("headline") or f"Impact zone extends roughly 200 miles from the center; tropical-storm-force winds reach well beyond the eye."
                storms.append({"id": s.get("id", ""), "name": s.get("name") or "Unnamed system", "lat": lat, "lon": lon, "classification": s.get("classification") or cat, "category_label": cat, "intensity_mph": round(vmax * 1.15078, 1), "pressure_mb": mslp, "movement_dir_deg": mdir, "movement_speed_mph": mspd, "track_summary": track_txt, "timing": s.get("lastUpdate") or "", "impact_zone": zone, "basin": s.get("id", "")[:2]})

        if len(_failed) >= 3:
            return {"status": "error", "earthquakes": [], "fires": [], "storms": [], "counts": {"earthquakes": 0, "fires": 0, "storms": 0}, "message": "Live hazard feeds temporarily unavailable"}
        # Returns: {status: str, earthquakes: [{id: str, lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str_MM_DD_HH_MM_UTC, tsunami_flag: int, felt_reports: int, alert_level: str, impact_assessment: str}], fires: [{id: str, lat: float, lon: float, brightness_k: float, frp_mw: float, estimated_size_acres: float, containment: str, threat_level: str, confidence: str, detected_date: str, detected_time_utc: str, day_night: str}], storms: [{id: str, name: str, lat: float, lon: float, classification: str, category_label: str, intensity_mph: float, pressure_mb: float, movement_dir_deg: float, movement_speed_mph: float, track_summary: str, timing: str, impact_zone: str, basin: str}], counts: {earthquakes: int, fires: int, storms: int}, failed_sources: [str]}
        return {"status": "ok", "earthquakes": quakes, "fires": fires, "storms": storms, "counts": {"earthquakes": len(quakes), "fires": len(fires), "storms": len(storms)}, "failed_sources": _failed}
    except Exception:
        return {"status": "error", "earthquakes": [], "fires": [], "storms": [], "counts": {"earthquakes": 0, "fires": 0, "storms": 0}, "message": "Service temporarily unavailable"}


@router.get("/map/detail/{event_type}/{event_id}")
async def map_event_detail(event_type: str, event_id: str, lat: float = 0.0, lon: float = 0.0):
    try:
        import os, httpx
        from datetime import datetime
        detail = {"event_type": event_type, "id": event_id, "lat": lat, "lon": lon}
        wind_speed_mph, wind_dir_deg, wind_label, temp_f, humidity = None, None, "Unavailable", None, None
        try:
            om = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
            if "api.open-meteo.com" not in om:
                om = "https://api.open-meteo.com/v1/forecast"
            wurl = f"{om}?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m&temperature_unit=fahrenheit&wind_speed_unit=mph"
            async with httpx.AsyncClient(timeout=15.0) as c:
                wr = await c.get(wurl)
                if wr.status_code == 200:
                    cur = wr.json().get("current") or {}
                    ws = cur.get("wind_speed_10m"); wd = cur.get("wind_direction_10m")
                    wind_speed_mph = round(float(ws), 1) if ws is not None else None
                    wind_dir_deg = float(wd) if wd is not None else None
                    tp = cur.get("temperature_2m"); hm = cur.get("relative_humidity_2m")
                    temp_f = round(float(tp), 1) if tp is not None else None
                    humidity = float(hm) if hm is not None else None
                    if wind_dir_deg is not None:
                        dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
                        wind_label = dirs[int((wind_dir_deg + 11.25) % 360 / 22.5)]
        except Exception as e:
            detail["weather_error"] = str(e)[:120]

        if event_type == "earthquake":
            try:
                url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
                if ".geojson" not in url:
                    url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(url)
                    feats = r.json().get("features") or [] if r.status_code == 200 else []
                match = next((f for f in feats if f.get("id") == event_id), None)
                if match:
                    p = match.get("properties") or {}
                    co = (match.get("geometry") or {}).get("coordinates") or [lon, lat, 0]
                    mag = float(p.get("mag") or 0); dep = float(co[2] or 0)
                    tstr = datetime.utcfromtimestamp(float(p.get("time") or 0) / 1000.0).strftime("%m/%d %I:%M %p UTC")
                    radius_km = round(10 ** (0.5 * mag - 1.5), 1)
                    detail.update({"magnitude": round(mag, 1), "depth_km": round(dep, 1), "place": p.get("place") or "", "time_str": tstr, "felt_radius_km": radius_km, "tsunami_flag": int(p.get("tsunami") or 0), "felt_reports": int(p.get("felt") or 0), "alert_level": p.get("alert") or "none", "impact_assessment": f"A magnitude {mag:.1f} event at {dep:.0f} km depth typically produces noticeable shaking within about {radius_km:.0f} km. " + ("Tsunami evaluation was issued by warning centers." if p.get("tsunami") else "No tsunami threat indicated.")})
            except Exception as e:
                detail["source_error"] = str(e)[:120]
        elif event_type == "fire":
            spread = "Wind-driven spread risk is elevated" if (wind_speed_mph or 0) > 15 else "Spread risk is moderate under current winds"
            detail.update({"wind_speed_mph": wind_speed_mph, "wind_direction_deg": wind_dir_deg, "wind_direction_label": wind_label, "temp_f": temp_f, "humidity_pct": humidity, "spread_assessment": f"{spread}. Surface winds near {wind_speed_mph or 0} mph from the {wind_label} with relative humidity at {humidity if humidity is not None else 'unknown'} percent shape fire behavior and smoke transport.", "containment_note": "Satellite-detected active hotspots are uncontained by definition; official containment percentages come from ground incident command reports."})
        elif event_type == "storm":
            detail.update({"wind_speed_mph_local": wind_speed_mph, "wind_direction_label": wind_label, "temp_f": temp_f, "timing_note": "Forecast track updates are issued every 6 hours by the responsible warning center; positions between advisories are interpolated.", "impact_note": "Hazards extend far beyond the center point: storm surge along the coast, inland flooding from rainfall, and tornado risk in outer rain bands."})
        # Returns: {event_type: str, id: str, lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str_MM_DD_HH_MM_UTC, felt_radius_km: float, tsunami_flag: int, felt_reports: int, alert_level: str, impact_assessment: str, wind_speed_mph: float, wind_direction_deg: float, wind_direction_label: str, temp_f: float, humidity_pct: float, spread_assessment: str, containment_note: str, timing_note: str, impact_note: str}
        return detail
    except Exception:
        return {"event_type": event_type, "id": event_id, "lat": lat, "lon": lon, "impact_assessment": "Detail data temporarily unavailable"}


@router.post("/map/ai/explain")
async def map_ai_explain():
    try:
        import os, asyncio, httpx
        from pathlib import Path
        _failed = []
        eq_block, fire_block, storm_block = "Earthquake feed unavailable.", "Fire feed unavailable.", "Storm feed unavailable."

        async def get_q():
            url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
            if ".geojson" not in url:
                url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
                return r.json() if r.status_code == 200 else {}

        async def get_s():
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as c:
                r = await c.get("https://www.nhc.noaa.gov/CurrentStorms.json")
                return r.json() if r.status_code == 200 else {}

        async def get_f():
            key = os.getenv("NASA_FIRMS", "")
            if not key:
                return {}
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/VIIRS_SNPP_NRT/world/1")
                return {"csv": r.text} if r.status_code == 200 else {}

        qr, sr, fr = await asyncio.gather(get_q(), get_s(), get_f(), return_exceptions=True)

        if isinstance(qr, Exception):
            _failed.append(str(qr)[:80])
        else:
            feats = sorted((qr.get("features") or []), key=lambda f: float((f.get("properties") or {}).get("mag") or 0), reverse=True)[:15]
            rows = []
            for f in feats:
                p = f.get("properties") or {}
                co = (f.get("geometry") or {}).get("coordinates") or [0, 0, 0]
                rows.append(f"M{p.get('mag')} depth {co[2]}km at {p.get('place')}")
            total = len(qr.get("features") or [])
            eq_block = f"{total} M2.5+ earthquakes in the past 7 days. Strongest 15: " + "; ".join(rows)

        if isinstance(sr, Exception):
            _failed.append(str(sr)[:80])
        else:
            ss = sr.get("activeStorms") or []
            storm_block = f"{len(ss)} active named storms (NHC Atlantic/East Pacific). " + "; ".join([f"{s.get('name')} ({s.get('classification')}) at {s.get('lat')},{s.get('lon')} winds {s.get('vmax')}kt pressure {s.get('mslp')}mb" for s in ss])

        if isinstance(fr, Exception):
            _failed.append(str(fr)[:80])
        elif fr.get("csv"):
            lines = fr["csv"].strip().split("\n")
            hdr = [h.strip() for h in lines[0].split(",")]
            try:
                fi = hdr.index("frp"); la = hdr.index("latitude"); lo = hdr.index("longitude")
                hot = []
                for ln in lines[1:]:
                    ps = ln.split(",")
                    if len(ps) > max(fi, la, lo) and ps[fi] not in ("", "null"):
                        hot.append((float(ps[fi]), ps[la], ps[lo]))
                hot.sort(reverse=True)
                fire_block = f"{len(lines) - 1} VIIRS fire detections worldwide in the last 24h. Top 10 by radiative power (MW): " + "; ".join([f"{h[0]}MW at {h[1]},{h[2]}" for h in hot[:10]])
            except Exception as e:
                _failed.append(f"fire_parse:{e}")
                fire_block = "Fire detections present but parsing failed."
        else:
            fire_block = "Fire feed unavailable (no NASA FIRMS key configured)."

        data_block = f"LIVE GLOBAL HAZARD MAP DATA:\n\nEARTHQUAKES (USGS):\n{eq_block}\n\nWILDFIRES (NASA FIRMS):\n{fire_block}\n\nTROPICAL CYCLONES (NHC):\n{storm_block}"
        _persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_lena_vance.md"
        _persona_system = _persona_path.read_text(encoding="utf-8") if _persona_path.exists() else "You are Dr. Lena Vance, Geohazard Specialist. Explain global hazard activity in plain English with geographic context."
        prompt = data_block + "\n\nWrite an 'Explain This Map' briefing covering everything significant currently active: (1) the most important earthquakes and what their magnitudes and depths mean for nearby populations, (2) major wildfire clusters and their spread risk, (3) active tropical systems with intensity, likely track, and impact zones, (4) any cross-hazard patterns worth watching. Use real place names, plain English, and short labeled sections. 300-450 words."
        llm_res = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"), prompt=prompt, system_instruction=_persona_system, persona_name="Dr. Lena Vance")
        text = (llm_res.get("text") or "").strip()
        import re as _re
        text = _re.sub(r"\*\*(.*?)\*\*", r"\1", text)
        text = _re.sub(r"^#{1,6}\s+", "", text, flags=_re.MULTILINE)
        if not text:
            text = "AI analysis is temporarily unavailable. Live map data remains fully operational."
        # Returns: {status: str, narrative: str, persona: str, sources_used: [str], failed_sources: [str]}
        return {"status": "ok" if text else "error", "narrative": text, "persona": "Dr. Lena Vance", "sources_used": ["USGS", "NASA FIRMS", "NHC"], "failed_sources": _failed}
    except Exception:
        return {"status": "error", "narrative": "AI analysis is temporarily unavailable. Live map data remains fully operational.", "persona": "Dr. Lena Vance", "sources_used": [], "failed_sources": []}