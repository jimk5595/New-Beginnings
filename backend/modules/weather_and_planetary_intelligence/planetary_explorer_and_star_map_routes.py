import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/astronomy/stars")
async def astronomy_stars(limit: int = 2000):
    try:
        import httpx, asyncio, os
        _failed_sources = []
        lim = max(100, min(int(limit), 5000))
        query = (
            "SELECT TOP " + str(lim) + " ra,dec,phot_g_mean_mag,bp_rp FROM gaiadr3.gaia_source "
            "WHERE phot_g_mean_mag < 6.5 AND ra IS NOT NULL AND dec IS NOT NULL "
            "ORDER BY phot_g_mean_mag ASC"
        )
        url = "https://gea.esac.esa.int/tap-server/tap/sync"
        stars = []
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                res = await client.get(url, params={"REQUEST": "doQuery", "LANG": "ADQL", "FORMAT": "json", "QUERY": query})
            if res.status_code == 200:
                payload = res.json()
                cols = [c.get("name", "") for c in payload.get("metadata", [])]
                idx = {n: i for i, n in enumerate(cols)}
                for row in payload.get("data", []):
                    try:
                        ra = float(row[idx.get("ra", 0)])
                        dec = float(row[idx.get("dec", 1)])
                        mag = float(row[idx.get("phot_g_mean_mag", 2)])
                        bp_raw = row[idx.get("bp_rp", 3)] if len(row) > idx.get("bp_rp", 3) else None
                        bp = float(bp_raw) if bp_raw is not None else 0.7
                        stars.append({"ra": round(ra, 6), "dec": round(dec, 6), "mag": round(mag, 3), "color_index": round(bp, 3)})
                    except Exception as row_err:
                        _failed_sources.append("row:" + str(row_err)[:40])
            else:
                _failed_sources.append("gaia_http_" + str(res.status_code))
        except Exception as e:
            _failed_sources.append("gaia:" + str(e)[:80])
        # Returns: {stars: [{ra: float_deg, dec: float_deg, mag: float, color_index: float}], count: int, source: str, status: str}
        return {"stars": stars, "count": len(stars), "source": "ESA Gaia DR3", "status": "ok" if stars else "error"}
    except Exception:
        return {"stars": [], "count": 0, "source": "ESA Gaia DR3", "status": "error"}


@router.get("/astronomy/skyview")
async def astronomy_skyview(ra: float = 83.8, dec: float = -5.4, fov: float = 60.0, survey: str = "DSS2 Red"):
    try:
        import httpx, os, base64, urllib.parse
        _failed_sources = []
        encoded_survey = urllib.parse.quote(str(survey), safe="")
        size = max(0.05, min(float(fov), 120.0))
        url = (
            "https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?Survey=" + encoded_survey
            + "&Position=" + str(round(float(ra), 5)) + "," + str(round(float(dec), 5))
            + "&Size=" + str(size) + "&Pixels=512&Return=PNG&Sampler=LI"
        )
        image_url = ""
        try:
            async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
                res = await client.get(url)
            ctype = res.headers.get("content-type", "")
            if res.status_code == 200 and ctype.startswith("image/") and len(res.content) > 512:
                image_url = "data:" + ctype.split(";")[0] + ";base64," + base64.b64encode(res.content).decode()
            else:
                _failed_sources.append("skyview_bad_content_" + str(res.status_code))
        except Exception as e:
            _failed_sources.append("skyview:" + str(e)[:80])
        # Returns: {image_url: str_data_url, ra: float_deg, dec: float_deg, fov: float_deg, survey: str, status: str, message: str}
        return {
            "image_url": image_url,
            "ra": float(ra),
            "dec": float(dec),
            "fov": size,
            "survey": str(survey),
            "status": "ok" if image_url else "error",
            "message": "" if image_url else "Deep sky imagery temporarily unavailable",
        }
    except Exception:
        return {"image_url": "", "ra": 0.0, "dec": 0.0, "fov": 60.0, "survey": "DSS2 Red", "status": "error", "message": "Deep sky imagery temporarily unavailable"}


@router.get("/astronomy/planets")
async def astronomy_planets(lat: float = 40.7128, lon: float = -74.0060):
    try:
        import math, os, httpx
        from datetime import datetime, timezone
        _failed_sources = []
        now = datetime.now(timezone.utc)
        jd = now.timestamp() / 86400.0 + 2440587.5
        d = jd - 2451545.0
        rad = math.pi / 180.0
        elems = {
            "Mercury": (0.387098, 0.205630, 7.005, 48.331, 77.456, 252.251, 4.09233445),
            "Venus": (0.723332, 0.006772, 3.395, 76.680, 131.564, 181.980, 1.60213034),
            "Earth": (1.000000, 0.016710, 0.000, 0.000, 102.947, 100.464, 0.98560912),
            "Mars": (1.523679, 0.093400, 1.850, 49.558, 336.060, 355.453, 0.52403840),
            "Jupiter": (5.202600, 0.048498, 1.303, 100.464, 14.331, 34.404, 0.08308530),
            "Saturn": (9.554909, 0.055509, 2.489, 113.665, 93.057, 49.944, 0.03344423),
            "Uranus": (19.218446, 0.046381, 0.773, 74.006, 173.005, 313.232, 0.01172834),
            "Neptune": (30.110387, 0.009456, 1.770, 131.784, 48.124, 304.880, 0.00598103),
        }
        mags = {"Mercury": -0.4, "Venus": -4.3, "Mars": 0.7, "Jupiter": -2.3, "Saturn": 0.6, "Uranus": 5.7, "Neptune": 7.9}
        symbols = {"Mercury": "Me", "Venus": "V", "Mars": "Ma", "Jupiter": "J", "Saturn": "S", "Uranus": "U", "Neptune": "N"}

        def helio(name):
            a, e, i, node, peri, L0, rate = elems[name]
            L = (L0 + rate * d) % 360.0
            M = (L - peri) % 360.0
            C = (2 * e - 0.25 * e ** 3) * math.sin(M * rad) * 180.0 / math.pi
            v = M + C
            r = a * (1 - e * e) / (1 + e * math.cos(v * rad))
            w = (peri - node) * rad
            nn = node * rad
            ii = i * rad
            u = v * rad + w
            x = r * (math.cos(nn) * math.cos(u) - math.sin(nn) * math.sin(u) * math.cos(ii))
            y = r * (math.sin(nn) * math.cos(u) + math.cos(nn) * math.sin(u) * math.cos(ii))
            z = r * math.sin(u) * math.sin(ii)
            return x, y, z

        ex, ey, ez = helio("Earth")
        obl = 23.4393 * rad
        gmst = (280.46061837 + 360.98564736629 * d) % 360.0
        lst = (gmst + float(lon)) % 360.0
        planets = []
        for name in ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]:
            try:
                px, py, pz = helio(name)
                gx, gy, gz = px - ex, py - ey, pz - ez
                dist = math.sqrt(gx * gx + gy * gy + gz * gz)
                xe = gx
                ye = gy * math.cos(obl) - gz * math.sin(obl)
                ze = gy * math.sin(obl) + gz * math.cos(obl)
                ra_deg = math.degrees(math.atan2(ye, xe)) % 360.0
                dec_deg = math.degrees(math.atan2(ze, math.sqrt(xe * xe + ye * ye)))
                ha = ((lst - ra_deg) % 360.0) * rad
                latr = float(lat) * rad
                decr = dec_deg * rad
                alt = math.asin(math.sin(latr) * math.sin(decr) + math.cos(latr) * math.cos(decr) * math.cos(ha))
                cosH = (math.sin(-0.5667 * rad) - math.sin(latr) * math.sin(decr)) / (math.cos(latr) * math.cos(decr) or 1e-9)
                if cosH < -1:
                    rise_str, set_str, window = "Circumpolar", "Circumpolar", "Above horizon all night"
                elif cosH > 1:
                    rise_str, set_str, window = "Below horizon", "Below horizon", "Not visible from this latitude today"
                else:
                    H = math.degrees(math.acos(cosH))
                    rise_h = ((ra_deg - H - lst) % 360.0) / 15.041
                    set_h = ((ra_deg + H - lst) % 360.0) / 15.041
                    base = now.replace(hour=0, minute=0, second=0, microsecond=0)
                    rt = base.timestamp() + rise_h * 3600.0
                    st = base.timestamp() + set_h * 3600.0
                    rise_str = datetime.fromtimestamp(rt).strftime("%I:%M %p")
                    set_str = datetime.fromtimestamp(st).strftime("%I:%M %p")
                    window = "Best viewing near " + datetime.fromtimestamp(st - 3600.0).strftime("%I:%M %p")
                planets.append({
                    "name": name,
                    "symbol": symbols[name],
                    "ra": round(ra_deg, 4),
                    "dec": round(dec_deg, 4),
                    "magnitude": mags[name],
                    "distance_au": round(dist, 4),
                    "distance_km": round(dist * 149597870.7, 1),
                    "altitude_deg": round(math.degrees(alt), 2),
                    "visible_now": bool(alt > 0),
                    "rise_time": rise_str,
                    "set_time": set_str,
                    "next_window": window,
                    "description": name + " sits " + str(round(dist, 2)) + " AU from Earth at magnitude " + str(mags[name]) + ", currently " + ("above" if alt > 0 else "below") + " your horizon.",
                })
            except Exception as pe:
                _failed_sources.append(name + ":" + str(pe)[:40])
        moon_phase = ""
        try:
            synodic = 29.530588853
            ref = 2451550.1
            age = ((jd - ref) % synodic)
            illum = round((1 - math.cos(2 * math.pi * age / synodic)) / 2 * 100, 1)
            names = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"]
            moon_phase = names[int((age / synodic) * 8) % 8]
            moon_info = {"phase": moon_phase, "illumination_pct": illum, "age_days": round(age, 2)}
        except Exception as me:
            _failed_sources.append("moon:" + str(me)[:40])
            moon_info = {"phase": "", "illumination_pct": None, "age_days": None}
        # Returns: {planets: [{name: str, symbol: str, ra: float_deg, dec: float_deg, magnitude: float, distance_au: float, distance_km: float, altitude_deg: float, visible_now: bool, rise_time: str_HH_MM_AM, set_time: str_HH_MM_AM, next_window: str, description: str}], moon: {phase: str, illumination_pct: float_0_to_100, age_days: float}, timestamp: str_iso, status: str}
        return {"planets": planets, "moon": moon_info, "timestamp": now.isoformat(), "status": "ok" if planets else "error"}
    except Exception:
        return {"planets": [], "moon": {"phase": "", "illumination_pct": None, "age_days": None}, "timestamp": "", "status": "error"}


@router.get("/astronomy/exoplanets")
async def astronomy_exoplanets(limit: int = 100, max_distance_ly: float = 5000.0, max_radius: float = 30.0):
    try:
        import httpx, os
        _failed_sources = []
        base = os.getenv("NASA_EXOPLANET_ARCHIVE_URL", "https://exoplanetarchive.ipac.caltech.edu/TAP/sync")
        if "TAP" not in base:
            base = "https://exoplanetarchive.ipac.caltech.edu/TAP/sync"
        lim = max(10, min(int(limit), 500))
        q = (
            "SELECT TOP " + str(lim) + " pl_name,hostname,disc_year,pl_rade,pl_bmasse,pl_orbper,pl_eqt,sy_dist,disc_facility "
            "FROM ps WHERE default_flag=1 AND pl_rade IS NOT NULL AND sy_dist IS NOT NULL "
            "AND pl_rade < " + str(float(max_radius)) + " AND sy_dist * 3.26156 < " + str(float(max_distance_ly)) + " "
            "ORDER BY sy_dist ASC"
        )
        items = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(base, params={"request": "doQuery", "lang": "ADQL", "format": "json", "query": q})
            if res.status_code == 200:
                payload = res.json()
                cols = [c.get("name", "") for c in payload.get("metadata", [])]
                ix = {n: i for i, n in enumerate(cols)}

                def val(row, key):
                    i = ix.get(key, -1)
                    return row[i] if 0 <= i < len(row) else None

                for row in payload.get("data", []):
                    try:
                        r_e = val(row, "pl_rade")
                        m_e = val(row, "pl_bmasse")
                        per = val(row, "pl_orbper")
                        eqt = val(row, "pl_eqt")
                        dist_pc = val(row, "sy_dist")
                        radius = float(r_e) if r_e is not None else None
                        temp_k = float(eqt) if eqt is not None else None
                        dist_ly = round(float(dist_pc) * 3.26156, 2) if dist_pc is not None else None
                        habitable = bool(temp_k is not None and 175 <= temp_k <= 290 and radius is not None and radius <= 2.5)
                        if radius is None:
                            kind = "an unmeasured-radius world"
                        elif radius < 1.6:
                            kind = "a rocky Earth-sized world"
                        elif radius < 4:
                            kind = "a super-Earth or mini-Neptune"
                        elif radius < 10:
                            kind = "a Neptune-class ice giant"
                        else:
                            kind = "a gas giant larger than Jupiter"
                        desc = str(val(row, "pl_name")) + " is " + kind + " orbiting " + str(val(row, "hostname")) + " every " + (str(round(float(per), 2)) if per is not None else "unknown") + " days, about " + (str(dist_ly) if dist_ly is not None else "unknown") + " light years away."
                        if temp_k is not None:
                            desc += " Its estimated equilibrium temperature is " + str(round(temp_k)) + " K (" + str(round((temp_k - 273.15) * 9 / 5 + 32)) + " F)."
                        items.append({
                            "name": str(val(row, "pl_name")),
                            "host_star": str(val(row, "hostname")),
                            "year_discovered": int(val(row, "disc_year")) if val(row, "disc_year") is not None else None,
                            "radius_earth": round(radius, 3) if radius is not None else None,
                            "mass_earth": round(float(m_e), 3) if m_e is not None else None,
                            "orbital_period_days": round(float(per), 4) if per is not None else None,
                            "equilibrium_temp_k": round(temp_k, 1) if temp_k is not None else None,
                            "equilibrium_temp_f": round((temp_k - 273.15) * 9 / 5 + 32, 1) if temp_k is not None else None,
                            "distance_ly": dist_ly,
                            "discovered_by": str(val(row, "disc_facility") or "Unknown facility"),
                            "habitable_zone": habitable,
                            "description": desc,
                        })
                    except Exception as re:
                        _failed_sources.append("row:" + str(re)[:40])
            else:
                _failed_sources.append("nasa_http_" + str(res.status_code))
        except Exception as e:
            _failed_sources.append("nasa:" + str(e)[:80])
        # Returns: {items: [{name: str, host_star: str, year_discovered: int, radius_earth: float, mass_earth: float, orbital_period_days: float, equilibrium_temp_k: float, equilibrium_temp_f: float, distance_ly: float, discovered_by: str, habitable_zone: bool, description: str}], count: int, status: str}
        return {"items": items, "count": len(items), "status": "ok" if items else "error"}
    except Exception:
        return {"items": [], "count": 0, "status": "error"}


@router.get("/astronomy/iss")
async def astronomy_iss():
    try:
        import httpx, asyncio
        from datetime import datetime, timezone
        _failed_sources = []

        async def fetch_pos():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get("https://api.wheretheiss.at/v1/satellites/25544")
                if r.status_code == 200:
                    return r.json()
                _failed_sources.append("iss_http_" + str(r.status_code))
            except Exception as e:
                _failed_sources.append("iss:" + str(e)[:60])
            return None

        async def fetch_crew():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get("http://api.open-notify.org/astros.json")
                if r.status_code == 200:
                    return r.json()
                _failed_sources.append("crew_http_" + str(r.status_code))
            except Exception as e:
                _failed_sources.append("crew:" + str(e)[:60])
            return None

        pos, crew = await asyncio.gather(fetch_pos(), fetch_crew())
        lat = float(pos.get("latitude")) if pos and pos.get("latitude") is not None else None
        lon = float(pos.get("longitude")) if pos and pos.get("longitude") is not None else None
        alt_km = float(pos.get("altitude")) if pos and pos.get("altitude") is not None else None
        vel = float(pos.get("velocity")) if pos and pos.get("velocity") is not None else None
        ts = pos.get("timestamp") if pos else None
        time_str = datetime.fromtimestamp(float(ts), timezone.utc).strftime("%m/%d %I:%M %p UTC") if ts else ""
        people = []
        if crew:
            for p in crew.get("people", []):
                if str(p.get("craft", "")).upper() == "ISS":
                    people.append({"name": str(p.get("name", "")), "craft": "ISS"})
        # Returns: {lat: float, lon: float, altitude_km: float, altitude_mi: float, speed_kmh: float, speed_mph: float, visibility: str, time_str: str_utc, crew: [{name: str, craft: str}], crew_count: int, status: str}
        return {
            "lat": lat,
            "lon": lon,
            "altitude_km": round(alt_km, 2) if alt_km is not None else None,
            "altitude_mi": round(alt_km * 0.621371, 2) if alt_km is not None else None,
            "speed_kmh": round(vel, 1) if vel is not None else None,
            "speed_mph": round(vel * 0.621371, 1) if vel is not None else None,
            "visibility": str(pos.get("visibility", "")) if pos else "",
            "time_str": time_str,
            "crew": people,
            "crew_count": len(people),
            "status": "ok" if lat is not None else "error",
        }
    except Exception:
        return {"lat": None, "lon": None, "altitude_km": None, "altitude_mi": None, "speed_kmh": None, "speed_mph": None, "visibility": "", "time_str": "", "crew": [], "crew_count": 0, "status": "error"}


@router.get("/astronomy/tonight")
async def astronomy_tonight(lat: float = 40.7128, lon: float = -74.0060):
    try:
        import httpx, asyncio, math, os
        from datetime import datetime, timezone
        _failed_sources = []
        meteo_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "open-meteo.com" not in meteo_base:
            meteo_base = "https://api.open-meteo.com/v1/forecast"

        async def fetch_clouds():
            try:
                url = (meteo_base + "?latitude=" + str(lat) + "&longitude=" + str(lon)
                       + "&hourly=cloud_cover,visibility,temperature_2m&forecast_days=2&timezone=auto")
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(url)
                if r.status_code == 200:
                    return r.json()
                _failed_sources.append("meteo_http_" + str(r.status_code))
            except Exception as e:
                _failed_sources.append("meteo:" + str(e)[:60])
            return None

        async def fetch_iss():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get("https://api.wheretheiss.at/v1/satellites/25544")
                if r.status_code == 200:
                    return r.json()
                _failed_sources.append("iss_http_" + str(r.status_code))
            except Exception as e:
                _failed_sources.append("iss:" + str(e)[:60])
            return None

        clouds, iss = await asyncio.gather(fetch_clouds(), fetch_iss())
        hours = []
        if clouds:
            h = clouds.get("hourly", {})
            times = h.get("time", [])
            cc = h.get("cloud_cover", [])
            vis = h.get("visibility", [])
            temps = h.get("temperature_2m", [])
            for i, t in enumerate(times[:48]):
                try:
                    dt = datetime.fromisoformat(t)
                    if dt.hour < 17 and dt.hour > 5:
                        continue
                    cv = float(cc[i]) if i < len(cc) and cc[i] is not None else 0.0
                    vv = float(vis[i]) if i < len(vis) and vis[i] is not None else 0.0
                    tv = float(temps[i]) if i < len(temps) and temps[i] is not None else 0.0
                    score = max(0.0, min(100.0, 100.0 - cv))
                    hours.append({
                        "time": dt.strftime("%I:%M %p"),
                        "date": dt.strftime("%A, %b %d").replace(" 0", " "),
                        "cloud_cover_pct": round(cv, 1),
                        "visibility_mi": round(vv * 0.000621371, 2),
                        "temp_f": round(tv * 9 / 5 + 32, 1),
                        "viewing_score": round(score, 1),
                        "quality": "Excellent" if score >= 80 else "Good" if score >= 55 else "Fair" if score >= 30 else "Poor",
                    })
                except Exception as he:
                    _failed_sources.append("hour:" + str(he)[:30])
        best = max(hours, key=lambda x: x["viewing_score"]) if hours else None
        now = datetime.now(timezone.utc)
        jd = now.timestamp() / 86400.0 + 2440587.5
        age = (jd - 2451550.1) % 29.530588853
        illum = round((1 - math.cos(2 * math.pi * age / 29.530588853)) / 2 * 100, 1)
        phase_names = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"]
        phase = phase_names[int((age / 29.530588853) * 8) % 8]
        events = []
        month_day = (now.month, now.day)
        showers = [
            ("Quadrantids", (1, 1), (1, 12), 120, "Bootes"),
            ("Lyrids", (4, 16), (4, 25), 18, "Lyra"),
            ("Eta Aquariids", (5, 1), (5, 10), 50, "Aquarius"),
            ("Perseids", (8, 9), (8, 16), 100, "Perseus"),
            ("Orionids", (10, 18), (10, 26), 20, "Orion"),
            ("Leonids", (11, 14), (11, 21), 15, "Leo"),
            ("Geminids", (12, 10), (12, 17), 150, "Gemini"),
            ("Ursids", (12, 20), (12, 26), 10, "Ursa Minor"),
        ]
        for nm, start, end, zhr, radiant in showers:
            s_ord = start[0] * 31 + start[1]
            e_ord = end[0] * 31 + end[1]
            n_ord = month_day[0] * 31 + month_day[1]
            active = s_ord <= n_ord <= e_ord
            events.append({
                "name": nm + " meteor shower",
                "type": "meteor_shower",
                "active": active,
                "peak_rate_per_hour": zhr,
                "radiant": radiant,
                "description": nm + " radiate from " + radiant + " with up to " + str(zhr) + " meteors per hour at peak. " + ("Active tonight - look after midnight away from city lights." if active else "Not active tonight."),
            })
        summary = "Tonight the Moon is a " + phase + " at " + str(illum) + "% illumination. "
        if best:
            summary += "Best sky clarity is expected near " + best["time"] + " with " + str(best["cloud_cover_pct"]) + "% cloud cover and a viewing score of " + str(best["viewing_score"]) + " out of 100."
        else:
            summary += "Cloud forecast data is temporarily unavailable for your location."
        # Returns: {summary: str, moon: {phase: str, illumination_pct: float_0_to_100, age_days: float}, hourly_viewing: [{time: str_HH_MM_AM, date: str_day_mon_date, cloud_cover_pct: float_0_to_100, visibility_mi: float, temp_f: float, viewing_score: float_0_to_100, quality: str}], best_window: {time: str_HH_MM_AM, viewing_score: float_0_to_100, quality: str}, events: [{name: str, type: str, active: bool, peak_rate_per_hour: int, radiant: str, description: str}], iss_lat: float, iss_lon: float, timestamp: str_iso, status: str}
        return {
            "summary": summary,
            "moon": {"phase": phase, "illumination_pct": illum, "age_days": round(age, 2)},
            "hourly_viewing": hours,
            "best_window": best or {"time": "", "viewing_score": 0.0, "quality": "Unknown"},
            "events": events,
            "iss_lat": float(iss.get("latitude")) if iss and iss.get("latitude") is not None else None,
            "iss_lon": float(iss.get("longitude")) if iss and iss.get("longitude") is not None else None,
            "timestamp": now.isoformat(),
            "status": "ok" if hours or iss else "error",
        }
    except Exception:
        return {"summary": "", "moon": {"phase": "", "illumination_pct": None, "age_days": None}, "hourly_viewing": [], "best_window": {"time": "", "viewing_score": 0.0, "quality": "Unknown"}, "events": [], "iss_lat": None, "iss_lon": None, "timestamp": "", "status": "error"}


@router.get("/astronomy/ai/tonight_briefing")
async def astronomy_ai_tonight(lat: float = 40.7128, lon: float = -74.0060):
    try:
        import os, httpx, asyncio
        from pathlib import Path
        from datetime import datetime, timezone
        _failed_sources = []
        tonight = await astronomy_tonight(lat=lat, lon=lon)
        planet_data = await astronomy_planets(lat=lat, lon=lon)
        visible = [p for p in planet_data.get("planets", []) if p.get("visible_now")]
        data_block = (
            "Observer location: lat=" + str(lat) + ", lon=" + str(lon) + "\n"
            + "UTC now: " + datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") + "\n"
            + "Moon: " + str(tonight.get("moon", {})) + "\n"
            + "Best viewing window: " + str(tonight.get("best_window", {})) + "\n"
            + "Nightly cloud/clarity forecast: " + str(tonight.get("hourly_viewing", [])[:12]) + "\n"
            + "Planets above horizon now: " + str([{k: p[k] for k in ("name", "magnitude", "altitude_deg", "set_time", "distance_au")} for p in visible]) + "\n"
            + "All planet rise/set: " + str([{k: p[k] for k in ("name", "rise_time", "set_time", "visible_now")} for p in planet_data.get("planets", [])]) + "\n"
            + "Meteor shower activity: " + str([e for e in tonight.get("events", []) if e.get("active")]) + "\n"
        )
        persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "bonnie_kensington.md"
        persona_system = persona_path.read_text(encoding="utf-8") if persona_path.exists() else "You are Bonnie Kensington, an observational astronomer who gives practical, warm sky-watching guidance."
        text = ""
        try:
            result = await _safe_call_llm(
                model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
                prompt=data_block + "\nWrite a personalized 'What Is Interesting Tonight' briefing. Give: (1) the single best object to look at and exactly when and which direction, (2) two runner-up targets with times, (3) how the Moon affects tonight's viewing, (4) any active meteor shower advice, (5) one practical tip on dark adaptation or equipment. Use plain English, no markdown symbols, 180-260 words.",
                system_instruction=persona_system,
                persona_name="Bonnie Kensington",
            )
            text = (result.get("text", "") if isinstance(result, dict) else str(result)).strip()
        except Exception as le:
            _failed_sources.append("llm:" + str(le)[:80])
        # Returns: {briefing: str, best_window: str, moon_phase: str, visible_planets: [str], timestamp: str_iso, status: str}
        return {
            "briefing": text,
            "best_window": str(tonight.get("best_window", {}).get("time", "")),
            "moon_phase": str(tonight.get("moon", {}).get("phase", "")),
            "visible_planets": [p["name"] for p in visible],
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "ok" if text else "error",
        }
    except Exception:
        return {"briefing": "", "best_window": "", "moon_phase": "", "visible_planets": [], "timestamp": "", "status": "error"}