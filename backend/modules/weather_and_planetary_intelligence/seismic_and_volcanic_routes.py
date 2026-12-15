import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/seismic/feed")
async def seismic_feed():
    import os, asyncio, math, httpx
    from datetime import datetime, timezone
    try:
        _failed_sources = []
        url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "earthquake.usgs.gov" not in url or ".geojson" not in url:
            url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        features = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(url)
            if res.status_code == 200:
                features = res.json().get("features", []) or []
            else:
                _failed_sources.append("usgs_status_" + str(res.status_code))
        except Exception as e:
            _failed_sources.append("usgs:" + str(e))

        cities = [("Tokyo", 35.68, 139.69), ("Los Angeles", 34.05, -118.24), ("Mexico City", 19.43, -99.13), ("Jakarta", -6.21, 106.85), ("Manila", 14.60, 120.98), ("Santiago", -33.45, -70.67), ("Istanbul", 41.01, 28.98), ("Anchorage", 61.22, -149.90), ("Wellington", -41.29, 174.78), ("Kathmandu", 27.72, 85.32)]

        def dist_km(a, b, c, d):
            p = math.pi / 180.0
            h = 0.5 - math.cos((c - a) * p) / 2 + math.cos(a * p) * math.cos(c * p) * (1 - math.cos((d - b) * p)) / 2
            return round(12742 * math.asin(min(1.0, math.sqrt(max(0.0, h)))), 1)

        quakes = []
        now_ms = datetime.now(timezone.utc).timestamp() * 1000.0
        for f in features:
            try:
                props = f.get("properties", {}) or {}
                geo = (f.get("geometry", {}) or {}).get("coordinates", [0, 0, 0]) or [0, 0, 0]
                lon = float(geo[0] or 0.0)
                lat = float(geo[1] or 0.0)
                depth = float(geo[2] or 0.0)
                mag = float(props.get("mag") or 0.0)
                tms = float(props.get("time") or 0.0)
                dt = datetime.utcfromtimestamp(tms / 1000.0)
                nearest = min(cities, key=lambda c: dist_km(lat, lon, c[1], c[2]))
                ndist = dist_km(lat, lon, nearest[1], nearest[2])
                age_h = round((now_ms - tms) / 3600000.0, 2)
                if depth <= 30:
                    tier = "shallow"
                elif depth <= 100:
                    tier = "intermediate"
                else:
                    tier = "deep"
                quakes.append({
                    "id": str(f.get("id", "")),
                    "lat": lat,
                    "lon": lon,
                    "magnitude": round(mag, 2),
                    "depth_km": round(depth, 2),
                    "depth_tier": tier,
                    "place": str(props.get("place") or "Unknown region"),
                    "time_str": dt.strftime("%m/%d %I:%M %p UTC"),
                    "day_label": dt.strftime("%A, %b %d").replace(" 0", " "),
                    "age_hours": age_h,
                    "magnitude_type": str(props.get("magType") or "ml"),
                    "tsunami_flag": int(props.get("tsunami") or 0),
                    "felt_reports": int(props.get("felt") or 0),
                    "significance": int(props.get("sig") or 0),
                    "alert_level": str(props.get("alert") or "none"),
                    "nearest_city": nearest[0],
                    "distance_city_km": ndist,
                    "url": str(props.get("url") or ""),
                })
            except Exception as e:
                _failed_sources.append("parse:" + str(e))
                continue

        quakes.sort(key=lambda q: q["age_hours"])
        last24 = [q for q in quakes if q["age_hours"] <= 24.0]
        bands = {"micro_0_2": 0, "light_2_4": 0, "moderate_4_5": 0, "strong_5_6": 0, "major_6_plus": 0}
        for q in last24:
            m = q["magnitude"]
            if m < 2:
                bands["micro_0_2"] += 1
            elif m < 4:
                bands["light_2_4"] += 1
            elif m < 5:
                bands["moderate_4_5"] += 1
            elif m < 6:
                bands["strong_5_6"] += 1
            else:
                bands["major_6_plus"] += 1
        top = max(last24, key=lambda q: q["magnitude"]) if last24 else None
        summary_text = (
            f"{len(last24)} earthquakes of magnitude 2.5 or greater occurred worldwide in the last 24 hours, "
            f"out of {len(quakes)} recorded over the past 7 days."
        )
        # Returns: {earthquakes: [{id: str, lat: float, lon: float, magnitude: float, depth_km: float, depth_tier: str, place: str, time_str: str_mm_dd_HH_MM_AM_UTC, day_label: str_day_mon_date, age_hours: float, magnitude_type: str, tsunami_flag: int, felt_reports: int, significance: int, alert_level: str, nearest_city: str, distance_city_km: float, url: str}], count: int, count_24h: int, magnitude_bands: {micro_0_2: int, light_2_4: int, moderate_4_5: int, strong_5_6: int, major_6_plus: int}, most_significant: dict_or_null, summary: str, status: str}
        return {"earthquakes": quakes, "count": len(quakes), "count_24h": len(last24), "magnitude_bands": bands, "most_significant": top, "summary": summary_text, "status": "ok" if quakes else "empty"}
    except Exception:
        return {"earthquakes": [], "count": 0, "count_24h": 0, "magnitude_bands": {"micro_0_2": 0, "light_2_4": 0, "moderate_4_5": 0, "strong_5_6": 0, "major_6_plus": 0}, "most_significant": None, "summary": "Seismic feed temporarily unavailable.", "status": "error"}


@router.get("/volcano/feed")
async def volcano_feed():
    import os, httpx
    from datetime import datetime, timezone
    try:
        base = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")
        if "volcanoApi" not in base:
            base = "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes"
        _failed_sources = []
        raw = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(base)
            if res.status_code == 200:
                payload = res.json()
                raw = payload if isinstance(payload, list) else payload.get("volcanoes", []) or []
            else:
                _failed_sources.append("usgs_volcano_status_" + str(res.status_code))
        except Exception as e:
            _failed_sources.append("usgs_volcano:" + str(e))

        smithsonian = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                sres = await client.get("https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes&maxFeatures=200&outputFormat=application/json")
            if sres.status_code == 200 and "json" in sres.headers.get("content-type", ""):
                smithsonian = sres.json().get("features", []) or []
        except Exception as e:
            _failed_sources.append("smithsonian:" + str(e))

        def num(v):
            try:
                return float(v)
            except Exception:
                return None

        volcanoes = []
        levels = {"warning": 0, "watch": 0, "advisory": 0, "normal": 0, "unassigned": 0}
        for v in raw:
            try:
                alert = str(v.get("alert_level") or v.get("alertLevel") or "Normal").strip().lower()
                color = str(v.get("color_code") or v.get("colorCode") or "GREEN").strip().lower()
                if alert not in levels:
                    levels["unassigned"] += 1
                else:
                    levels[alert] += 1
                lat = num(v.get("latitude"))
                lon = num(v.get("longitude"))
                last_er = str(v.get("last_eruption") or v.get("lastEruption") or "").strip() or None
                obs = str(v.get("observatory") or v.get("obs") or "").strip()
                desc = str(v.get("threat_description") or v.get("description") or "").strip()
                if not desc:
                    desc = f"{v.get('vname', 'This volcano')} is currently at {alert} alert with aviation color code {color.upper()}."
                volcanoes.append({
                    "id": str(v.get("vnum") or v.get("id") or v.get("vname") or ""),
                    "name": str(v.get("vname") or v.get("name") or "Unnamed volcano"),
                    "lat": lat,
                    "lon": lon,
                    "alert_level": alert,
                    "aviation_color": color,
                    "last_eruption": last_er,
                    "activity_description": desc,
                    "observatory": obs,
                    "country": str(v.get("country") or v.get("subregion") or "").strip(),
                    "elevation_m": num(v.get("elevation")),
                    "is_active": alert in ("warning", "watch", "advisory"),
                    "ash_cloud": bool(v.get("ash_cloud") or v.get("ashCloud") or False),
                    "url": str(v.get("url") or "").strip(),
                })
            except Exception as e:
                _failed_sources.append("volcano_parse:" + str(e))
                continue

        holocene = []
        for f in smithsonian[:200]:
            try:
                p = f.get("properties", {}) or {}
                g = (f.get("geometry", {}) or {}).get("coordinates", [None, None]) or [None, None]
                holocene.append({
                    "name": str(p.get("Volcano_Name") or p.get("volcano_name") or "Unknown"),
                    "lat": num(g[1]),
                    "lon": num(g[0]),
                    "country": str(p.get("Country") or p.get("country") or ""),
                    "last_eruption_year": str(p.get("Last_Eruption_Year") or p.get("last_eruption_year") or ""),
                    "primary_type": str(p.get("Primary_Volcano_Type") or p.get("volcano_type") or ""),
                })
            except Exception as e:
                _failed_sources.append("holocene_parse:" + str(e))
                continue

        active = [v for v in volcanoes if v["is_active"]]
        volcanoes.sort(key=lambda v: (not v["is_active"], v["name"]))
        summary = (
            f"{len(active)} volcanoes are currently above normal alert level out of {len(volcanoes)} monitored systems, "
            f"with {levels['warning']} at warning and {levels['watch']} at watch."
        )
        # Returns: {volcanoes: [{id: str, name: str, lat: float_or_null, lon: float_or_null, alert_level: str, aviation_color: str, last_eruption: str_or_null, activity_description: str, observatory: str, country: str, elevation_m: float_or_null, is_active: bool, ash_cloud: bool, url: str}], count: int, active_count: int, alert_counts: {warning: int, watch: int, advisory: int, normal: int, unassigned: int}, holocene_reference: [{name: str, lat: float_or_null, lon: float_or_null, country: str, last_eruption_year: str, primary_type: str}], summary: str, updated_utc: str, status: str}
        return {"volcanoes": volcanoes, "count": len(volcanoes), "active_count": len(active), "alert_counts": levels, "holocene_reference": holocene, "summary": summary, "updated_utc": datetime.now(timezone.utc).strftime("%m/%d %I:%M %p UTC"), "status": "ok" if volcanoes else "empty"}
    except Exception:
        return {"volcanoes": [], "count": 0, "active_count": 0, "alert_counts": {"warning": 0, "watch": 0, "advisory": 0, "normal": 0, "unassigned": 0}, "holocene_reference": [], "summary": "Volcanic status temporarily unavailable.", "updated_utc": "", "status": "error"}


@router.get("/precursor/analysis")
async def precursor_analysis():
    import os, asyncio, math, httpx
    from datetime import datetime, timezone
    try:
        eq_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        swpc = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if "services.swpc.noaa.gov" not in swpc:
            swpc = "https://services.swpc.noaa.gov"
        marine = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")
        if "marine-api.open-meteo.com" not in marine:
            marine = "https://marine-api.open-meteo.com/v1/marine"
        atmos = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "api.open-meteo.com" not in atmos:
            atmos = "https://api.open-meteo.com/v1/forecast"
        _failed = []

        async def get_json(u):
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(u)
            return r.json() if r.status_code == 200 else None

        async def f_eq():
            try:
                return await get_json(eq_url)
            except Exception as e:
                _failed.append("usgs:" + str(e)); return None

        async def f_kp():
            try:
                return await get_json(swpc + "/products/noaa-planetary-k-index.json")
            except Exception as e:
                _failed.append("kp:" + str(e)); return None

        async def f_plasma():
            try:
                return await get_json(swpc + "/products/solar-wind/plasma-7-day.json")
            except Exception as e:
                _failed.append("plasma:" + str(e)); return None

        async def f_marine():
            try:
                return await get_json(marine + "?latitude=35.0&longitude=140.0&current=wave_height,ocean_current_velocity,sea_surface_temperature")
            except Exception as e:
                _failed.append("marine:" + str(e)); return None

        async def f_atmos():
            try:
                return await get_json(atmos + "?latitude=35.0&longitude=140.0&hourly=surface_pressure&forecast_days=2&timezone=UTC")
            except Exception as e:
                _failed.append("atmos:" + str(e)); return None

        eq, kp, plasma, mar, atm = await asyncio.gather(f_eq(), f_kp(), f_plasma(), f_marine(), f_atmos())

        feats = (eq or {}).get("features", []) or []
        now_ms = datetime.now(timezone.utc).timestamp() * 1000.0
        events = []
        for f in feats:
            try:
                p = f.get("properties", {}) or {}
                g = (f.get("geometry", {}) or {}).get("coordinates", [0, 0, 0]) or [0, 0, 0]
                events.append({"lat": float(g[1] or 0), "lon": float(g[0] or 0), "depth": float(g[2] or 0), "mag": float(p.get("mag") or 0), "t": float(p.get("time") or 0), "place": str(p.get("place") or "")})
            except Exception as e:
                _failed.append("eq_parse:" + str(e)); continue

        recent = [e for e in events if (now_ms - e["t"]) <= 86400000.0]
        prior = [e for e in events if 86400000.0 < (now_ms - e["t"]) <= 172800000.0]
        rate_ratio = round(len(recent) / max(1, len(prior)), 2)

        clusters = []
        for e in recent:
            placed = False
            for c in clusters:
                if abs(c["lat"] - e["lat"]) <= 1.5 and abs(c["lon"] - e["lon"]) <= 1.5:
                    c["events"].append(e); placed = True; break
            if not placed:
                clusters.append({"lat": e["lat"], "lon": e["lon"], "events": [e]})
        swarms = []
        for c in clusters:
            if len(c["events"]) >= 6:
                mags = [x["mag"] for x in c["events"]]
                depths = [x["depth"] for x in c["events"]]
                span_h = round((max(x["t"] for x in c["events"]) - min(x["t"] for x in c["events"])) / 3600000.0, 2)
                swarms.append({"lat": round(c["lat"], 3), "lon": round(c["lon"], 3), "event_count": len(c["events"]), "max_magnitude": round(max(mags), 2), "mean_depth_km": round(sum(depths) / len(depths), 1), "window_hours": span_h, "region": c["events"][0]["place"], "rate_per_hour": round(len(c["events"]) / max(0.5, span_h), 2)})
        swarms.sort(key=lambda s: s["event_count"], reverse=True)

        shallow = len([e for e in recent if e["depth"] <= 30])
        shallow_pct = round(100.0 * shallow / max(1, len(recent)), 1)
        big = [e for e in recent if e["mag"] >= 5.0]

        kp_val = None
        try:
            rows = [r for r in (kp or [])[1:] if r and len(r) > 1 and r[1] not in ("", None, "-")]
            if rows:
                kp_val = round(float(rows[-1][1]), 2)
        except Exception as e:
            _failed.append("kp_parse:" + str(e))
        wind_speed = None
        density = None
        try:
            rows = [r for r in (plasma or [])[1:] if r and len(r) > 2 and r[2] not in ("", None, "-", "null")]
            if rows:
                wind_speed = round(float(rows[-1][2]), 1)
                density = round(float(rows[-1][1]), 2)
        except Exception as e:
            _failed.append("plasma_parse:" + str(e))

        sst = None; wave_h = None
        try:
            cur = (mar or {}).get("current", {}) or {}
            sst = round(float(cur["sea_surface_temperature"]), 2) if cur.get("sea_surface_temperature") is not None else None
            wave_h = round(float(cur["wave_height"]), 2) if cur.get("wave_height") is not None else None
        except Exception as e:
            _failed.append("marine_parse:" + str(e))

        pressure_drop = None
        try:
            ps = [p for p in ((atm or {}).get("hourly", {}) or {}).get("surface_pressure", []) if p is not None]
            if len(ps) >= 7:
                pressure_drop = round(float(ps[0]) - min(ps[:24]), 2)
        except Exception as e:
            _failed.append("atmos_parse:" + str(e))

        anomalies = []
        score = 0.0
        if rate_ratio >= 1.5:
            anomalies.append(f"Global event rate is {rate_ratio}x the previous 24-hour window, indicating an accelerating sequence."); score += 2.0
        if swarms:
            anomalies.append(f"{len(swarms)} spatial swarm cluster(s) detected with 6 or more events inside a 1.5 degree cell."); score += min(3.0, len(swarms) * 1.0)
        if shallow_pct >= 70.0:
            anomalies.append(f"{shallow_pct}% of the last 24 hours of events are shallower than 30 km, concentrating stress in the upper crust."); score += 1.5
        if kp_val is not None and kp_val >= 5.0:
            anomalies.append(f"Geomagnetic Kp index at {kp_val} indicates storm-level loading that can couple to lithospheric stress."); score += 1.0
        if wind_speed is not None and wind_speed >= 600.0:
            anomalies.append(f"Solar wind speed elevated at {wind_speed} km/s, raising magnetospheric compression."); score += 0.5
        if pressure_drop is not None and pressure_drop >= 12.0:
            anomalies.append(f"Rapid surface pressure fall of {pressure_drop} hPa over the reference region adds atmospheric load change."); score += 0.5
        if sst is not None and sst >= 29.0:
            anomalies.append(f"Sea surface temperature of {sst} C near the reference subduction margin signals ocean heat loading."); score += 0.5
        score = round(min(10.0, score), 1)
        risk = "Low" if score < 3 else "Moderate" if score < 6 else "Elevated"

        domain_reports = {
            "Dr. Lena Vance": f"Seismic baseline shows {len(events)} M2.5+ events over 7 days with {len(recent)} in the last 24 hours versus {len(prior)} in the prior day, a rate ratio of {rate_ratio}. {len(swarms)} swarm cluster(s) and {shallow_pct}% shallow-focus fraction were measured. {len(big)} events reached magnitude 5.0 or greater.",
            "Julian Rourke": f"Geomagnetic Kp is {kp_val if kp_val is not None else 'unavailable'}, solar wind speed {wind_speed if wind_speed is not None else 'unavailable'} km/s and plasma density {density if density is not None else 'unavailable'} per cubic centimeter. Values above Kp 5 warrant attention for lithospheric coupling.",
            "Marin Kai": f"Reference western Pacific sea surface temperature reads {sst if sst is not None else 'unavailable'} C with significant wave height {wave_h if wave_h is not None else 'unavailable'} m. Warm anomalies near trenches modify loading on the shallow megathrust.",
            "Dr. Aeris Caldwell": f"Surface pressure fall over the next 24 hours at the reference site is {pressure_drop if pressure_drop is not None else 'unavailable'} hPa. Rapid falls above 12 hPa represent meaningful atmospheric unloading transients.",
        }
        synthesis = (
            f"Cross-domain convergence score {score} out of 10 ({risk}). "
            f"{len(anomalies)} anomalous signal(s) across seismic, space weather, oceanic and atmospheric domains. "
            + ("No convergent precursor pattern is currently indicated." if not anomalies else " ".join(anomalies))
        )
        # Returns: {domain_reports: dict_str_str, convergence_score: float_0_to_10, risk_level: str, anomalies: [str], synthesis: str, swarms: [{lat: float, lon: float, event_count: int, max_magnitude: float, mean_depth_km: float, window_hours: float, region: str, rate_per_hour: float}], stats: {count_7d: int, count_24h: int, count_prior_24h: int, rate_ratio: float, shallow_pct: float_0_to_100, m5_plus_24h: int, kp_index: float_or_null, solar_wind_km_s: float_or_null, plasma_density: float_or_null, sst_c: float_or_null, wave_height_m: float_or_null, pressure_drop_hpa: float_or_null}, timestamp: str, status: str}
        return {"domain_reports": domain_reports, "convergence_score": score, "risk_level": risk, "anomalies": anomalies, "synthesis": synthesis, "swarms": swarms[:12], "stats": {"count_7d": len(events), "count_24h": len(recent), "count_prior_24h": len(prior), "rate_ratio": rate_ratio, "shallow_pct": shallow_pct, "m5_plus_24h": len(big), "kp_index": kp_val, "solar_wind_km_s": wind_speed, "plasma_density": density, "sst_c": sst, "wave_height_m": wave_h, "pressure_drop_hpa": pressure_drop}, "timestamp": datetime.now(timezone.utc).strftime("%m/%d %I:%M %p UTC"), "status": "ok" if events else "degraded"}
    except Exception:
        return {"domain_reports": {}, "convergence_score": 0.0, "risk_level": "Unknown", "anomalies": [], "synthesis": "Precursor analysis temporarily unavailable.", "swarms": [], "stats": {"count_7d": 0, "count_24h": 0, "count_prior_24h": 0, "rate_ratio": 0.0, "shallow_pct": 0.0, "m5_plus_24h": 0, "kp_index": None, "solar_wind_km_s": None, "plasma_density": None, "sst_c": None, "wave_height_m": None, "pressure_drop_hpa": None}, "timestamp": "", "status": "error"}


@router.get("/seismic/ai/risk_narrative")
async def seismic_ai_risk_narrative():
    import os, asyncio, httpx
    from pathlib import Path
    from datetime import datetime, timezone
    try:
        eq_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        vol_url = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")
        if "volcanoApi" not in vol_url:
            vol_url = "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes"
        swpc = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if "services.swpc.noaa.gov" not in swpc:
            swpc = "https://services.swpc.noaa.gov"
        _failed = []

        async def gj(u):
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(u)
            return r.json() if r.status_code == 200 else None

        async def fe():
            try:
                return await gj(eq_url)
            except Exception as e:
                _failed.append("usgs:" + str(e)); return None

        async def fv():
            try:
                return await gj(vol_url)
            except Exception as e:
                _failed.append("volcano:" + str(e)); return None

        async def fk():
            try:
                return await gj(swpc + "/products/noaa-planetary-k-index.json")
            except Exception as e:
                _failed.append("kp:" + str(e)); return None

        eq, vol, kp = await asyncio.gather(fe(), fv(), fk())
        feats = (eq or {}).get("features", []) or []
        now_ms = datetime.now(timezone.utc).timestamp() * 1000.0
        lines = []
        n24 = 0
        maxmag = 0.0
        maxplace = ""
        for f in feats:
            try:
                p = f.get("properties", {}) or {}
                g = (f.get("geometry", {}) or {}).get("coordinates", [0, 0, 0]) or [0, 0, 0]
                t = float(p.get("time") or 0)
                m = float(p.get("mag") or 0)
                if now_ms - t <= 86400000.0:
                    n24 += 1
                    if m > maxmag:
                        maxmag = m; maxplace = str(p.get("place") or "")
                if m >= 4.5 and len(lines) < 60:
                    lines.append(f"M{round(m,1)} depth {round(float(g[2] or 0),1)}km {p.get('place','')} at {datetime.utcfromtimestamp(t/1000.0).strftime('%m/%d %I:%M %p UTC')}")
            except Exception as e:
                _failed.append("eq_parse:" + str(e)); continue
        vlist = vol if isinstance(vol, list) else (vol or {}).get("volcanoes", []) or []
        vlines = []
        for v in vlist:
            try:
                al = str(v.get("alert_level") or v.get("alertLevel") or "Normal").lower()
                if al in ("warning", "watch", "advisory"):
                    vlines.append(f"{v.get('vname','Unknown')} alert={al} aviation={str(v.get('color_code') or v.get('colorCode') or 'green').lower()}")
            except Exception as e:
                _failed.append("vol_parse:" + str(e)); continue
        kp_val = None
        try:
            rows = [r for r in (kp or [])[1:] if r and len(r) > 1 and r[1] not in ("", None, "-")]
            if rows:
                kp_val = float(rows[-1][1])
        except Exception as e:
            _failed.append("kp_parse:" + str(e))

        data_block = (
            f"LIVE SEISMIC DATA (USGS M2.5+ 7-day feed)\nTotal 7-day events: {len(feats)}\nLast 24h events: {n24}\n"
            f"Largest 24h event: M{round(maxmag,2)} at {maxplace or 'none'}\nNotable M4.5+ events:\n" + ("\n".join(lines) if lines else "none") +
            f"\n\nVOLCANIC ALERTS ABOVE NORMAL:\n" + ("\n".join(vlines) if vlines else "none") +
            f"\n\nGEOMAGNETIC Kp INDEX: {kp_val if kp_val is not None else 'unavailable'}\nUTC now: {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}"
        )
        prompt = (
            data_block +
            "\n\nProduce a 72-hour seismic and volcanic risk assessment. Use these exact section headers: "
            "[SEISMIC PATTERN], [SWARM ASSESSMENT], [VOLCANIC RISK], [72H OUTLOOK], [CONFIDENCE], [WATCH ZONES]. "
            "When writing [WATCH ZONES], reference only real geographic regions, named fault systems, named subduction zones, "
            "named volcanic arcs, or named ocean basins with their approximate lat/lon bounding box. "
            "NEVER use invented alphanumeric codes like 'Sector 4-B' or 'Zone 9-C'. Cite the actual numbers provided. Plain English, no markdown symbols."
        )
        ppath = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_lena_vance.md"
        system = ppath.read_text(encoding="utf-8") if ppath.exists() else "You are Dr. Lena Vance, Geohazard Specialist focused on earthquake and volcano precursor detection."
        text = ""
        try:
            res = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"), prompt=prompt, system_instruction=system, persona_name="Dr. Lena Vance")
            text = (res.get("text", "") if isinstance(res, dict) else str(res)).strip()
        except Exception as e:
            _failed.append("llm:" + str(e))
        import re as _re
        text = _re.sub(r"\*\*(.*?)\*\*", r"\1", text)
        text = _re.sub(r"^#{1,6}\s+", "", text, flags=_re.MULTILINE)
        text = _re.sub(r"^[-*]\s+", "", text, flags=_re.MULTILINE)
        # Returns: {narrative: str, persona: str, model: str, events_7d: int, events_24h: int, active_volcanoes: int, generated_utc: str, status: str}
        return {"narrative": text or "Risk narrative could not be generated at this time. Live seismic data remains available above.", "persona": "Dr. Lena Vance", "model": os.getenv("QWEN_PLUS_MODEL", "qwen4-max"), "events_7d": len(feats), "events_24h": n24, "active_volcanoes": len(vlines), "generated_utc": datetime.now(timezone.utc).strftime("%m/%d %I:%M %p UTC"), "status": "ok" if text else "degraded"}
    except Exception:
        return {"narrative": "Risk narrative service temporarily unavailable.", "persona": "Dr. Lena Vance", "model": "", "events_7d": 0, "events_24h": 0, "active_volcanoes": 0, "generated_utc": "", "status": "error"}