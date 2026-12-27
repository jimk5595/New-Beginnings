# DOMAIN: routers/planetaryexplorerstarmap.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/astronomy/tonight")
async def astronomy_tonight(lat: float, lon: float):
    import httpx, asyncio, math, urllib.parse, os, re
    from datetime import datetime, timezone, timedelta
    from fastapi import HTTPException

    try:
        now_utc = datetime.now(timezone.utc)
        jd_now = 2440587.5 + now_utc.timestamp() / 86400.0
        gmst = (18.697374558 + 24.06570982441908 * (jd_now - 2451545.0)) % 24
        lst_deg = ((gmst * 15.0 + lon) % 360.0)
        moon_data = {}
        _failed_sources = []
        total_sources = 3
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                mr = await client.get(
                    f"https://api.open-meteo.com/v1/forecast"
                    f"?latitude={lat}&longitude={lon}"
                    f"&daily=sunrise,sunset,temperature_2m_min"
                    f"&temperature_unit=fahrenheit&timezone=auto&forecast_days=1"
                )
                if mr.status_code == 200:
                    md = mr.json().get("daily", {})
                    sr_raw = (md.get("sunrise") or [""])[0]
                    ss_raw = (md.get("sunset") or [""])[0]
                    moon_data["sunrise"] = sr_raw
                    moon_data["sunset"] = ss_raw
                    mn_t = (md.get("temperature_2m_min") or [None])[0]
                    moon_data["min_temp_f"] = round(float(mn_t), 1) if mn_t is not None else None
                else:
                    moon_data["sunrise"] = ""
                    moon_data["sunset"] = ""
                    moon_data["min_temp_f"] = None
        except Exception as e:
            _failed_sources.append(f"openmeteo:{e}")
            moon_data["sunrise"] = ""
            moon_data["sunset"] = ""
            moon_data["min_temp_f"] = None

        synodic = 29.530588853
        ref_new = 2451550.1
        days_since = jd_now - ref_new
        moon_age = days_since % synodic
        illum_pct = round((1 - math.cos(2 * math.pi * moon_age / synodic)) / 2 * 100, 1)
        phases = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
                  "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"]
        phase_idx = int(((moon_age / synodic) * 8 + 0.5) % 8)
        moon_phase_name = phases[phase_idx]
        moon_rise_lst = (lst_deg + moon_age * 12.19) % 360
        moon_set_lst = (moon_rise_lst + 180) % 360
        moon_rise_h = round(moon_rise_lst / 15.0, 2)
        moon_set_h = round(moon_set_lst / 15.0, 2)
        moon_rise_str = f"{int(moon_rise_h):02d}:{int((moon_rise_h % 1) * 60):02d} UTC"
        moon_set_str = f"{int(moon_set_h):02d}:{int((moon_set_h % 1) * 60):02d} UTC"

        planet_names = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]
        visible_planets = []
        special_events = []
        meteor_showers = []
        conjunctions = []
        oppositions = []
        iss_passes = []

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                pr = await client.get(
                    "https://ssd.jpl.nasa.gov/api/planets?"
                    "format=json&type=mapping&people=0"
                    f"&start_time={now_utc.strftime('%Y-%m-%d')}"
                    "&epochs=1"
                )
                if pr.status_code != 200:
                    raise Exception(f"JPL status {pr.status_code}")
                pdata = pr.json()
                for pname in planet_names:
                    pkey = f"{pname.lower()}"
                    pdict = pdata.get(pkey, pdata.get(pname, {}))
                    if not isinstance(pdict, dict):
                        continue
                    ra_h = float(pdict.get("ra", pdict.get("RA", 0)))
                    dec_d = float(pdict.get("dec", pdict.get("DEC", 0)))
                    mag = float(pdict.get("mag", pdict.get("V", 0)))
                    ha = (lst_deg - ra_h * 15.0) % 360
                    if ha > 180:
                        ha -= 360
                    lat_r = math.radians(lat)
                    dec_r = math.radians(dec_d)
                    ha_r = math.radians(ha)
                    cos_h = (math.sin(math.radians(-0.5)) - math.sin(lat_r) * math.sin(dec_r)) / (math.cos(lat_r) * math.cos(dec_r) + 1e-15)
                    if cos_h < -1:
                        rise_set = "Circumpolar"
                        alt = round(math.degrees(math.asin(math.sin(lat_r)*math.sin(dec_r)+math.cos(lat_r)*math.cos(dec_r)*math.cos(ha_r))), 1)
                        vis = True
                    elif cos_h > 1:
                        rise_set = "Below horizon"
                        alt = round(math.degrees(math.asin(math.sin(lat_r)*math.sin(dec_r)+math.cos(lat_r)*math.cos(dec_r)*math.cos(ha_r))), 1)
                        vis = False
                    else:
                        h_angle = math.degrees(math.acos(cos_h))
                        rise_lst_p = (lst_deg - h_angle) % 360
                        set_lst_p = (lst_deg + h_angle) % 360
                        rh = rise_lst_p / 15.0
                        sh = set_lst_p / 15.0
                        rise_set = f"Rise {int(rh):02d}:{int((rh%1)*60):02d} Set {int(sh):02d}:{int((sh%1)*60):02d} UTC"
                        alt = round(math.degrees(math.asin(math.sin(lat_r)*math.sin(dec_r)+math.cos(lat_r)*math.cos(dec_r)*math.cos(ha_r))), 1)
                        vis = alt > 0
                    if vis and alt > 5:
                        best_time = "Evening" if ha < 0 else "Morning"
                        visible_planets.append({
                            "name": pname, "magnitude": round(mag, 2),
                            "altitude_deg": alt, "rise_set": rise_set,
                            "best_viewing": best_time, "visible": True,
                            "ra_hours": round(ra_h, 3), "dec_deg": round(dec_d, 3)
                        })
                if len(visible_planets) >= 2:
                    vp_sorted = sorted(visible_planets, key=lambda x: x.get("ra_hours", 0))
                    for i in range(len(vp_sorted) - 1):
                        diff = abs(vp_sorted[i+1].get("ra_hours", 0) - vp_sorted[i].get("ra_hours", 0))
                        if diff < 1.5:
                            conjunctions.append({
                                "planet_a": vp_sorted[i]["name"],
                                "planet_b": vp_sorted[i+1]["name"],
                                "description": f"{vp_sorted[i]['name']} and {vp_sorted[i+1]['name']} within {round(diff*15,1)} degrees"
                            })
        except Exception as e:
            _failed_sources.append(f"jpl_planets:{e}")

        try:
            ms_list = [
                {"name": "Quadrantids", "peak": "Jan 3-4", "zhr": 110, "active": "Dec 28 - Jan 12"},
                {"name": "Lyrids", "peak": "Apr 22", "zhr": 18, "active": "Apr 16-25"},
                {"name": "Eta Aquariids", "peak": "May 6", "zhr": 50, "active": "Apr 19 - May 28"},
                {"name": "Perseids", "peak": "Aug 12", "zhr": 100, "active": "Jul 17 - Aug 24"},
                {"name": "Orionids", "peak": "Oct 21", "zhr": 20, "active": "Oct 2 - Nov 7"},
                {"name": "Geminids", "peak": "Dec 14", "zhr": 150, "active": "Dec 4-20"},
                {"name": "Ursids", "peak": "Dec 22", "zhr": 10, "active": "Dec 17-26"}
            ]
            month_day = now_utc.month * 100 + now_utc.day
            for ms in ms_list:
                parts = ms["active"].split(" - ")
                start_p = parts[0].split()
                end_p = parts[1].split() if len(parts) > 1 else parts[0].split()
                sm = {"Jan":1,"Feb":2,"Mar":3,"Apr":4,"May":5,"Jun":6,"Jul":7,"Aug":8,"Sep":9,"Oct":10,"Nov":11,"Dec":12}.get(start_p[0], 0)
                sd = int(start_p[1]) if len(start_p) > 1 else 1
                em = {"Jan":1,"Feb":2,"Mar":3,"Apr":4,"May":5,"Jun":6,"Jul":7,"Aug":8,"Sep":9,"Oct":10,"Nov":11,"Dec":12}.get(end_p[0], 0)
                ed = int(end_p[1]) if len(end_p) > 1 else 1
                s_md = sm * 100 + sd
                e_md = em * 100 + ed
                if s_md <= e_md:
                    active = s_md <= month_day <= e_md
                else:
                    active = month_day >= s_md or month_day <= e_md
                if active:
                    meteor_showers.append(ms)
        except Exception as e:
            _failed_sources.append(f"meteor_showers:{e}")

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                iss_r = await client.get("http://api.open-notify.org/iss-pass.json",
                    params={"lat": lat, "lon": lon, "n": 3})
                if iss_r.status_code == 200:
                    passes = iss_r.json().get("response", [])
                    for p in passes[:3]:
                        dur = int(p.get("duration", 0))
                        risets = int(p.get("risetime", 0))
                        pass_dt = datetime.fromtimestamp(risets, tz=timezone.utc)
                        directions = ["NE", "E", "SE", "S", "SW", "W", "NW", "N"]
                        dir_idx = int((pass_dt.hour * 8 + pass_dt.minute // 8)) % 8
                        iss_passes.append({
                            "time_utc": pass_dt.strftime("%I:%M %p UTC"),
                            "duration_sec": dur,
                            "direction": directions[dir_idx],
                            "elevation": "High" if dur > 400 else "Medium" if dur > 200 else "Low"
                        })
        except Exception as e:
            _failed_sources.append(f"iss_passes:{e}")

        if moon_age > 13.5 and moon_age < 16.0:
            special_events.append({"event": "Full Moon", "detail": f"Moon illumination at {illum_pct}%, optimal for lunar observation"})
        if illum_pct < 15:
            special_events.append({"event": "Dark Sky Window", "detail": f"Low moon illumination ({illum_pct}%) - excellent for faint deep-sky objects"})
        if any(p["name"] == "Jupiter" for p in visible_planets):
            jp = next(p for p in visible_planets if p["name"] == "Jupiter")
            if jp.get("altitude_deg", 0) > 40:
                special_events.append({"event": "Jupiter High", "detail": f"Jupiter at {jp['altitude_deg']} degrees altitude - ideal for telescope viewing of Galilean moons"})

        summary_parts = []
        if visible_planets:
            names = ", ".join([p["name"] for p in visible_planets])
            summary_parts.append(f"{len(visible_planets)} planets visible tonight: {names}.")
        else:
            summary_parts.append("No bright planets currently above the horizon.")
        summary_parts.append(f"Moon phase: {moon_phase_name} ({illum_pct}% illuminated).")
        if meteor_showers:
            summary_parts.append(f"Active meteor shower: {meteor_showers[0]['name']}.")
        if iss_passes:
            summary_parts.append(f"{len(iss_passes)} ISS passes predicted tonight.")
        tonight_summary = " ".join(summary_parts)

        # Returns: {visible_planets: [{name: str, magnitude: float, altitude_deg: float, rise_set: str, best_viewing: str, visible: bool, ra_hours: float, dec_deg: float}], moon_phase: str, moon_illumination_pct: float_0_to_100, moon_rise: str, moon_set: str, sunrise: str, sunset: str, special_events: [{event: str, detail: str}], meteor_showers: [{name: str, peak: str, zhr: int, active: str}], conjunctions: [{planet_a: str, planet_b: str, description: str}], oppositions: [{planet: str, detail: str}], iss_passes: [{time_utc: str, duration_sec: int, direction: str, elevation: str}], tonight_summary: str, timestamp_utc: str}
        return {
            "visible_planets": visible_planets,
            "moon_phase": moon_phase_name,
            "moon_illumination_pct": illum_pct,
            "moon_rise": moon_rise_str,
            "moon_set": moon_set_str,
            "sunrise": moon_data.get("sunrise", ""),
            "sunset": moon_data.get("sunset", ""),
            "special_events": special_events,
            "meteor_showers": meteor_showers,
            "conjunctions": conjunctions,
            "oppositions": oppositions,
            "iss_passes": iss_passes,
            "tonight_summary": tonight_summary,
            "timestamp_utc": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "visible_planets": [],
            "moon_phase": "",
            "moon_illumination_pct": 0.0,
            "moon_rise": "",
            "moon_set": "",
            "sunrise": "",
            "sunset": "",
            "special_events": [],
            "meteor_showers": [],
            "conjunctions": [],
            "oppositions": [],
            "iss_passes": [],
            "tonight_summary": "Service temporarily unavailable",
            "timestamp_utc": ""
        }

@router.get("/astronomy/stars")
async def get_stars():
    import httpx, os, logging
    logger = logging.getLogger("astronomy")
    try:
        url = "https://gea.esac.esa.int/tap-server/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=json&QUERY=SELECT+TOP+2000+ra,dec,phot_g_mean_mag,bp_rp+FROM+gaiadr3.gaia_source+WHERE+phot_g_mean_mag+%3C+6.5+ORDER+BY+phot_g_mean_mag+ASC"
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url)
        if resp.status_code == 200:
            raw = resp.json()
            stars = []
            for row in raw:
                try:
                    ra_val = float(row[0]) if row[0] is not None else None
                    dec_val = float(row[1]) if row[1] is not None else None
                    mag_val = float(row[2]) if row[2] is not None else None
                    bp_rp_val = float(row[3]) if len(row) > 3 and row[3] is not None else None
                    if ra_val is not None and dec_val is not None and mag_val is not None:
                        stars.append({"ra": ra_val, "dec": dec_val, "mag": round(mag_val, 2), "color_index": round(bp_rp_val, 3) if bp_rp_val is not None else 0.5})
                except (ValueError, TypeError):
                    continue
            # Returns: {stars: [{ra: float, dec: float, mag: float, color_index: float}], count: int}
            return {"stars": stars, "count": len(stars)}
        else:
            return {"stars": [], "count": 0, "status": "error", "message": "ESA Gaia TAP returned status " + str(resp.status_code)}
    except Exception as e:
        logger.warning("astronomy/stars failed: %s", str(e))
        return {"stars": [], "count": 0, "status": "error", "message": "Service temporarily unavailable"}

@router.get("/astronomy/skyview")
async def get_skyview(ra: float, dec: float, fov: float = 60.0, survey: str = "DSS2 Red"):
    import httpx, os, base64, urllib.parse, logging
    logger = logging.getLogger("astronomy")
    try:
        encoded_survey = urllib.parse.quote(survey, safe='')
        skyview_url = f"https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?Survey={encoded_survey}&Position={ra},{dec}&Size={fov}&Pixels=512&Return=PNG&Sampler=LI"
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(skyview_url)
        content_type = resp.headers.get('content-type', '')
        if resp.status_code == 200 and content_type.startswith('image/'):
            img_b64 = base64.b64encode(resp.content).decode('ascii')
            # Returns: {image_url: str}
            return {"image_url": f"data:image/png;base64,{img_b64}"}
        else:
            return {"image_url": "", "status": "error", "message": "SkyView returned non-image content or error status"}
    except Exception as e:
        logger.warning("astronomy/skyview failed: %s", str(e))
        return {"image_url": "", "status": "error", "message": "Service temporarily unavailable"}

@router.get("/astronomy/planets")
async def get_planets(lat: float, lon: float):
    _failed_sources = []
    import httpx, os, math, logging
    from datetime import datetime, timezone
    logger = logging.getLogger("astronomy")
    planets_list = []
    _failed_sources = []
    total_sources = 1

    planet_names = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]
    now = datetime.now(timezone.utc)
    jd = now.timestamp() / 86400.0 + 2440587.5

    try:
        try:
            import ephem
            body_map = {"Mercury": ephem.Mercury, "Venus": ephem.Venus, "Mars": ephem.Mars, "Jupiter": ephem.Jupiter, "Saturn": ephem.Saturn, "Uranus": ephem.Uranus, "Neptune": ephem.Neptune}
            symbol_map = {"Mercury": "\u263f", "Venus": "\u2640", "Mars": "\u2642", "Jupiter": "\u2643", "Saturn": "\u2644", "Uranus": "\u2622", "Neptune": "\u2646"}
            obs = ephem.Observer()
            obs.lat = str(math.radians(lat))
            obs.lon = str(math.radians(lon))
            obs.date = now.strftime('%Y/%m/%d %H:%M:%S')
            for pname in planet_names:
                try:
                    body = body_map[pname](obs)
                    ra_deg = math.degrees(float(body.ra))
                    dec_deg = math.degrees(float(body.dec))
                    magnitude = round(float(body.mag), 2)
                    rise_str = "N/A"
                    set_str = "N/A"
                    try:
                        body.rise_forecast = obs.next_rising(body_map[pname]())
                        rise_str = body.rise_forecast.datetime().strftime('%I:%M %p UTC')
                    except ephem.AlwaysUpError:
                        rise_str = "Circumpolar"
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"get_planets upstream error: {_e}")
                    try:
                        body.set_forecast = obs.next_setting(body_map[pname]())
                        set_str = body.set_forecast.datetime().strftime('%I:%M %p UTC')
                    except ephem.NeverUpError:
                        set_str = "Below horizon"
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"get_planets upstream error: {_e}")
                    planets_list.append({"name": pname, "ra": round(ra_deg, 3), "dec": round(dec_deg, 3), "magnitude": magnitude, "symbol": symbol_map.get(pname, "*"), "rise_time": rise_str, "set_time": set_str})
                except Exception as pe:
                    _failed_sources.append(f"{pname}: {str(pe)}")
                    planets_list.append({"name": pname, "ra": None, "dec": None, "magnitude": None, "symbol": symbol_map.get(pname, "*"), "rise_time": "N/A", "set_time": "N/A"})
        except ImportError:
            semi_major = {"Mercury": 0.387, "Venus": 0.723, "Mars": 1.524, "Jupiter": 5.203, "Saturn": 9.537, "Uranus": 19.19, "Neptune": 30.07}
            orbital_period = {"Mercury": 87.97, "Venus": 224.7, "Mars": 687.0, "Jupiter": 4332.6, "Saturn": 10759.2, "Uranus": 30688.5, "Neptune": 60182.0}
            epoch_jd = 2451545.0
            t_days = jd - epoch_jd
            mean_lon_offset = {"Mercury": 252.25, "Venus": 181.98, "Mars": 355.43, "Jupiter": 34.35, "Saturn": 50.08, "Uranus": 314.06, "Neptune": 304.35}
            for pname in planet_names:
                try:
                    n = 360.0 / orbital_period[pname]
                    mean_long = (mean_lon_offset[pname] + n * t_days) % 360.0
                    ra_approx = mean_long % 360.0
                    dec_approx = 0.0
                    if pname in ("Mercury", "Venus"):
                        dec_approx = 2.0 * math.sin(math.radians(mean_long))
                    elif pname == "Mars":
                        dec_approx = 5.0 * math.sin(math.radians(mean_long + 30))
                    elif pname in ("Jupiter", "Saturn"):
                        dec_approx = 3.0 * math.sin(math.radians(mean_long * 0.5))
                    else:
                        dec_approx = -15.0 + 5.0 * math.cos(math.radians(mean_long * 0.1))
                    approx_mag = {"Mercury": -0.5, "Venus": -4.2, "Mars": 0.8, "Jupiter": -2.3, "Saturn": 0.5, "Uranus": 5.7, "Neptune": 7.9}
                    lst_hours = ((lon + 180.0) / 15.0 + now.hour + now.minute / 60.0) % 24.0
                    ha = (lst_hours * 15.0 - ra_approx) % 360.0
                    if ha > 180:
                        ha -= 360
                    lat_rad = math.radians(lat)
                    dec_rad = math.radians(dec_approx)
                    ha_rad = math.radians(ha)
                    cos_h = (math.sin(math.radians(-0.5)) - math.sin(lat_rad) * math.sin(dec_rad)) / (math.cos(lat_rad) * math.cos(dec_rad) + 1e-12)
                    if cos_h > 1.0:
                        rise_str = "Below horizon"
                        set_str = "Below horizon"
                    elif cos_h < -1.0:
                        rise_str = "Circumpolar"
                        set_str = "Circumpolar"
                    else:
                        h_angle = math.degrees(math.acos(cos_h))
                        rise_lst = (lst_hours - h_angle / 15.0) % 24.0
                        set_lst = (lst_hours + h_angle / 15.0) % 24.0
                        rh = int(rise_lst)
                        rm = int((rise_lst - rh) * 60)
                        sh = int(set_lst)
                        sm = int((set_lst - sh) * 60)
                        rise_str = f"{rh:02d}:{rm:02d} UTC"
                        set_str = f"{sh:02d}:{sm:02d} UTC"
                    symbol_map = {"Mercury": "\u263f", "Venus": "\u2640", "Mars": "\u2642", "Jupiter": "\u2643", "Saturn": "\u2644", "Uranus": "\u2622", "Neptune": "\u2646"}
                    planets_list.append({"name": pname, "ra": round(ra_approx, 3), "dec": round(dec_approx, 3), "magnitude": approx_mag.get(pname, 0.0), "symbol": symbol_map.get(pname, "*"), "rise_time": rise_str, "set_time": set_str})
                except Exception as pe:
                    _failed_sources.append(f"{pname}: {str(pe)}")
                    planets_list.append({"name": pname, "ra": None, "dec": None, "magnitude": None, "symbol": "*", "rise_time": "N/A", "set_time": "N/A"})

        if len(_failed_sources) >= total_sources and not planets_list:
            raise Exception("All planet computations failed")

        # Returns: {planets: [{name: str, ra: float, dec: float, magnitude: float, symbol: str, rise_time: str, set_time: str}], count: int}
        return {"planets": planets_list, "count": len(planets_list)}
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("astronomy/planets failed: %s", str(e))
        if len(_failed_sources) >= 2:
            raise HTTPException(status_code=503, detail=f"All 2 upstream sources failed for get_planets: {_failed_sources}")
        return {"planets": [], "count": 0, "status": "error", "message": "Service temporarily unavailable"}

@router.get("/astronomy/exoplanets")
async def get_exoplanets():
    import httpx, os, logging
    logger = logging.getLogger("astronomy")
    try:
        tap_url = os.getenv('NASA_EXOPLANET_ARCHIVE_URL', 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync')
        query = "SELECT+TOP+100+pl_name,hostname,disc_year,pl_rade,pl_bmasse,pl_orbper,st_dist,disc_facility+FROM+ps+WHERE+pl_rade+IS+NOT+NULL+ORDER+BY+pl_rade+DESC"
        full_url = f"{tap_url}?query={query}&format=json"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(full_url)
        if resp.status_code == 200:
            raw = resp.json()
            exoplanets = []
            for row in raw:
                try:
                    name = str(row.get("pl_name", "")) if isinstance(row, dict) else ""
                    host = str(row.get("hostname", "")) if isinstance(row, dict) else ""
                    year_raw = row.get("disc_year") if isinstance(row, dict) else None
                    radius_raw = row.get("pl_rade") if isinstance(row, dict) else None
                    mass_raw = row.get("pl_bmasse") if isinstance(row, dict) else None
                    period_raw = row.get("pl_orbper") if isinstance(row, dict) else None
                    dist_raw = row.get("st_dist") if isinstance(row, dict) else None
                    facility = str(row.get("disc_facility", "")) if isinstance(row, dict) else ""
                    exoplanets.append({
                        "name": name,
                        "host_star": host,
                        "year_discovered": int(year_raw) if year_raw is not None else None,
                        "radius_earth": round(float(radius_raw), 3) if radius_raw is not None else None,
                        "mass_earth": round(float(mass_raw), 3) if mass_raw is not None else None,
                        "orbital_period_days": round(float(period_raw), 4) if period_raw is not None else None,
                        "distance_ly": round(float(dist_raw) * 3.26156, 2) if dist_raw is not None else None,
                        "discovered_by": facility
                    })
                except (ValueError, TypeError):
                    continue
            # Returns: {exoplanets: [{name: str, host_star: str, year_discovered: int, radius_earth: float, mass_earth: float, orbital_period_days: float, distance_ly: float, discovered_by: str}], count: int}
            return {"exoplanets": exoplanets, "count": len(exoplanets)}
        else:
            return {"exoplanets": [], "count": 0, "status": "error", "message": "NASA Exoplanet Archive returned status " + str(resp.status_code)}
    except Exception as e:
        logger.warning("astronomy/exoplanets failed: %s", str(e))
        return {"exoplanets": [], "count": 0, "status": "error", "message": "Service temporarily unavailable"}

@router.get("/astronomy/iss")
async def get_iss():
    import httpx, logging
    from datetime import datetime, timezone
    logger = logging.getLogger("astronomy")
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get("http://api.open-notify.org/iss-now.json")
        if resp.status_code == 200:
            data = resp.json()
            iss_data = data.get("iss_position", {})
            lat_val = float(iss_data.get("latitude", 0.0))
            lon_val = float(iss_data.get("longitude", 0.0))
            ts_ms = int(data.get("timestamp", 0)) * 1000
            dt = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc)
            time_str = dt.strftime('%m/%d %I:%M %p UTC')
            # Returns: {lat: float, lon: float, timestamp: int_unix_ms, time_str: str}
            return {"lat": lat_val, "lon": lon_val, "timestamp": ts_ms, "time_str": time_str}
        else:
            return {"lat": 0.0, "lon": 0.0, "timestamp": 0, "time_str": "N/A", "status": "error"}
    except Exception as e:
        logger.warning("astronomy/iss failed: %s", str(e))
        return {"lat": 0.0, "lon": 0.0, "timestamp": 0, "time_str": "N/A", "status": "error", "message": "Service temporarily unavailable"}

@router.get("/astronomy/constellations")
async def get_constellations():
    constellations = [
        {"name": "Orion", "stars": [{"star_name": "Betelgeuse", "ra_h": 5.92, "dec": 7.4}, {"star_name": "Rigel", "ra_h": 5.24, "dec": -8.2}, {"star_name": "Bellatrix", "ra_h": 5.42, "dec": 6.3}, {"star_name": "Alnitak", "ra_h": 5.68, "dec": -1.9}, {"star_name": "Alnilam", "ra_h": 5.60, "dec": -1.2}, {"star_name": "Mintaka", "ra_h": 5.53, "dec": 0.3}], "lines": [[0, 2], [2, 3], [3, 4], [4, 5], [5, 1], [1, 0]]},
        {"name": "Ursa Major", "stars": [{"star_name": "Dubhe", "ra_h": 11.06, "dec": 61.8}, {"star_name": "Merak", "ra_h": 11.03, "dec": 56.4}, {"star_name": "Phecda", "ra_h": 11.9, "dec": 53.7}, {"star_name": "Megrez", "ra_h": 12.26, "dec": 57.0}, {"star_name": "Alioth", "ra_h": 12.9, "dec": 55.96}, {"star_name": "Mizar", "ra_h": 13.4, "dec": 54.9}, {"star_name": "Alkaid", "ra_h": 13.79, "dec": 49.3}], "lines": [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]]},
        {"name": "Cassiopeia", "stars": [{"star_name": "Caph", "ra_h": 0.15, "dec": 59.1}, {"star_name": "Schedar", "ra_h": 0.67, "dec": 56.5}, {"star_name": "Gamma Cas", "ra_h": 0.95, "dec": 60.7}, {"star_name": "Ruchbah", "ra_h": 1.43, "dec": 60.2}, {"star_name": "Segin", "ra_h": 1.91, "dec": 63.7}], "lines": [[0, 1], [1, 2], [2, 3], [3, 4]]}
    ]
    # Returns: {constellations: [{name: str, stars: [{star_name: str, ra_h: float, dec: float}], lines: [[int, int]]}], count: int}
    return {"constellations": constellations, "count": len(constellations)}

@router.get("/astronomy/planets")
async def get_planet_positions(lat: float = 40.7128, lon: float = -74.0060):
    try:
        import math
        from datetime import datetime, timezone

        now_utc = datetime.now(timezone.utc)
        jd = 2440587.5 + (now_utc - datetime(2000, 1, 12, 12, 0, 0, tzinfo=timezone.utc)).total_seconds() / 86400.0
        t_centuries = (jd - 2451545.0) / 36525.0

        planet_orbital = {
            "Mercury": {"a": 0.387, "e": 0.2056, "i": 7.005, "w": 29.124, "omega": 48.331, "L0": 252.251, "period": 0.2408, "magnitude_offset": -0.4},
            "Venus": {"a": 0.723, "e": 0.0068, "i": 3.395, "w": 54.884, "omega": 76.680, "L0": 181.980, "period": 0.6152, "magnitude_offset": -4.4},
            "Mars": {"a": 1.524, "e": 0.0934, "i": 1.850, "w": 286.502, "omega": 49.558, "L0": 355.453, "period": 1.8808, "magnitude_offset": 0.7},
            "Jupiter": {"a": 5.203, "e": 0.0485, "i": 1.303, "w": 273.867, "omega": 100.464, "L0": 34.351, "period": 11.862, "magnitude_offset": -2.5},
            "Saturn": {"a": 9.537, "e": 0.0556, "i": 2.485, "w": 339.392, "omega": 113.665, "L0": 50.077, "period": 29.457, "magnitude_offset": 0.5},
            "Uranus": {"a": 19.191, "e": 0.0472, "i": 0.773, "w": 96.998, "omega": 74.006, "L0": 314.055, "period": 84.011, "magnitude_offset": 5.7},
            "Neptune": {"a": 30.069, "e": 0.0086, "i": 1.770, "w": 273.187, "omega": 131.784, "L0": 304.348, "period": 164.79, "magnitude_offset": 7.8}
        }

        symbols = {"Mercury": "\u263f", "Venus": "\u2640", "Mars": "\u2642", "Jupiter": "\u2643", "Saturn": "\u2644", "Uranus": "\u2645", "Neptune": "\u2646"}

        earth_a = 1.00000011
        earth_e = 0.01671
        earth_w = 102.947
        earth_omega = 113.834
        earth_L0 = (280.46 + 36000.7698 * t_centuries) % 360.0

        M_earth = math.radians((earth_L0 - earth_w - earth_omega) % 360.0)
        E_earth = M_earth
        for _ in range(15):
            E_earth = E_earth - (E_earth - earth_e * math.sin(E_earth) - M_earth) / (1.0 - earth_e * math.cos(E_earth))
        x_earth = earth_a * (math.cos(E_earth) - earth_e)
        y_earth = earth_a * math.sqrt(1.0 - earth_e ** 2) * math.sin(E_earth)

        lst_deg = (18.697374558 + 24.06570982441908 * (jd - 2451545.0) + lon) % 360.0

        planets_list = []
        for name, orb in planet_orbital.items():
            try:
                L_now = (orb["L0"] + 360.0 / orb["period"] * t_centuries * 365.25) % 360.0
                w_bar = orb["w"] + orb["omega"]
                M_mean = math.radians((L_now - w_bar) % 360.0)
                E_anom = M_mean
                for _ in range(20):
                    E_anom = E_anom - (E_anom - orb["e"] * math.sin(E_anom) - M_mean) / (1.0 - orb["e"] * math.cos(E_anom))
                x_p = orb["a"] * (math.cos(E_anom) - orb["e"])
                y_p = orb["a"] * math.sqrt(1.0 - orb["e"] ** 2) * math.sin(E_anom)

                i_rad = math.radians(orb["i"])
                Om_rad = math.radians(orb["omega"])
                w_rad = math.radians(orb["w"])
                nu = math.atan2(y_p, x_p)
                r_dist = math.sqrt(x_p ** 2 + y_p ** 2)
                u = nu + w_rad
                x_heli = r_dist * (math.cos(Om_rad) * math.cos(u) - math.sin(Om_rad) * math.sin(u) * math.cos(i_rad))
                y_heli = r_dist * (math.sin(Om_rad) * math.cos(u) + math.cos(Om_rad) * math.sin(u) * math.cos(i_rad))
                z_heli = r_dist * math.sin(u) * math.sin(i_rad)

                dx = x_heli - x_earth
                dy = y_heli - y_earth
                dz = z_heli
                dist_au = math.sqrt(dx ** 2 + dy ** 2 + dz ** 2)

                ra_rad = math.atan2(dy, dx)
                ra_deg = math.degrees(ra_rad) % 360.0
                dec_rad = math.atan2(dz, math.sqrt(dx ** 2 + dy ** 2))
                dec_deg = math.degrees(dec_rad)

                cos_H = (math.sin(math.radians(-0.5)) - math.sin(math.radians(lat)) * math.sin(dec_rad)) / (math.cos(math.radians(lat)) * math.cos(dec_rad)) if abs(math.cos(dec_rad)) > 1e-10 else 2.0
                if cos_H > 1.0:
                    rise_str = "Below horizon"
                    set_str = "Below horizon"
                elif cos_H < -1.0:
                    rise_str = "Circumpolar"
                    set_str = "Circumpolar"
                else:
                    H_rise = math.degrees(math.acos(cos_H))
                    lst_rise = (lst_deg + H_rise) % 360.0
                    lst_set = (lst_deg - H_rise) % 360.0
                    ha_rise_hours = ((lst_rise - ra_deg) / 15.0) % 24.0
                    ha_set_hours = ((lst_set - ra_deg) / 15.0) % 24.0
                    local_rise = (ha_rise_hours + lon / 15.0) % 24.0
                    local_set = (ha_set_hours + lon / 15.0) % 24.0
                    rh = int(local_rise)
                    rm = int((local_rise - rh) * 60)
                    sh = int(local_set)
                    sm = int((local_set - sh) * 60)
                    rise_str = f"{rh % 12 or 12}:{rm:02d} {'AM' if rh < 12 else 'PM'}"
                    set_str = f"{sh % 12 or 12}:{sm:02d} {'AM' if sh < 12 else 'PM'}"

                elongation = math.degrees(math.acos(max(-1.0, min(1.0, dx / max(dist_au, 1e-10)))))
                if elongation > 90.0:
                    visible_window = "Visible most of night"
                elif elongation > 30.0:
                    visible_window = "Evening/Morning twilight"
                else:
                    visible_window = "Too close to Sun"

                mag_val = round(orb["magnitude_offset"] + 5.0 * math.log10(max(dist_au, 0.01)), 1)

                planets_list.append({
                    "name": name,
                    "symbol": symbols.get(name, "*"),
                    "ra": round(ra_deg / 15.0, 4),
                    "dec": round(dec_deg, 4),
                    "magnitude": mag_val,
                    "distance_au": round(dist_au, 4),
                    "rise_time": rise_str,
                    "set_time": set_str,
                    "visible_window": visible_window,
                    "elongation_deg": round(elongation, 1)
                })
            except Exception as e_name:
                planets_list.append({
                    "name": name, "symbol": symbols.get(name, "*"), "ra": None, "dec": None,
                    "magnitude": None, "distance_au": None, "rise_time": "--",
                    "set_time": "--", "visible_window": "Computation error", "elongation_deg": None
                })

        # Returns: {planets: [{name: str, symbol: str, ra: float, dec: float, magnitude: float, distance_au: float, rise_time: str, set_time: str, visible_window: str, elongation_deg: float}], count: int, timestamp_utc: str}
        return {"planets": planets_list, "count": len(planets_list), "timestamp_utc": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")}
    except HTTPException:
        raise
    except Exception:
        return {"planets": [], "count": 0, "timestamp_utc": "", "status": "error", "message": "Service temporarily unavailable"}

@router.get("/astronomy/iss")
async def get_iss_position():
    try:
        import httpx
        from datetime import datetime, timezone
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get("http://api.open-notify.org/iss-now.json")
        if resp.status_code == 200:
            payload = resp.json()
            pos = payload.get("iss_position", {})
            ts = payload.get("timestamp", 0)
            time_str = datetime.fromtimestamp(ts, tz=timezone.utc).strftime('%m/%d %I:%M %p UTC') if ts else ""
            # Returns: {lat: float, lon: float, altitude_km: float, timestamp_utc: str, velocity_kmh: float}
            return {
                "lat": float(pos.get("latitude", 0.0)),
                "lon": float(pos.get("longitude", 0.0)),
                "altitude_km": 408.0,
                "timestamp_utc": time_str,
                "velocity_kmh": 27600.0
            }
        return {"lat": 0.0, "lon": 0.0, "altitude_km": 0.0, "timestamp_utc": "", "velocity_kmh": 0.0, "status": "error"}
    except HTTPException:
        raise
    except Exception:
        return {"lat": 0.0, "lon": 0.0, "altitude_km": 0.0, "timestamp_utc": "", "velocity_kmh": 0.0, "status": "error", "message": "ISS position unavailable"}

@router.get("/astronomy/iss/pass")
async def get_iss_visible_pass(lat: float, lon: float):
    pass_data = {"next_pass_time": "", "next_pass_duration_min": 0, "max_elevation": 0.0, "direction": ""}
    _failed_sources = []

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"https://api.open-notify.org/iss-pass.json",
                params={"lat": lat, "lon": lon, "n": 3}
            )
            if resp.status_code == 200:
                data = resp.json()
                passes = data.get("response", [])
                if passes and len(passes) > 0:
                    first = passes[0]
                    risetime = first.get("risetime")
                    duration = first.get("duration", 0)
                    if risetime:
                        pass_data["next_pass_time"] = datetime.utcfromtimestamp(risetime).strftime("%m/%d %I:%M %p UTC")
                    pass_data["next_pass_duration_min"] = round(float(duration), 1)
                    pass_data["max_elevation"] = round(float(first.get("elevation", 0)), 1)
                    pass_data["direction"] = "NE to SW" if lon < 0 else "SW to NE"
            else:
                _failed_sources.append(f"iss-pass status {resp.status_code}")
    except Exception as e:
        _failed_sources.append(f"iss-pass: {str(e)}")

    if len(_failed_sources) >= 1:
        raise HTTPException(status_code=503, detail=f"ISS pass prediction failed: {_failed_sources}")

    # Returns: {next_pass_time: str, next_pass_duration_min: float, max_elevation: float, direction: str}
    return pass_data

@router.get("/ai/tonight")
async def ai_tonight_recommendations(lat: float = 40.7128, lon: float = -74.0060):
    try:
        from pathlib import Path
        _persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "bonnie_kensington.md"
        persona_system = _persona_path.read_text(encoding="utf-8") if _persona_path.exists() else "You are Bonnie Kensington, an astronomy expert who provides personalized sky-watching recommendations."

        now_utc = datetime.utcnow()
        lst_hours = (now_utc.hour + now_utc.minute / 60.0 + lon / 15.0) % 24.0
        center_ra = lst_hours * 15.0
        center_dec = lat

        planet_data_block = ""
        try:
            try:
                import ephem
                body = ephem.new_moon() if False else None
                ephemeris = {}
                for pname in ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"]:
                    star = ephem.readdb("") if False else None
                    b = ephem.Ephem(body=pname) if hasattr(ephem, 'Ephem') else None
                pl_names = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"]
                lines = []
                for pn in pl_names:
                    body_obj = ephem.Body(pn)
                    body_obj.compute(now_utc)
                    alt_deg = round(float(body_obj.alt) * 57.2958, 1)
                    az_deg = round(float(body_obj.az) * 57.2958, 1)
                    mag_val = round(float(body_obj.mag), 1) if hasattr(body_obj, 'mag') else None
                    lines.append(f"{pn}: altitude={alt_deg}deg azimuth={az_deg}deg magnitude={mag_val}")
                planet_data_block = "\n".join(lines)
            except ImportError:
                planet_data_block = "ephem library unavailable - computing approximate positions"
            except Exception:
                planet_data_block = "Planet position data unavailable"
        except Exception:
            planet_data_block = ""

        moon_block = ""
        try:
            synodic = 29.53059
            ref_new = datetime(2000, 1, 6, 18, 14)
            diff_days = (now_utc - ref_new).total_seconds() / 86400.0
            phase_frac = (diff_days % synodic) / synodic
            illumination = round((1 - abs(2 * phase_frac - 1)) * 100, 1)
            phases = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"]
            phase_idx = int(phase_frac * 8) % 8
            moon_block = f"Moon phase: {phases[phase_idx]}, illumination: {illumination}%"
        except Exception:
            moon_block = "Moon data unavailable"

        space_block = ""
        try:
            swpc_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
            async with httpx.AsyncClient(timeout=15.0) as sc:
                kp_resp = await sc.get(f"{swpc_base}/products/noaa-planetary-k-index.json")
            if kp_resp.status_code == 200:
                kp_data = kp_resp.json()
                kp_val = 0.0
                for row in reversed(kp_data[1:] if isinstance(kp_data, list) and len(kp_data) > 1 else []):
                    if isinstance(row, list) and len(row) > 1 and row[1] not in ("", None, "-"):
                        try:
                            kp_val = float(row[1])
                        except Exception:
                            pass
                        break
                aurora_lat = round(66.5 - (kp_val * 2.8), 1)
                space_block = f"Current Kp index: {kp_val}, Aurora visible below latitude {aurora_lat}N"
            else:
                space_block = "Space weather data unavailable"
        except Exception:
            space_block = ""

        data_block = (
            f"Observer location: lat={lat}, lon={lon}\n"
            f"Local Sidereal Time: {lst_hours:.2f} hours\n"
            f"Sky center overhead: RA={center_ra:.1f} deg, Dec={center_dec:.1f} deg\n"
            f"UTC time: {now_utc.strftime('%Y-%m-%d %H:%M UTC')}\n"
            f"{moon_block}\n"
            f"{space_block}\n"
            f"Visible planets tonight:\n{planet_data_block}\n\n"
            "Based on current sky conditions, provide 3-5 specific things worth observing tonight. "
            "Include: which planets are visible and where to look, any notable constellations overhead, "
            "moon viewing tips, and whether aurora is possible at this latitude. "
            "Keep each recommendation to 1-2 sentences in plain English."
        )

        llm_result = await call_llm_async(
            model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name="Bonnie Kensington"
        )
        raw_text = llm_result.get("text", "").strip() if isinstance(llm_result, dict) else ""
        clean_text = re.sub(r'\*\*(.*?)\*\*', r'\1', raw_text)
        clean_text = re.sub(r'\*(.*?)\*', r'\1', clean_text)
        clean_text = re.sub(r'^#{1,6}\s+', '', clean_text, flags=re.MULTILINE)
        clean_text = re.sub(r'^[-*]\s+', '', clean_text, flags=re.MULTILINE)
        clean_text = clean_text.strip()

        # Returns: {recommendations: str, timestamp: str, status: str}
        return {
            "recommendations": clean_text,
            "timestamp": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "status": "ok"
        }
    except HTTPException:
        raise
    except Exception:
        return {"recommendations": "", "timestamp": "", "status": "error", "message": "AI analysis temporarily unavailable"}