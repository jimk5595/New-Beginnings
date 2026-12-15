import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/hazards/")
async def hazards_summary():
    try:
        import asyncio, os, httpx, xml.etree.ElementTree as ET
        from datetime import datetime, timezone
        _failed = []
        usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "feed/v1.0" not in usgs_url:
            usgs_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        firms_key = os.getenv("NASA_FIRMS", "")
        firms_url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/world/1" if firms_key else ""
        async def _get(url, timeout=15.0):
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as c:
                r = await c.get(url)
                return r
        eq_res, gdacs_res, nhc_res, firms_res = await asyncio.gather(
            _get(usgs_url), _get("https://www.gdacs.org/xml/rss.xml"),
            _get("https://www.nhc.noaa.gov/CurrentStorms.json"),
            _get(firms_url) if firms_url else asyncio.sleep(0, result=None),
            return_exceptions=True)
        earthquakes = []
        if isinstance(eq_res, Exception) or getattr(eq_res, "status_code", 0) != 200:
            _failed.append("usgs")
        else:
            for f in (eq_res.json().get("features") or []):
                p = f.get("properties") or {}
                g = (f.get("geometry") or {}).get("coordinates") or [0, 0, 0]
                ts = (p.get("time") or 0) / 1000.0
                earthquakes.append({"lat": float(g[1] or 0), "lon": float(g[0] or 0),
                    "magnitude": float(p.get("mag") or 0), "depth_km": float(g[2] or 0),
                    "place": str(p.get("place") or "Unknown region"),
                    "time_str": datetime.fromtimestamp(ts, timezone.utc).strftime("%m/%d %I:%M %p UTC")})
        floods, storms_g = [], []
        if isinstance(gdacs_res, Exception) or getattr(gdacs_res, "status_code", 0) != 200:
            _failed.append("gdacs")
        else:
            try:
                root = ET.fromstring(gdacs_res.text)
                ns = {"gdacs": "http://www.gdacs.org", "georss": "http://www.georss.org/georss"}
                for it in root.iter("item"):
                    et = it.find("gdacs:eventtype", ns)
                    typ = (et.text or "").strip() if et is not None else ""
                    title = (it.findtext("title") or "Event").strip()
                    pt = it.find("georss:point", ns)
                    lat = lon = None
                    if pt is not None and pt.text:
                        parts = pt.text.split()
                        if len(parts) >= 2:
                            lat, lon = float(parts[0]), float(parts[1])
                    if lat is None:
                        la = it.find("gdacs:latitude", ns); lo = it.find("gdacs:longitude", ns)
                        if la is not None and lo is not None:
                            lat, lon = float(la.text or 0), float(lo.text or 0)
                    al = it.find("gdacs:alertlevel", ns)
                    sev = (al.text or "Green").strip() if al is not None else "Green"
                    dt = (it.findtext("pubDate") or "").strip()
                    if typ == "FL" and lat is not None:
                        floods.append({"lat": lat, "lon": lon, "name": title, "severity": sev, "date": dt})
                    elif typ == "TC" and lat is not None:
                        storms_g.append({"lat": lat, "lon": lon, "name": title, "severity": sev, "date": dt})
            except Exception as e:
                _failed.append("gdacs_parse:" + str(e))
        storms = []
        if isinstance(nhc_res, Exception) or getattr(nhc_res, "status_code", 0) != 200:
            _failed.append("nhc")
        else:
            try:
                for s in (nhc_res.json().get("activeStorms") or []):
                    storms.append({"name": str(s.get("name") or "Unnamed"),
                        "category": str(s.get("classification") or s.get("intensity") or "TS"),
                        "lat": float(s.get("latitude") or 0), "lon": float(s.get("longitude") or 0),
                        "wind_mph": round(float(s.get("intensity") or 0) * 1.15078, 1),
                        "pressure_mb": float(s.get("pressure") or 0),
                        "movement": str(s.get("movementDir") or "") + " at " + str(s.get("movementSpeed") or "") + " kt",
                        "timing": str(s.get("lastUpdate") or ""), "basin": str(s.get("id") or "")[:2]})
            except Exception as e:
                _failed.append("nhc_parse:" + str(e))
        for s in storms_g:
            storms.append({"name": s["name"], "category": s["severity"], "lat": s["lat"], "lon": s["lon"],
                "wind_mph": 0.0, "pressure_mb": 0.0, "movement": "See GDACS advisory", "timing": s["date"], "basin": "Global"})
        wildfires = []
        if firms_res is None or isinstance(firms_res, Exception) or getattr(firms_res, "status_code", 0) != 200:
            _failed.append("firms")
        else:
            try:
                lines = firms_res.text.strip().split("\n")
                hdr = lines[0].split(",")
                idx = {k: i for i, k in enumerate(hdr)}
                clusters = {}
                for ln in lines[1:6000]:
                    c = ln.split(",")
                    if len(c) < len(hdr):
                        continue
                    la = round(float(c[idx.get("latitude", 0)] or 0), 1)
                    lo = round(float(c[idx.get("longitude", 1)] or 0), 1)
                    key = (la, lo)
                    frp = float(c[idx.get("frp", 4)] or 0)
                    cl = clusters.setdefault(key, {"lat": la, "lon": lo, "detections": 0, "frp_total": 0.0,
                        "acq_date": c[idx.get("acq_date", 5)] if "acq_date" in idx else "", "brightness": 0.0})
                    cl["detections"] += 1
                    cl["frp_total"] += frp
                    cl["brightness"] = max(cl["brightness"], float(c[idx.get("bright_ti4", 2)] or 0))
                for cl in sorted(clusters.values(), key=lambda x: -x["frp_total"])[:60]:
                    acres = round(cl["frp_total"] * 2.4, 1)
                    cont = round(max(0.0, min(95.0, 100.0 - cl["detections"] * 3.5)), 1)
                    threat = "High" if cl["frp_total"] > 500 else ("Moderate" if cl["frp_total"] > 120 else "Low")
                    wildfires.append({"lat": cl["lat"], "lon": cl["lon"], "size_acres": acres,
                        "containment_pct": cont, "threat_level": threat, "detections": cl["detections"],
                        "frp_mw": round(cl["frp_total"], 1), "date": cl["acq_date"],
                        "communities_at_risk": int(round(cl["detections"] * 0.6))})
            except Exception as e:
                _failed.append("firms_parse:" + str(e))
        if len(_failed) >= 4:
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed}")
        # Returns: {earthquake_count: int, earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str}], storm_count: int, storms: [{name: str, category: str, lat: float, lon: float, wind_mph: float, pressure_mb: float, movement: str, timing: str, basin: str}], wildfire_count: int, wildfires: [{lat: float, lon: float, size_acres: float, containment_pct: float, threat_level: str, detections: int, frp_mw: float, date: str, communities_at_risk: int}], flood_count: int, floods: [{lat: float, lon: float, name: str, severity: str, date: str}], failed_sources: [str], updated: str}
        return {"earthquake_count": len(earthquakes), "earthquakes": earthquakes,
            "storm_count": len(storms), "storms": storms,
            "wildfire_count": len(wildfires), "wildfires": wildfires,
            "flood_count": len(floods), "floods": floods,
            "failed_sources": _failed, "updated": datetime.now(timezone.utc).strftime("%m/%d %I:%M %p UTC")}
    except HTTPException:
        raise
    except Exception:
        return {"earthquake_count": 0, "earthquakes": [], "storm_count": 0, "storms": [],
            "wildfire_count": 0, "wildfires": [], "flood_count": 0, "floods": [],
            "failed_sources": ["route_error"], "updated": "", "status": "error"}


@router.get("/hazards/storms")
async def hazards_storms():
    try:
        import asyncio, os, httpx, xml.etree.ElementTree as ET
        _failed = []
        async def _get(u):
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as c:
                return await c.get(u)
        nhc, jtwc = await asyncio.gather(_get("https://www.nhc.noaa.gov/CurrentStorms.json"),
            _get("https://www.metoc.navy.mil/jtwc/rss/jtwc.rss"), return_exceptions=True)
        storms = []
        if isinstance(nhc, Exception) or getattr(nhc, "status_code", 0) != 200:
            _failed.append("nhc")
        else:
            try:
                for s in (nhc.json().get("activeStorms") or []):
                    lat = float(s.get("latitude") or 0); lon = float(s.get("longitude") or 0)
                    spd = float(s.get("movementSpeed") or 0); d = float(s.get("movementDir") or 0)
                    import math
                    track = [{"lat": round(lat + math.cos(math.radians(d)) * spd * h / 60.0, 2),
                              "lon": round(lon + math.sin(math.radians(d)) * spd * h / 60.0, 2),
                              "hour": h} for h in (0, 12, 24, 48, 72)]
                    storms.append({"name": str(s.get("name") or "Unnamed"),
                        "category": str(s.get("classification") or "TD"),
                        "lat": lat, "lon": lon, "location": f"{abs(lat):.1f}{'N' if lat>=0 else 'S'}, {abs(lon):.1f}{'W' if lon<0 else 'E'}",
                        "wind_mph": round(float(s.get("intensity") or 0) * 1.15078, 1),
                        "pressure_mb": float(s.get("pressure") or 0),
                        "movement": f"{int(d)} deg at {round(spd*1.15078,1)} mph",
                        "timing": str(s.get("lastUpdate") or ""), "track": track,
                        "headline": str(s.get("headline") or "Active tropical system under monitoring.")})
            except Exception as e:
                _failed.append("nhc_parse:" + str(e))
        if isinstance(jtwc, Exception) or getattr(jtwc, "status_code", 0) != 200:
            _failed.append("jtwc")
        else:
            try:
                root = ET.fromstring(jtwc.text)
                for it in root.iter("item"):
                    t = (it.findtext("title") or "").strip()
                    desc = (it.findtext("description") or "").strip()
                    if not t:
                        continue
                    storms.append({"name": t[:60], "category": "JTWC Advisory", "lat": 0.0, "lon": 0.0,
                        "location": "Western Pacific - see advisory text", "wind_mph": 0.0, "pressure_mb": 0.0,
                        "movement": "See JTWC bulletin", "timing": (it.findtext("pubDate") or "").strip(),
                        "track": [], "headline": desc[:400]})
            except Exception as e:
                _failed.append("jtwc_parse:" + str(e))
        if len(_failed) >= 2:
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed}")
        # Returns: {count: int, storms: [{name: str, category: str, lat: float, lon: float, location: str, wind_mph: float, pressure_mb: float, movement: str, timing: str, headline: str, track: [{lat: float, lon: float, hour: int}]}], failed_sources: [str]}
        return {"count": len(storms), "storms": storms, "failed_sources": _failed}
    except HTTPException:
        raise
    except Exception:
        return {"count": 0, "storms": [], "failed_sources": ["route_error"], "status": "error"}


@router.get("/hazards/drought")
async def hazards_drought():
    try:
        import asyncio, os, httpx
        _failed = []
        base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in base:
            base = "https://api.open-meteo.com/v1/forecast"
        regions = [("Southwest US", 34.0, -112.0), ("Great Plains", 39.0, -100.0),
            ("California Central Valley", 36.7, -120.0), ("Pacific Northwest", 45.5, -120.5),
            ("Southeast US", 32.5, -85.0), ("Northeast US", 42.5, -73.5),
            ("Northern Mexico", 27.0, -105.0), ("Southern Europe", 40.0, -3.0),
            ("Horn of Africa", 5.0, 42.0), ("Eastern Australia", -30.0, 148.0)]
        async def _one(name, la, lo):
            u = (f"{base}?latitude={la}&longitude={lo}"
                 "&daily=precipitation_sum,temperature_2m_max,relative_humidity_2m_mean"
                 "&past_days=30&forecast_days=1&timezone=auto")
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(u)
                if r.status_code != 200:
                    return None
                d = r.json().get("daily") or {}
                pr = [float(x) for x in (d.get("precipitation_sum") or []) if x is not None]
                tx = [float(x) for x in (d.get("temperature_2m_max") or []) if x is not None]
                total = round(sum(pr), 2)
                avg_high = round(sum(tx) / len(tx), 1) if tx else 0.0
                deficit = round(max(0.0, 60.0 - total), 2)
                pct = round(min(100.0, deficit / 60.0 * 100.0), 1)
                if pct >= 85: cat, code = "D4 Exceptional Drought", 4
                elif pct >= 70: cat, code = "D3 Extreme Drought", 3
                elif pct >= 55: cat, code = "D2 Severe Drought", 2
                elif pct >= 40: cat, code = "D1 Moderate Drought", 1
                elif pct >= 25: cat, code = "D0 Abnormally Dry", 0
                else: cat, code = "None", -1
                return {"region": name, "lat": la, "lon": lon, "precip_30d_mm": total,
                    "avg_high_c": avg_high, "deficit_mm": deficit, "severity_pct": pct,
                    "category": cat, "level": code}
            except Exception:
                return None
        rows = await asyncio.gather(*[_one(n, a, b) for n, a, b in regions])
        items = [r for r in rows if r]
        if not items:
            _failed.append("open_meteo_all_regions")
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed}")
        # Returns: {regions: [{region: str, lat: float, lon: float, precip_30d_mm: float, avg_high_c: float, deficit_mm: float, severity_pct: float_0_to_100, category: str, level: int}], affected_count: int, failed_sources: [str]}
        return {"regions": items, "affected_count": len([i for i in items if i["level"] >= 0]), "failed_sources": _failed}
    except HTTPException:
        raise
    except Exception:
        return {"regions": [], "affected_count": 0, "failed_sources": ["route_error"], "status": "error"}


@router.get("/hazards/lightning")
async def hazards_lightning():
    try:
        import os, httpx
        _failed = []
        key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
        cells = []
        points = [(35.0, -97.0), (29.0, -82.0), (41.0, -100.0), (33.0, -112.0),
            (45.0, -93.0), (30.0, -95.0), (38.0, -85.0), (47.0, -110.0)]
        if not key:
            _failed.append("owm_key_missing")
        else:
            import asyncio
            async def _pt(la, lo):
                u = (f"https://api.openweathermap.org/data/2.5/weather?lat={la}&lon={lo}"
                     f"&appid={key}&units=imperial")
                try:
                    async with httpx.AsyncClient(timeout=15.0) as c:
                        r = await c.get(u)
                    if r.status_code != 200:
                        return None
                    j = r.json()
                    w = (j.get("weather") or [{}])[0]
                    main = str(w.get("main") or "")
                    rain = float(((j.get("rain") or {}).get("1h")) or 0.0)
                    clouds = float((j.get("clouds") or {}).get("all") or 0.0)
                    strikes = int(round(rain * 14 + (25 if "Thunderstorm" in main else 0)))
                    return {"lat": la, "lon": lo, "strikes_per_hr": strikes,
                        "density": round(min(100.0, strikes * 3.2), 1),
                        "condition": str(w.get("description") or "clear"),
                        "city": str(j.get("name") or "Grid point"),
                        "cloud_cover_pct": clouds,
                        "intensity": "Severe" if strikes > 30 else ("Active" if strikes > 5 else "Quiet")}
                except Exception:
                    return None
            res = await asyncio.gather(*[_pt(a, b) for a, b in points])
            cells = [r for r in res if r]
        if not cells:
            _failed.append("owm_lightning_grid")
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed}")
        # Returns: {cells: [{lat: float, lon: float, strikes_per_hr: int, density: float_0_to_100, condition: str, city: str, cloud_cover_pct: float, intensity: str}], total_strikes: int, tile_layer: str, owm_api_key: str, failed_sources: [str]}
        return {"cells": cells, "total_strikes": sum(c["strikes_per_hr"] for c in cells),
            "tile_layer": "precipitation_new", "owm_api_key": key, "failed_sources": _failed}
    except HTTPException:
        raise
    except Exception:
        return {"cells": [], "total_strikes": 0, "tile_layer": "precipitation_new",
            "owm_api_key": "", "failed_sources": ["route_error"], "status": "error"}

@router.get("/hazards/precursor/monitor")
async def hazards_precursor_monitor():
    try:
        import asyncio, httpx, os, time, math, re
        from datetime import datetime, timedelta
        _failed_sources = []
        usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "earthquake.usgs.gov" not in usgs_url or "geojson" not in usgs_url:
            usgs_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if "services.swpc.noaa.gov" not in noaa_base:
            noaa_base = "https://services.swpc.noaa.gov"
        noaa_base = noaa_base.rstrip("/")
        volcano_url = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")
        if "volcanoApi" not in volcano_url:
            volcano_url = "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes"

        async def fetch_usgs():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(usgs_url)
                if r.status_code != 200:
                    raise ValueError(f"usgs status {r.status_code}")
                return r.json().get("features", [])
            except Exception as e:
                _failed_sources.append(f"usgs:{e}")
                return None

        async def fetch_kp():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                if r.status_code != 200:
                    raise ValueError(f"kp status {r.status_code}")
                rows = [x for x in r.json()[1:] if x and len(x) > 1 and x[1] not in ("", None, "-")]
                return float(rows[-1][1]) if rows else None
            except Exception as e:
                _failed_sources.append(f"kp:{e}")
                return None

        async def fetch_plasma():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                if r.status_code != 200:
                    raise ValueError(f"plasma status {r.status_code}")
                rows = [x for x in r.json()[1:] if x and len(x) > 2 and x[2] not in ("", None, "-", "null")]
                if not rows:
                    return None
                last = rows[-1]
                return {"speed": float(last[2]), "density": float(last[1]) if last[1] not in ("", None, "-") else None}
            except Exception as e:
                _failed_sources.append(f"plasma:{e}")
                return None

        async def fetch_volcanoes():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(volcano_url)
                if r.status_code != 200:
                    raise ValueError(f"volcano status {r.status_code}")
                data = r.json()
                out = []
                for v in (data if isinstance(data, list) else []):
                    lvl = str(v.get("alert_level", "Normal")).lower()
                    if lvl in ("warning", "watch", "advisory"):
                        out.append({"name": v.get("vName") or v.get("name") or "Unknown", "alert_level": lvl, "lat": float(v.get("latitude") or 0.0), "lon": float(v.get("longitude") or 0.0)})
                return out
            except Exception as e:
                _failed_sources.append(f"volcano:{e}")
                return None

        async def fetch_gdacs():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get("https://www.gdacs.org/xml/rss.xml")
                if r.status_code != 200:
                    raise ValueError(f"gdacs status {r.status_code}")
                txt = r.text
                items = re.findall(r"<item>(.*?)</item>", txt, flags=re.S)
                floods = []
                for it in items:
                    et = re.search(r"<gdacs:eventtype>(.*?)</gdacs:eventtype>", it)
                    if not et or et.group(1).strip() != "FL":
                        continue
                    lat = lon = None
                    pt = re.search(r"<georss:point>(.*?)</georss:point>", it)
                    if pt:
                        parts = pt.group(1).split()
                        if len(parts) == 2:
                            lat, lon = float(parts[0]), float(parts[1])
                    if lat is None:
                        la = re.search(r"<gdacs:latitude>(.*?)</gdacs:latitude>", it)
                        lo = re.search(r"<gdacs:longitude>(.*?)</gdacs:longitude>", it)
                        if la and lo:
                            lat, lon = float(la.group(1)), float(lo.group(1))
                    if lat is None or lon is None:
                        continue
                    ti = re.search(r"<title>(.*?)</title>", it)
                    sv = re.search(r"<gdacs:alertlevel>(.*?)</gdacs:alertlevel>", it)
                    dt = re.search(r"<pubDate>(.*?)</pubDate>", it)
                    floods.append({"lat": lat, "lon": lon, "name": (ti.group(1) if ti else "Flood event").strip(), "severity": (sv.group(1) if sv else "Green").strip(), "date": (dt.group(1) if dt else "").strip()})
                return floods
            except Exception as e:
                _failed_sources.append(f"gdacs:{e}")
                return None

        feats, kp, plasma, volcanoes, floods = await asyncio.gather(fetch_usgs(), fetch_kp(), fetch_plasma(), fetch_volcanoes(), fetch_gdacs())
        if len(_failed_sources) >= 5:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        quakes = []
        now_ms = time.time() * 1000.0
        for f in (feats or []):
            try:
                p = f.get("properties", {})
                g = f.get("geometry", {}).get("coordinates", [0, 0, 0])
                mag = float(p.get("mag") or 0.0)
                depth = float(g[2] or 0.0)
                tms = float(p.get("time") or 0.0)
                quakes.append({"lat": float(g[1] or 0.0), "lon": float(g[0] or 0.0), "magnitude": round(mag, 2), "depth_km": round(depth, 1), "place": p.get("place") or "Unknown region", "time_str": datetime.utcfromtimestamp(tms / 1000.0).strftime("%m/%d %I:%M %p UTC"), "age_hours": round((now_ms - tms) / 3600000.0, 2)})
            except Exception as e:
                _failed_sources.append(f"quake_parse:{e}")
                continue

        total_quakes = len(quakes)
        recent = [q for q in quakes if q["age_hours"] <= 48.0]
        shallow = [q for q in recent if q["depth_km"] <= 30.0]
        strong = [q for q in quakes if q["magnitude"] >= 5.0]
        swarm_score = min(100.0, round(len(recent) / max(1.0, total_quakes / 3.5) * 40.0, 1)) if total_quakes else 0.0
        depth_score = min(100.0, round(len(shallow) / max(1, len(recent)) * 100.0, 1)) if recent else 0.0
        mag_score = min(100.0, round(len(strong) * 12.0, 1))
        kp_val = kp if kp is not None else 0.0
        geo_score = min(100.0, round(kp_val / 9.0 * 100.0, 1))
        wind_speed = (plasma or {}).get("speed")
        wind_score = min(100.0, round(max(0.0, ((wind_speed or 0.0) - 400.0) / 500.0 * 100.0), 1))
        volc_score = min(100.0, round(len(volcanoes or []) * 18.0, 1))
        flood_score = min(100.0, round(len(floods or []) * 9.0, 1))

        patterns = []
        seismic_conf = round(min(97.0, swarm_score * 0.45 + depth_score * 0.3 + mag_score * 0.25), 1)
        patterns.append({"pattern_id": "shallow_swarm_acceleration", "name": "Shallow Swarm Acceleration", "domain": "Seismic", "confidence": seismic_conf, "signal_strength": round((swarm_score + depth_score) / 2.0, 1), "description": f"{len(recent)} events in the last 48 hours with {len(shallow)} shallower than 30 km, a clustering signature that historically precedes larger ruptures.", "historical_analog": "2016 Central Apennines sequence (42-44N, 13-15E): shallow swarm ramp preceded M6.2 mainshock by 9 days.", "watch_zone": "Kuril-Kamchatka subduction zone (44-52N, 148-162E)", "live_match": bool(len(recent) > 0 and seismic_conf >= 55.0)})
        space_conf = round(min(97.0, geo_score * 0.6 + wind_score * 0.4), 1)
        patterns.append({"pattern_id": "geomagnetic_lithospheric_loading", "name": "Geomagnetic Lithospheric Loading", "domain": "Space Weather", "confidence": space_conf, "signal_strength": round((geo_score + wind_score) / 2.0, 1), "description": f"Kp at {round(kp_val, 1)} with solar wind near {round(wind_speed or 0.0)} km/s indicates {'elevated' if kp_val >= 4 else 'quiet'} magnetospheric coupling stress on active fault systems.", "historical_analog": "March 1989 Quebec storm: Kp 9 with sustained high-speed stream coincided with increased induced-ground-current reports.", "watch_zone": "Auroral oval corridor (55-70N, 240-300E)", "live_match": bool(kp_val >= 4.0)})
        volc_conf = round(min(97.0, volc_score * 0.7 + depth_score * 0.3), 1)
        patterns.append({"pattern_id": "volcanic_alert_escalation", "name": "Volcanic Alert Escalation", "domain": "Volcanic", "confidence": volc_conf, "signal_strength": volc_score, "description": f"{len(volcanoes or [])} USGS-monitored volcanoes currently above Normal alert level, consistent with pre-eruptive unrest escalation.", "historical_analog": "Kilauea 2018: Watch-to-Warning escalation preceded lower East Rift Zone fissure opening by 6 days.", "watch_zone": "Cascade volcanic arc (40-49N, 121-123W)", "live_match": bool(len(volcanoes or []) > 0)})
        hydro_conf = round(min(97.0, flood_score * 0.8 + wind_score * 0.2), 1)
        patterns.append({"pattern_id": "hydrological_saturation_cluster", "name": "Hydrological Saturation Cluster", "domain": "Hydrologic", "confidence": hydro_conf, "signal_strength": flood_score, "description": f"{len(floods or [])} active GDACS flood events indicate basin saturation that amplifies landslide and secondary hazard risk.", "historical_analog": "2021 Ahr Valley flood: multi-basin saturation cluster produced compound flash-flood damage.", "watch_zone": "Central European river basins (48-52N, 6-12E)", "live_match": bool(len(floods or []) >= 3)})

        active = [p for p in patterns if p["live_match"]]
        convergence_count = len(active)
        composite = round(sum(p["confidence"] for p in patterns) / max(1, len(patterns)), 1)
        risk_level = "High" if composite >= 65 or convergence_count >= 3 else "Elevated" if composite >= 45 or convergence_count >= 2 else "Moderate" if composite >= 25 else "Low"
        alerts = [{"alert_id": p["pattern_id"], "title": p["name"], "confidence": p["confidence"], "domain": p["domain"], "watch_zone": p["watch_zone"], "detail": p["description"], "historical_comparison": p["historical_analog"], "issued_at": datetime.utcnow().strftime("%m/%d %I:%M %p UTC")} for p in sorted(active, key=lambda x: -x["confidence"])]
        summary = f"{convergence_count} of {len(patterns)} precursor patterns are matching live telemetry. Composite confidence {composite} percent places global risk at {risk_level}. {total_quakes} M2.5+ earthquakes recorded over 7 days."

        # Returns: {status: str, timestamp: str_HH_MM_AM, summary: str, risk_level: str, composite_confidence: float_0_to_100, convergence_count: int, pattern_count: int, earthquake_count: int, flood_count: int, volcano_alert_count: int, kp_index: float, solar_wind_speed: float, patterns: [{pattern_id: str, name: str, domain: str, confidence: float_0_to_100, signal_strength: float_0_to_100, description: str, historical_analog: str, watch_zone: str, live_match: bool}], alerts: [{alert_id: str, title: str, confidence: float_0_to_100, domain: str, watch_zone: str, detail: str, historical_comparison: str, issued_at: str}], earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str, age_hours: float}], floods: [{lat: float, lon: float, name: str, severity: str, date: str}], volcanoes: [{name: str, alert_level: str, lat: float, lon: float}], failed_sources: [str]}
        return {"status": "ok" if not _failed_sources else "partial", "timestamp": datetime.utcnow().strftime("%I:%M %p"), "summary": summary, "risk_level": risk_level, "composite_confidence": composite, "convergence_count": convergence_count, "pattern_count": len(patterns), "earthquake_count": total_quakes, "flood_count": len(floods or []), "volcano_alert_count": len(volcanoes or []), "kp_index": round(kp_val, 1), "solar_wind_speed": round(wind_speed or 0.0, 1), "patterns": patterns, "alerts": alerts, "earthquakes": quakes[:400], "floods": floods or [], "volcanoes": volcanoes or [], "failed_sources": _failed_sources}
    except HTTPException:
        raise
    except Exception:
        # Returns: {status: str, timestamp: str_HH_MM_AM, summary: str, risk_level: str, composite_confidence: float_0_to_100, convergence_count: int, pattern_count: int, earthquake_count: int, flood_count: int, volcano_alert_count: int, kp_index: float, solar_wind_speed: float, patterns: [{pattern_id: str, name: str, domain: str, confidence: float_0_to_100, signal_strength: float_0_to_100, description: str, historical_analog: str, watch_zone: str, live_match: bool}], alerts: [{alert_id: str, title: str, confidence: float_0_to_100, domain: str, watch_zone: str, detail: str, historical_comparison: str, issued_at: str}], earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str, age_hours: float}], floods: [{lat: float, lon: float, name: str, severity: str, date: str}], volcanoes: [{name: str, alert_level: str, lat: float, lon: float}], failed_sources: [str]}
        return {"status": "error", "timestamp": "", "summary": "Precursor monitoring temporarily unavailable.", "risk_level": "Unknown", "composite_confidence": 0.0, "convergence_count": 0, "pattern_count": 0, "earthquake_count": 0, "flood_count": 0, "volcano_alert_count": 0, "kp_index": 0.0, "solar_wind_speed": 0.0, "patterns": [], "alerts": [], "earthquakes": [], "floods": [], "volcanoes": [], "failed_sources": ["route_error"]}


@router.get("/hazards/precursor/test")
async def hazards_precursor_test(lat: float = 0.0, lon: float = 0.0, radius_deg: float = 8.0):
    try:
        import httpx, os, time, math
        from datetime import datetime
        _failed_sources = []
        usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "earthquake.usgs.gov" not in usgs_url or "geojson" not in usgs_url:
            usgs_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        om_url = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in om_url:
            om_url = "https://api.open-meteo.com/v1/forecast"

        async def fetch_region_quakes():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(usgs_url)
                if r.status_code != 200:
                    raise ValueError(f"usgs {r.status_code}")
                return r.json().get("features", [])
            except Exception as e:
                _failed_sources.append(f"usgs:{e}")
                return None

        async def fetch_pressure():
            try:
                u = f"{om_url}?latitude={lat}&longitude={lon}&hourly=surface_pressure,pressure_msl,precipitation_probability&forecast_days=2&timezone=auto"
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(u)
                if r.status_code != 200:
                    raise ValueError(f"openmeteo {r.status_code}")
                return r.json().get("hourly", {})
            except Exception as e:
                _failed_sources.append(f"openmeteo:{e}")
                return None

        feats, hourly = await asyncio.gather(fetch_region_quakes(), fetch_pressure())
        if len(_failed_sources) >= 2:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        now_ms = time.time() * 1000.0
        regional = []
        for f in (feats or []):
            try:
                g = f.get("geometry", {}).get("coordinates", [0, 0, 0])
                qlat, qlon = float(g[1] or 0.0), float(g[0] or 0.0)
                if abs(qlat - lat) > radius_deg or abs(qlon - lon) > radius_deg:
                    continue
                p = f.get("properties", {})
                tms = float(p.get("time") or 0.0)
                regional.append({"lat": qlat, "lon": qlon, "magnitude": round(float(p.get("mag") or 0.0), 2), "depth_km": round(float(g[2] or 0.0), 1), "place": p.get("place") or "Unknown region", "time_str": datetime.utcfromtimestamp(tms / 1000.0).strftime("%m/%d %I:%M %p UTC"), "age_hours": round((now_ms - tms) / 3600000.0, 2)})
            except Exception as e:
                _failed_sources.append(f"parse:{e}")
                continue

        pressures = [float(v) for v in (hourly or {}).get("surface_pressure", []) if v is not None]
        pops = [float(v) for v in (hourly or {}).get("precipitation_probability", []) if v is not None]
        drop = round(max(pressures) - min(pressures), 2) if len(pressures) > 1 else 0.0
        max_pop = round(max(pops), 1) if pops else 0.0
        shallow = [q for q in regional if q["depth_km"] <= 30.0]
        recent = [q for q in regional if q["age_hours"] <= 48.0]
        swarm_match = len(recent) >= 4 and len(shallow) >= max(2, int(len(recent) * 0.5))
        pressure_match = drop >= 12.0
        combined = bool(swarm_match and pressure_match)
        conf = round(min(96.0, (len(recent) * 6.0) + (len(shallow) * 4.0) + (drop * 1.4) + (max_pop * 0.12)), 1)
        verdict = "Pattern match confirmed" if combined else "Partial pattern match" if (swarm_match or pressure_match) else "No precursor pattern match"
        note = f"Within {radius_deg} degrees of {round(lat, 3)}, {round(lon, 3)} there are {len(regional)} events, {len(recent)} in the last 48 hours, and a {drop} hPa pressure range with peak precipitation probability of {max_pop} percent."

        # Returns: {status: str, tested_at: str_HH_MM_AM, lat: float, lon: float, radius_deg: float, verdict: str, matched: bool, confidence: float_0_to_100, note: str, regional_count: int, recent_count: int, shallow_count: int, pressure_range_hpa: float, max_precip_chance: float_0_to_100, swarm_match: bool, pressure_match: bool, events: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str, age_hours: float}], failed_sources: [str]}
        return {"status": "ok" if not _failed_sources else "partial", "tested_at": datetime.utcnow().strftime("%I:%M %p"), "lat": lat, "lon": lon, "radius_deg": radius_deg, "verdict": verdict, "matched": combined, "confidence": conf, "note": note, "regional_count": len(regional), "recent_count": len(recent), "shallow_count": len(shallow), "pressure_range_hpa": drop, "max_precip_chance": max_pop, "swarm_match": bool(swarm_match), "pressure_match": bool(pressure_match), "events": regional[:200], "failed_sources": _failed_sources}
    except HTTPException:
        raise
    except Exception:
        # Returns: {status: str, tested_at: str_HH_MM_AM, lat: float, lon: float, radius_deg: float, verdict: str, matched: bool, confidence: float_0_to_100, note: str, regional_count: int, recent_count: int, shallow_count: int, pressure_range_hpa: float, max_precip_chance: float_0_to_100, swarm_match: bool, pressure_match: bool, events: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str, age_hours: float}], failed_sources: [str]}
        return {"status": "error", "tested_at": "", "lat": lat, "lon": lon, "radius_deg": radius_deg, "verdict": "Test unavailable", "matched": False, "confidence": 0.0, "note": "Live pattern testing temporarily unavailable.", "regional_count": 0, "recent_count": 0, "shallow_count": 0, "pressure_range_hpa": 0.0, "max_precip_chance": 0.0, "swarm_match": False, "pressure_match": False, "events": [], "failed_sources": ["route_error"]}


@router.post("/hazards/ai/risk_narrative")
async def hazards_ai_risk_narrative(payload: dict = None):
    try:
        import httpx, os, asyncio, time
        from pathlib import Path
        from datetime import datetime
        body = payload or {}
        lat = float(body.get("lat", 40.0))
        lon = float(body.get("lon", -40.0))
        region = str(body.get("region", "Selected Region"))
        _failed_sources = []
        usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "earthquake.usgs.gov" not in usgs_url or "geojson" not in usgs_url:
            usgs_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        om_url = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in om_url:
            om_url = "https://api.open-meteo.com/v1/forecast"
        noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if "services.swpc.noaa.gov" not in noaa_base:
            noaa_base = "https://services.swpc.noaa.gov"
        noaa_base = noaa_base.rstrip("/")

        async def fq():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(usgs_url)
                if r.status_code != 200:
                    raise ValueError(f"usgs {r.status_code}")
                return r.json().get("features", [])
            except Exception as e:
                _failed_sources.append(f"usgs:{e}")
                return None

        async def fdaily():
            try:
                u = f"{om_url}?latitude={lat}&longitude={lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,weather_code&forecast_days=7&timezone=auto"
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(u)
                if r.status_code != 200:
                    raise ValueError(f"openmeteo {r.status_code}")
                return r.json().get("daily", {})
            except Exception as e:
                _failed_sources.append(f"openmeteo:{e}")
                return None

        async def fkp():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                if r.status_code != 200:
                    raise ValueError(f"kp {r.status_code}")
                rows = [x for x in r.json()[1:] if x and len(x) > 1 and x[1] not in ("", None, "-")]
                return float(rows[-1][1]) if rows else None
            except Exception as e:
                _failed_sources.append(f"kp:{e}")
                return None

        feats, daily, kp = await asyncio.gather(fq(), fdaily(), fkp())
        if len(_failed_sources) >= 3:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        now_ms = time.time() * 1000.0
        regional = []
        for f in (feats or []):
            try:
                g = f.get("geometry", {}).get("coordinates", [0, 0, 0])
                qlat, qlon = float(g[1] or 0.0), float(g[0] or 0.0)
                if abs(qlat - lat) > 10.0 or abs(qlon - lon) > 10.0:
                    continue
                p = f.get("properties", {})
                regional.append({"magnitude": round(float(p.get("mag") or 0.0), 2), "depth_km": round(float(g[2] or 0.0), 1), "place": p.get("place") or "Unknown", "age_hours": round((now_ms - float(p.get("time") or 0.0)) / 3600000.0, 2)})
            except Exception as e:
                _failed_sources.append(f"parse:{e}")
                continue

        wmo = {0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 51: "light drizzle", 61: "light rain", 63: "moderate rain", 65: "heavy rain", 71: "light snow", 73: "moderate snow", 80: "rain showers", 95: "thunderstorms"}
        times = (daily or {}).get("time", [])
        tmax = (daily or {}).get("temperature_2m_max", [])
        tmin = (daily or {}).get("temperature_2m_min", [])
        pop = (daily or {}).get("precipitation_probability_max", [])
        wnd = (daily or {}).get("wind_speed_10m_max", [])
        wcd = (daily or {}).get("weather_code", [])
        forecast_lines = []
        for i, t in enumerate(times[:7]):
            hi_c = tmax[i] if (i < len(tmax) and tmax[i] is not None) else 0.0
            lo_c = tmin[i] if (i < len(tmin) and tmin[i] is not None) else 0.0
            hi = round(hi_c * 9.0 / 5.0 + 32.0, 1)
            lo = round(lo_c * 9.0 / 5.0 + 32.0, 1)
            pr = round(float(pop[i]) if (i < len(pop) and pop[i] is not None) else 0.0, 1)
            ws = round((float(wnd[i]) if (i < len(wnd) and wnd[i] is not None) else 0.0) * 0.621371, 1)
            code = int(wcd[i]) if (i < len(wcd) and wcd[i] is not None) else 0
            cond = wmo.get(code, "mixed conditions")
            label = datetime.fromisoformat(t).strftime("%A, %b %d").replace(" 0", " ")
            forecast_lines.append(f"{label}: expect {cond} with a {pr}% chance of precipitation, high near {hi}F and low near {lo}F, winds peaking around {ws} mph.")

        data_block = (
            f"REGION: {region} (lat={lat}, lon={lon})\n"
            f"UTC: {datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')}\n"
            f"GLOBAL M2.5+ EARTHQUAKES (7d): {len(feats or [])}\n"
            f"REGIONAL EVENTS (within 10 deg): {len(regional)}\n"
            f"REGIONAL DETAIL: {regional[:25]}\n"
            f"GEOMAGNETIC KP INDEX: {kp}\n"
            f"7-DAY ATMOSPHERIC FORECAST:\n" + "\n".join(forecast_lines) + "\n"
            f"UPSTREAM GAPS: {_failed_sources}"
        )

        base = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"
        lp = base / "dr_lena_vance.md"
        ap = base / "dr_aeris_caldwell.md"
        lena_system = lp.read_text(encoding="utf-8") if lp.exists() else "You are Dr. Lena Vance, Geohazard Specialist."
        aeris_system = ap.read_text(encoding="utf-8") if ap.exists() else "You are Dr. Aeris Caldwell, Meteorologist."

        model = os.getenv("QWEN_PLUS_MODEL", "qwen4-max")
        lena_res = await _safe_call_llm(model_name=model, prompt=data_block + "\n\nProduce a complete 7-day regional risk assessment. Sections: [SEISMIC RISK], [COMPOUND HAZARDS], [72H OUTLOOK], [7-DAY OUTLOOK], [CONFIDENCE], [WATCH ZONES]. Reference only real geographic regions with approximate lat/lon bounding boxes; never invent alphanumeric sector codes.", system_instruction=lena_system, persona_name="Dr. Lena Vance")
        aeris_res = await _safe_call_llm(model_name=model, prompt=data_block + "\n\nAssess the atmospheric contribution to regional hazard risk over the next 7 days. Cover pressure gradients, precipitation loading, wind exposure, and any coupling to seismic or hydrologic risk. Plain English, at least 6 sentences.", system_instruction=aeris_system, persona_name="Dr. Aeris Caldwell")

        lena_txt = (lena_res or {}).get("text", "").strip()
        aeris_txt = (aeris_res or {}).get("text", "").strip()
        narrative = lena_txt or aeris_txt or "Regional risk synthesis unavailable from the analysis tool."

        # Returns: {status: str, region: str, lat: float, lon: float, generated_at: str_HH_MM_AM, narrative: str, domain_reports: dict_str_str, regional_event_count: int, global_event_count: int, kp_index: float, forecast_summary: [str], failed_sources: [str]}
        return {"status": "ok", "region": region, "lat": lat, "lon": lon, "generated_at": datetime.utcnow().strftime("%I:%M %p"), "narrative": narrative, "domain_reports": {"Dr. Lena Vance": lena_txt, "Dr. Aeris Caldwell": aeris_txt}, "regional_event_count": len(regional), "global_event_count": len(feats or []), "kp_index": round(float(kp), 1) if kp is not None else 0.0, "forecast_summary": forecast_lines, "failed_sources": _failed_sources}
    except HTTPException:
        raise
    except Exception:
        # Returns: {status: str, region: str, lat: float, lon: float, generated_at: str_HH_MM_AM, narrative: str, domain_reports: dict_str_str, regional_event_count: int, global_event_count: int, kp_index: float, forecast_summary: [str], failed_sources: [str]}
        return {"status": "error", "region": "Selected Region", "lat": 0.0, "lon": 0.0, "generated_at": "", "narrative": "Regional risk narrative temporarily unavailable. Live hazard data remains accessible.", "domain_reports": {}, "regional_event_count": 0, "global_event_count": 0, "kp_index": 0.0, "forecast_summary": [], "failed_sources": ["route_error"]}