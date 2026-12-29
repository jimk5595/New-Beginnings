import logging
import os
import re
from pathlib import Path
from typing import Dict
from persona_logger import narrate

logger = logging.getLogger("RenderCheck")

FUNCTIONAL_CHECK_JS = r"""() => {
    const results = {
        maps: { found: 0, rendered: 0, details: [] },
        buttons: { found: 0, with_handlers: 0, clicked: 0, errors: [], details: [] },
        nav_tabs: { found: 0, clickable: 0, switched: 0, details: [] },
        toggles: { found: 0, responsive: 0, details: [] },
        selects: { found: 0, with_options: 0, details: [] },
        inputs: { found: 0, typeable: 0, details: [] },
        data_sections: { found: 0, with_content: 0, empty: [], details: [] },
        images: { found: 0, loaded: 0, broken: [], details: [] },
    };

    // ── MAP CHECK ──
    const mapContainers = document.querySelectorAll(
        '.leaflet-container, [class*="map-container"], [class*="mapContainer"], [id*="map"], ' +
        '[class*="radar"], [class*="Radar"], [class*="seismic-map"], [class*="aurora-map"]'
    );
    results.maps.found = mapContainers.length;
    mapContainers.forEach((mc, i) => {
        const tiles = mc.querySelectorAll('.leaflet-tile, .leaflet-tile-loaded, img[src*="tile"]');
        const hasCanvas = mc.querySelector('canvas');
        const hasSvg = mc.querySelector('svg');
        // Don't count ErrorBoundary content or empty error divs as rendered maps
        const hasErrorUI = mc.innerHTML.includes('View Error') || mc.innerHTML.includes('View Module Error') || mc.innerHTML.includes('Cannot access');
        const rendered = !hasErrorUI && (tiles.length > 0 || !!hasCanvas || !!hasSvg);
        if (rendered) results.maps.rendered++;
        results.maps.details.push({
            index: i,
            rendered: rendered,
            tileCount: tiles.length,
            htmlLength: mc.innerHTML.length,
            hasCanvas: !!hasCanvas,
            visible: mc.offsetHeight > 0 && mc.offsetWidth > 0
        });
    });

    // ── VISUAL QUALITY CHECKS (deterministic, no AI) ──
    results.visual_quality = {
        tile_coverage_issues: [],
        marker_density_issues: [],
        icon_differentiation_issues: [],
        layout_issues: []
    };

    // Check 1: Tile coverage completeness
    // Count tiles and estimate if they fill the map container viewport
    mapContainers.forEach((mc, i) => {
        if (mc.offsetHeight < 100 || mc.offsetWidth < 100) return; // Skip tiny maps
        const tiles = mc.querySelectorAll('.leaflet-tile, .leaflet-tile-loaded');
        if (tiles.length === 0) return; // No tiles to check
        
        // Estimate coverage: typical tile is 256x256px
        // Calculate how many tiles needed to fill viewport
        const mapWidth = mc.offsetWidth;
        const mapHeight = mc.offsetHeight;
        const tileSize = 256;
        const tilesNeeded = Math.ceil(mapWidth / tileSize) * Math.ceil(mapHeight / tileSize);
        const coverageRatio = tiles.length / tilesNeeded;
        
        // Flag if coverage < 70% (tiles missing on edges)
        if (coverageRatio < 0.70 && tiles.length > 0) {
            results.visual_quality.tile_coverage_issues.push({
                map_index: i,
                coverage_percent: Math.round(coverageRatio * 100),
                tiles_found: tiles.length,
                tiles_needed: tilesNeeded,
                issue: `Map tiles only cover ${Math.round(coverageRatio * 100)}% of viewport (${tiles.length}/${tilesNeeded} tiles). Missing tiles on edges or incomplete load.`
            });
        }
    });

    // Check 2: Marker density vs data
    // If data cards show counts > 0, map should have markers
    mapContainers.forEach((mc, i) => {
        if (mc.offsetHeight < 100) return;
        
        // Find marker layer
        const markerPane = mc.querySelector('.leaflet-marker-pane, .leaflet-overlay-pane');
        const markerCount = markerPane ? markerPane.children.length : 0;
        
        // Look for data cards/panels near this map that show numeric counts
        const parent = mc.closest('section, [class*="view"], [class*="View"], main') || mc.parentElement;
        const dataElements = parent ? parent.querySelectorAll('[class*="card"], [class*="stat"], [class*="metric"], [class*="count"]') : [];
        
        let expectedMarkers = 0;
        dataElements.forEach(el => {
            const text = (el.innerText || '').trim();
            const matches = text.match(/(\d{1,4})\s*(earthquake|event|storm|fire|marker|point|alert|warning)/i);
            if (matches) {
                expectedMarkers += parseInt(matches[1], 10);
            }
        });
        
        // Flag if data shows >5 items but map has 0 markers
        if (expectedMarkers > 5 && markerCount === 0) {
            results.visual_quality.marker_density_issues.push({
                map_index: i,
                markers_found: markerCount,
                expected_from_data: expectedMarkers,
                issue: `Data shows ${expectedMarkers} items but map has 0 markers plotted. Data fetched but not visualized.`
            });
        }
    });

    // Check 3: Icon/color differentiation
    // Sample marker styles, flag if >90% are identical (indistinguishable)
    mapContainers.forEach((mc, i) => {
        const markers = mc.querySelectorAll('.leaflet-marker-icon, .leaflet-div-icon, [class*="marker"]');
        if (markers.length < 3) return; // Need multiple markers to check differentiation
        
        // Sample first 20 markers
        const sample = Array.from(markers).slice(0, 20);
        const styles = sample.map(m => {
            const style = window.getComputedStyle(m);
            return {
                bg: style.backgroundColor,
                color: style.color,
                width: m.offsetWidth,
                height: m.offsetHeight
            };
        });
        
        // Count how many have identical style to first marker
        const firstStyle = styles[0];
        const identicalCount = styles.filter(s => 
            s.bg === firstStyle.bg && 
            s.color === firstStyle.color && 
            Math.abs(s.width - firstStyle.width) < 5 &&
            Math.abs(s.height - firstStyle.height) < 5
        ).length;
        
        const identicalRatio = identicalCount / styles.length;
        
        // Flag if >90% identical (no visual differentiation)
        if (identicalRatio > 0.90 && styles.length >= 5) {
            results.visual_quality.icon_differentiation_issues.push({
                map_index: i,
                markers_sampled: styles.length,
                identical_percent: Math.round(identicalRatio * 100),
                issue: `${Math.round(identicalRatio * 100)}% of markers have identical style (color/size). Cannot distinguish between different event types/severities.`
            });
        }
    });

    // Check 4: Legend/marker consistency
    // If legend shows multiple colors/categories, markers should reflect those colors
    mapContainers.forEach((mc, i) => {
        const legend = mc.querySelector('[class*="legend"], [class*="Legend"], .leaflet-control-custom');
        if (!legend) return;
        
        const legendItems = legend.querySelectorAll('[class*="item"], [class*="category"], div, span');
        const legendColors = new Set();
        
        legendItems.forEach(item => {
            const style = window.getComputedStyle(item);
            const bg = style.backgroundColor;
            const color = style.color;
            if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
                legendColors.add(bg);
            }
            if (color && color !== 'rgba(0, 0, 0, 0)' && color !== 'rgb(0, 0, 0)') {
                legendColors.add(color);
            }
        });
        
        if (legendColors.size < 2) return; // Legend has no color variation
        
        const markers = mc.querySelectorAll('.leaflet-marker-icon, .leaflet-div-icon, [class*="marker"]');
        if (markers.length < 3) return;
        
        const markerColors = new Set();
        Array.from(markers).slice(0, 20).forEach(m => {
            const style = window.getComputedStyle(m);
            if (style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
                markerColors.add(style.backgroundColor);
            }
        });
        
        // If legend has 3+ colors but markers have only 1 color, flag mismatch
        if (legendColors.size >= 3 && markerColors.size === 1) {
            results.visual_quality.icon_differentiation_issues.push({
                map_index: i,
                legend_colors: legendColors.size,
                marker_colors: markerColors.size,
                issue: `Legend shows ${legendColors.size} different colors/categories but all markers are the same color. Legend and markers are inconsistent.`
            });
        }
    });

    // Check 4: Layout completeness
    // Flag maps that are too small relative to viewport
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    mapContainers.forEach((mc, i) => {
        const widthRatio = mc.offsetWidth / viewportWidth;
        const heightRatio = mc.offsetHeight / viewportHeight;
        
        // Flag if map is <50% viewport width (likely cramped)
        if (widthRatio < 0.50 && mc.offsetWidth > 0) {
            results.visual_quality.layout_issues.push({
                map_index: i,
                width_percent: Math.round(widthRatio * 100),
                height_percent: Math.round(heightRatio * 100),
                issue: `Map only ${Math.round(widthRatio * 100)}% of viewport width (${mc.offsetWidth}px). Too cramped for effective visualization.`
            });
        }
    });

    // ── BUTTON CHECK ──
    const buttons = document.querySelectorAll('button, [role="button"], a.btn, [class*="btn-"], input[type="button"], input[type="submit"]');
    results.buttons.found = buttons.length;
    buttons.forEach((btn, i) => {
        if (i >= 30) return;
        const label = (btn.textContent || btn.getAttribute('aria-label') || btn.getAttribute('title') || '').trim().substring(0, 60);
        const hasOnClick = !!btn.onclick;
        // H-58: Removed getEventListeners check - it's a DevTools-only API not available in page context
        const reactFiber = Object.keys(btn).find(k => k.startsWith('__reactFiber') || k.startsWith('__reactInternalInstance'));
        const reactProps = Object.keys(btn).find(k => k.startsWith('__reactProps'));
        let hasReactHandler = false;
        if (reactProps) {
            const props = btn[reactProps];
            hasReactHandler = !!(props && (props.onClick || props.onChange || props.onSubmit || props.onMouseDown));
        }
        const hasHandler = hasOnClick || hasReactHandler;
        if (hasHandler) results.buttons.with_handlers++;
        const isDisabled = btn.disabled || btn.getAttribute('aria-disabled') === 'true';
        results.buttons.details.push({
            index: i,
            label: label || `(unlabeled button #${i})`,
            hasHandler: hasHandler,
            hasReactHandler: hasReactHandler,
            disabled: isDisabled,
            visible: btn.offsetHeight > 0 && btn.offsetWidth > 0
        });
    });

    // ── NAV/TAB CHECK ──
    const navItems = document.querySelectorAll(
        'nav a, nav button, [role="tab"], [role="tablist"] > *, ' +
        '[class*="nav-"] button, [class*="nav-"] a, [class*="tab"] button, [class*="sidebar"] button, [class*="sidebar"] a, ' +
        '[class*="menu-item"], [class*="MenuItem"]'
    );
    results.nav_tabs.found = navItems.length;
    navItems.forEach((nav, i) => {
        if (i >= 20) return;
        const label = (nav.textContent || '').trim().substring(0, 40);
        const reactProps = Object.keys(nav).find(k => k.startsWith('__reactProps'));
        let clickable = !!nav.onclick;
        if (reactProps) {
            const props = nav[reactProps];
            clickable = clickable || !!(props && props.onClick);
        }
        if (nav.tagName === 'A' && nav.href) clickable = true;
        if (clickable) results.nav_tabs.clickable++;
        results.nav_tabs.details.push({ index: i, label: label, clickable: clickable });
    });

    // ── TOGGLE/SWITCH CHECK ──
    const toggles = document.querySelectorAll(
        'input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"], ' +
        '[class*="toggle"], [class*="Toggle"], [class*="switch"], [class*="Switch"]'
    );
    results.toggles.found = toggles.length;
    toggles.forEach((tog, i) => {
        if (i >= 20) return;
        const reactProps = Object.keys(tog).find(k => k.startsWith('__reactProps'));
        let responsive = !!tog.onchange || !!tog.onclick;
        if (reactProps) {
            const props = tog[reactProps];
            responsive = responsive || !!(props && (props.onChange || props.onClick));
        }
        if (responsive) results.toggles.responsive++;
        const label = (tog.getAttribute('aria-label') || tog.closest('label')?.textContent || '').trim().substring(0, 40);
        results.toggles.details.push({ index: i, label: label, responsive: responsive });
    });

    // ── SELECT/DROPDOWN CHECK ──
    const selects = document.querySelectorAll('select, [role="listbox"], [role="combobox"]');
    results.selects.found = selects.length;
    selects.forEach((sel, i) => {
        const optionCount = sel.querySelectorAll('option').length;
        if (optionCount > 0) results.selects.with_options++;
        results.selects.details.push({ index: i, optionCount: optionCount });
    });

    // ── INPUT CHECK ──
    const inputs = document.querySelectorAll('input[type="text"], input[type="search"], input[type="number"], input[type="email"], textarea');
    results.inputs.found = inputs.length;
    inputs.forEach((inp, i) => {
        if (i >= 15) return;
        const notDisabled = !inp.disabled && !inp.readOnly;
        if (notDisabled) results.inputs.typeable++;
    });

    // ── DATA SECTION CHECK (cards, tables, lists that should have dynamic content) ──
    const dataSections = document.querySelectorAll(
        '[class*="card"], [class*="Card"], table, [class*="grid"], [class*="Grid"], ' +
        '[class*="list"], [class*="List"], [class*="panel"], [class*="Panel"], ' +
        '[class*="section"], [class*="Section"], [class*="widget"], [class*="Widget"]'
    );
    results.data_sections.found = dataSections.length;
    // Placeholder / spinner / no-value text must NOT count as real content. A card stuck
    // on "Loading…", "Awaiting…", "Acquiring…", "--", "N/A", or "0" is empty to the user
    // even though innerText.length > 10 (the card LABEL alone exceeds that). Strip the
    // known placeholder tokens; if nothing substantive remains, the section is empty.
    const PLACEHOLDER_RE = /(loading|awaiting|acquiring|please wait|fetching|calculating|synthesiz|initializing|no data|unavailable|--|—|n\/a)/i;
    dataSections.forEach((ds, i) => {
        if (i >= 40) return;
        const text = (ds.innerText || '').trim();
        // Remove digits/punctuation/placeholder words to see if any real value words remain.
        const stripped = text.replace(PLACEHOLDER_RE, ' ').replace(/[\s\-—:.,%°]+/g, ' ').trim();
        const isPlaceholder = PLACEHOLDER_RE.test(text) && stripped.length < 4;
        const hasContent = text.length > 10 && !isPlaceholder;
        if (hasContent) {
            results.data_sections.with_content++;
        } else {
            const id = ds.id || ds.className?.toString().substring(0, 40) || `section_${i}`;
            results.data_sections.empty.push(id);
        }
    });

    // ── IMAGE CHECK ──
    const images = document.querySelectorAll('img');
    results.images.found = images.length;
    images.forEach((img, i) => {
        if (img.complete && img.naturalWidth > 0) {
            results.images.loaded++;
        } else {
            results.images.broken.push((img.src || '').substring(0, 80));
        }
    });

    return results;
}"""

BUTTON_CLICK_TEST_JS = r"""async () => {
    const errors = [];
    const clicked = [];
    const buttons = document.querySelectorAll('button, [role="button"]');
    const testButtons = Array.from(buttons).slice(0, 10);

    for (let i = 0; i < testButtons.length; i++) {
        const btn = testButtons[i];
        const label = (btn.textContent || '').trim().substring(0, 40);
        if (btn.disabled) continue;
        if (!btn.offsetHeight || !btn.offsetWidth) continue;
        const beforeHTML = document.getElementById('root')?.innerHTML.length || 0;
        try {
            btn.click();
            await new Promise(r => setTimeout(r, 300));
            const afterHTML = document.getElementById('root')?.innerHTML.length || 0;
            if (afterHTML < 10 && beforeHTML > 50) {
                errors.push(`Button "${label}" crashed the page (root went from ${beforeHTML} to ${afterHTML} chars)`);
            } else {
                clicked.push(label);
            }
        } catch (e) {
            errors.push(`Button "${label}" threw: ${e.message}`);
        }
    }
    return { clicked: clicked.length, errors: errors };
}"""

PER_VIEW_TEST_JS = r"""async () => {
    const results = { switched: 0, errors: [], views_found: [], view_reports: [] };
    const navItems = document.querySelectorAll(
        'nav a, nav button, [role="tab"], [role="tablist"] > *, aside a, aside button, ' +
        '[class*="nav-"] button, [class*="nav-"] a, [class*="sidebar"] button, [class*="sidebar"] a, ' +
        '[class*="menu-item"], [class*="MenuItem"], [class*="nav-item"], [class*="NavItem"], ' +
        'header a, header button, [class*="navItem"], [class*="sidebarItem"]'
    );
    const items = Array.from(navItems).filter(el => {
        if (el.offsetHeight <= 0 || el.offsetWidth <= 0) return false;
        const label = (el.getAttribute('aria-label') || el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
        if (!label || label === '\n' || label.toLowerCase().includes('toggle sidebar') || label.toLowerCase().includes('earthintel') || label.toLowerCase().includes('brand')) return false;
        return true;
    }).slice(0, 20);

    function checkReactHandlers(el) {
        const rp = Object.keys(el).find(k => k.startsWith('__reactProps'));
        if (!rp) return false;
        const props = el[rp];
        return !!(props && (props.onClick || props.onChange || props.onSubmit || props.onMouseDown));
    }

    for (let i = 0; i < items.length; i++) {
        const nav = items[i];
        const label = (nav.getAttribute('aria-label') || nav.innerText || nav.textContent || '').trim().replace(/\s+/g, ' ').substring(0, 40);
        if (!nav.offsetHeight || !nav.offsetWidth) continue;
        const beforeHTML = document.getElementById('root')?.innerHTML.length || 0;
        try {
            nav.click();
            await new Promise(r => setTimeout(r, 2500));
            const afterHTML = document.getElementById('root')?.innerHTML.length || 0;
            if (afterHTML < 10 && beforeHTML > 50) {
                results.errors.push(`Nav "${label}" crashed the page (root went from ${beforeHTML} to ${afterHTML} chars)`);
                continue;
            }
            results.switched++;
            results.views_found.push(label);

            const report = { view: label, issues: [] };

            // Scope every per-view check to the view container itself (not the whole document).
            // Without scoping, a single decorative button on the persistent shell (e.g. the
            // Weather page's "Radar" toggle) is reported once per nav click, producing N
            // duplicate failures and confusing the render-fix patcher about which view to
            // patch. Pick the largest visible <main>/<section>/<div role=main> that is not
            // the body/root, falling back to <main> or <body> when none is found.
            function pickViewRoot() {
                const candidates = Array.from(document.querySelectorAll(
                    'main, [role="main"], section, [class*="view-"], [class*="View"], [class*="page-"], [class*="Page"], [class*="content"]'
                )).filter(el => {
                    if (!el.offsetHeight || !el.offsetWidth) return false;
                    if (el.tagName === 'BODY' || el.id === 'root') return false;
                    if (el.querySelector('nav, aside')) return false;
                    return el.offsetWidth >= window.innerWidth * 0.4;
                });
                candidates.sort((a, b) => (b.offsetWidth * b.offsetHeight) - (a.offsetWidth * a.offsetHeight));
                return candidates[0] || document.querySelector('main') || document.body;
            }
            const viewRoot = pickViewRoot();

            const maps = viewRoot.querySelectorAll('.leaflet-container, [class*="map-container"], [class*="mapContainer"]');
            if (maps.length > 0) {
                let mapsRendered = 0;
                maps.forEach(mc => {
                    const tiles = mc.querySelectorAll('.leaflet-tile, .leaflet-tile-loaded');
                    const hasSvg = mc.querySelector('svg');
                    const hasCanvas = mc.querySelector('canvas');
                    // H-54: Removed innerHTML.length > 200 fallback - error messages or empty divs
                    // with whitespace can exceed 200 chars. Tiles/SVG/canvas are reliable indicators.
                    if (tiles.length > 0 || hasSvg || hasCanvas) mapsRendered++;
                });
                if (mapsRendered === 0) {
                    report.issues.push(`VIEW "${label}": ${maps.length} map container(s) found but NONE rendered — no tiles loaded, no SVG/canvas content`);
                }
                maps.forEach(mc => {
                    if (mc.offsetHeight < 10 || mc.offsetWidth < 10) {
                        report.issues.push(`VIEW "${label}": Map container has 0 height/width — invisible. Needs explicit height style.`);
                    }
                    // MARKER-VS-DATA CHECK: Leaflet marker layers must contain markers when
                    // sibling/parent panels show numeric data > 0 (e.g. "Earthquakes (7-Day Total): 376").
                    const markerLayer = mc.querySelector('.leaflet-marker-pane, .leaflet-overlay-pane');
                    const markerCount = markerLayer ? markerLayer.children.length : 0;
                    // H-55: Renamed from viewRoot to avoid shadowing outer scope
                    const mapContextRoot = mc.closest('section, main, div[class*="view"], div[class*="View"]') || document.body;
                    const numericTexts = Array.from(mapContextRoot.querySelectorAll('[class*="card"] *, [class*="stat"] *, [class*="metric"] *'))
                        .map(el => (el.innerText || '').trim()).filter(t => /^\d{1,5}$/.test(t) && parseInt(t, 10) > 0);
                    if (numericTexts.length >= 1 && markerCount === 0 && mc.offsetHeight > 50) {
                        report.issues.push(`VIEW "${label}": Map shows 0 markers but data cards report ${numericTexts.slice(0,3).join(', ')} active items — markers not plotted. Likely: data fetched but markers not added to map layer.`);
                    }
                });
            }

            const btns = viewRoot.querySelectorAll('button, [role="button"]');
            let viewBtns = 0, viewBtnsWithHandlers = 0;
            const deadBtnLabels = [];
            btns.forEach(btn => {
                if (!btn.offsetHeight || !btn.offsetWidth) return;
                // Exclude native Leaflet control buttons (zoom +/−, layer controls, attribution).
                // These use Leaflet's own event system and never have React __reactProps handlers,
                // so they would always trigger the "no click handlers" false-positive check.
                if (btn.closest('.leaflet-control')) return;
                // Exclude chat interface buttons (💬, 📎, Send, etc.) — these are shell-level
                // controls, not module functionality. Counting them as module failures is a
                // false positive that blocks validation of the actual module content.
                const btnText = (btn.textContent || '').trim();
                if (btnText.match(/^(💬|📎|Send|Attach|Chat|Message)$/i)) return;
                if (btn.closest('[class*="chat"], [class*="Chat"], [id*="chat"], [id*="Chat"]')) return;
                viewBtns++;
                if (btn.onclick || checkReactHandlers(btn)) {
                    viewBtnsWithHandlers++;
                } else {
                    const bl = btnText.substring(0, 30);
                    if (bl && deadBtnLabels.length < 3) deadBtnLabels.push(bl);
                }
            });
            if (viewBtns > 2 && viewBtnsWithHandlers === 0) {
                report.issues.push(`VIEW "${label}": ${viewBtns} visible button(s) but NONE have click handlers. Examples: ${deadBtnLabels.join(', ')}`);
            }

            const dataSections = viewRoot.querySelectorAll('[class*="card"], [class*="Card"], table, [class*="panel"], [class*="Panel"]');
            let withContent = 0, empty = 0;
            // H-57: Filter out placeholder text that shouldn't count as real data
            const placeholderPattern = /^(Loading|Fetching|Waiting|Calculating|Processing|Retrieving|Initializing|Please wait|No data|No results|Empty|null|undefined|\.\.\.)$/i;
            dataSections.forEach(ds => {
                if (!ds.offsetHeight || !ds.offsetWidth) return;
                const text = (ds.innerText || '').trim();
                // H-57: Check length AND ensure it's not just placeholder text
                if (text.length > 15 && !placeholderPattern.test(text)) withContent++;
                else empty++;
            });
            if (dataSections.length > 3 && withContent === 0) {
                report.issues.push(`VIEW "${label}": ${dataSections.length} data section(s) found but ALL are empty — no data displayed`);
            }

            // TOGGLE / LAYER CONTROL CHECK — includes input toggles AND button-style layer tabs
            const inputToggles = viewRoot.querySelectorAll('input[type="checkbox"], input[type="radio"], [role="switch"]');
            if (inputToggles.length > 0) {
                let responsive = 0;
                inputToggles.forEach(t => { if (t.onchange || t.onclick || checkReactHandlers(t)) responsive++; });
                if (responsive === 0) {
                    report.issues.push(`VIEW "${label}": ${inputToggles.length} input toggle(s) found but NONE have handlers`);
                }
            }

            // BUTTON-STYLE LAYER CONTROL CHECK — buttons/spans labeled with layer keywords
            // that don't have React onClick handlers are purely decorative and non-interactive.
            const layerKeywords = /^(SST|Currents?|Radar|Temperature|Wind|Precipitation|Layer|Toggle|Overlay)/i;
            const allVisibleBtns = viewRoot.querySelectorAll('button, [role="button"]');
            const layerBtns = Array.from(allVisibleBtns).filter(el => {
                if (!el.offsetHeight || !el.offsetWidth) return false;
                const txt = (el.textContent || '').trim();
                return layerKeywords.test(txt);
            });
            if (layerBtns.length > 0) {
                let layerBtnsWithHandler = 0;
                layerBtns.forEach(btn => {
                    if (btn.onclick || checkReactHandlers(btn)) layerBtnsWithHandler++;
                });
                if (layerBtnsWithHandler === 0) {
                    const names = layerBtns.slice(0, 3).map(b => (b.textContent||'').trim().substring(0,25)).join(', ');
                    report.issues.push(`VIEW "${label}": ${layerBtns.length} layer-control button(s) [${names}] have NO onClick handler — they are decorative and cannot toggle map layers`);
                }
            }

            // MAP HEIGHT OVERFLOW CHECK — map containers taller than 85% of viewport
            // indicate missing height constraints (h-full / flex-grow without bounds).
            // H-56: Use viewRoot instead of document to scope to current view
            const mapContainersInView = viewRoot.querySelectorAll('.leaflet-container, [class*="map-container"], [class*="mapContainer"]');
            mapContainersInView.forEach(mc => {
                if (mc.offsetHeight > window.innerHeight * 0.85) {
                    report.issues.push(`VIEW "${label}": Map container is ${mc.offsetHeight}px tall (viewport=${window.innerHeight}px) — exceeds 85% viewport height. Add an explicit max-height or fixed height style to prevent blank tile overflow.`);
                }
            });

            // DATA DESERT CHECK: detect views showing only zeros, dashes, and N/A with no real data.
            // IMPORTANT: ALL-CAPS label text (e.g. "WIND DYNAMICS", "RECENT QUAKES (7D)") and
            // pure time strings (e.g. "12:00") must NOT count as real data — they are labels/fallbacks.
            const zeroPattern = /^(?:0|0\.0+|0°|0 mph|0 km\/h|0\.00|N\/A|--+|-+|none|null|undefined|Waiting.*|No .*found\.|Fetching.*|Calculating\.|Loading\.)$/i;
            const allCapsLabelPattern = /^[A-Z][A-Z\s\d\(\)\/\-\u2013&%°\.,:!]+$/;
            const pureTimePattern = /^\d{1,2}:\d{2}(\s*(AM|PM))?$/i;
            // H-56: Use viewRoot instead of document to scope to current view
            const statCells = viewRoot.querySelectorAll('[class*="card"] *, [class*="stat"] *, [class*="metric"] *, [class*="value"] *, td, [class*="panel"] *');
            let zeroValCount = 0, realDataCount = 0;
            statCells.forEach(el => {
                if (!el.offsetHeight || el.children.length > 0) return;
                const t = (el.innerText || '').trim();
                if (!t || t.length < 2) return;
                if (zeroPattern.test(t)) {
                    zeroValCount++;
                } else if (!allCapsLabelPattern.test(t) && !pureTimePattern.test(t) && /\d/.test(t)) {
                    // Has digits, not all-caps label, not just a time → real data value
                    realDataCount++;
                }
            });
            if (zeroValCount > 4 && realDataCount === 0) {
                report.issues.push(`VIEW "${label}": Data desert — ${zeroValCount} value cell(s) show only zeros/N/A/dashes with no real API data loaded`);
            }

            // ERROR BOUNDARY CRASH CHECK: detect if ErrorBoundary caught a crash in this view.
            // Check both headings AND any element with error-boundary-style text content.
            // ERROR BOUNDARY keyword set — matches any word-order variant the LLM may use.
            function isErrorBoundaryText(s) {
                return s.includes('Module View Error') || s.includes('View Module Error') ||
                       s.includes('View Render Error') || s.includes('Render Error') ||
                       s.includes('View Error') || s.includes('Something went wrong') ||
                       s.includes('Component Error') || s.includes('critical error') ||
                       s.includes('application shell has safely caught') ||
                       s.includes('Module Rendering Error') || s.includes('Module Render Error') ||
                       s.includes('Rendering Error') || s.includes('View Crashed') ||
                       s.includes('View Render Failure') || s.includes('Attempt Recovery') ||
                       s.includes('Retry View Initialization') || s.includes('Invariant failed') ||
                       (s.includes('Constructor') && s.includes("requires 'new'"));
            }
            const allHeadings = document.querySelectorAll('h1, h2, h3, h4, h5');
            allHeadings.forEach(h => {
                const htext = (h.textContent || '').trim();
                if (isErrorBoundaryText(htext)) {
                    // Look for the error message near the heading (sibling, parent text, or code element)
                    const codeEl = h.closest('div')?.querySelector('code, pre, [class*="error"]');
                    const errMsg = (codeEl?.textContent || h.nextElementSibling?.textContent || '').trim().substring(0, 150);
                    report.issues.push(`VIEW "${label}": ErrorBoundary crash — "${errMsg || htext}". This view crashes on render and is non-functional.`);
                }
            });
            // Also check all leaf text nodes — ErrorBoundary may use <p>, <span>, or <div>
            const allLeafEls = document.querySelectorAll('p, span, div, code, pre');
            const seenErrors = new Set();
            allLeafEls.forEach(el => {
                if (el.children.length > 0) return;
                const t = (el.innerText || '').trim();
                if (t.length > 5 && t.length < 300) {
                    if (isErrorBoundaryText(t) && !seenErrors.has('boundary')) {
                        seenErrors.add('boundary');
                        const nextSib = el.nextElementSibling;
                        const codeEl = el.closest('div')?.querySelector('code, pre');
                        const errMsg = (codeEl?.textContent || nextSib?.innerText || '').trim().substring(0, 150);
                        report.issues.push(`VIEW "${label}": ErrorBoundary crash — "${errMsg || t}". This view crashes on render.`);
                    }
                    // Catch raw JS runtime errors shown in DOM (e.g. "Lucide is not defined")
                    if ((t.includes('is not defined') || t.includes('Cannot access') ||
                         t.includes('before initialization') || t.includes("requires 'new'") ||
                         t.includes('Cannot read properties') || t.includes('is not a function') ||
                         t.includes('Invariant failed') || t.includes('TypeError:') ||
                         t.includes('ReferenceError:')) && !seenErrors.has(t)) {
                        seenErrors.add(t);
                        report.issues.push(`VIEW "${label}": Runtime JS error in DOM — "${t}". Component crashed.`);
                    }
                }
            }
            );

            if (report.issues.length > 0) {
                results.view_reports.push(report);
                report.issues.forEach(iss => results.errors.push(iss));
            }
        } catch (e) {
            results.errors.push(`Nav "${label}" threw: ${e.message}`);
        }
    }
    return results;
}"""


async def check_module_renders(module_name: str, port: int = None, timeout_ms: int = 8000) -> Dict:
    # H-61: Use configured port from Config, not just env var
    if port is None:
        try:
            from core.config import Config
            cfg = Config()
            port = cfg.PORT  # Use Config's PORT, not env var
        except Exception:
            port = 8000
    
    result = {
        "rendered": False,
        "root_html_length": 0,
        "console_errors": [],
        "console_warnings": [],
        "error_summary": "",
        "page_title": "",
        "functional": {},
        "functional_failures": [],
        "api_404s": [],
        "api_500s": [],
        "api_422s": [],
        "api_empty": [],
        "api_req_failed": {},
        # True ONLY when the render check itself could not run (Playwright missing,
        # browser binary missing, browser launch crash) — a tooling/environment
        # problem, NOT evidence that the module's generated code is broken. Callers
        # (repair_orchestrator) must NOT treat this the same as a real render
        # failure: doing so previously converted "Playwright isn't installed" into
        # a full LLM repair cycle that patched code that was never actually broken.
        "environment_error": False,
    }
    url = f"http://127.0.0.1:{port}/static/built/modules/{module_name}/index.html"
    narrate("Dr. Mira Kessler", f"Render check: loading {url} in headless browser...")

    try:
        from playwright.async_api import async_playwright
    except ImportError:
        narrate("Dr. Mira Kessler", "Render check SKIPPED — playwright not installed.")
        result["error_summary"] = "playwright not installed"
        result["environment_error"] = True
        return result

    pw = None
    browser = None
    context = None
    try:
        pw = await async_playwright().start()
        browser = await pw.chromium.launch(headless=True)
        context = await browser.new_context(
            geolocation={"latitude": 39.8283, "longitude": -98.5795},
            permissions=["geolocation"],
        )
        page = await context.new_page()
    except Exception as env_err:
        # Browser/tooling setup failure (missing Chromium binary, launch crash, etc.)
        # — this is NOT a code defect in the generated module. Keep it distinct from
        # the real render/navigation failures handled below so it isn't fed into a
        # repair cycle as if the module's code caused it.
        result["environment_error"] = True
        result["error_summary"] = f"Render check environment error (browser/tooling failure, not a code defect): {env_err}"
        narrate("Dr. Mira Kessler", f"Render check SKIPPED — browser launch/setup failed: {env_err}")
        if context:
            try:
                await context.close()
            except Exception:
                pass
        if browser:
            try:
                await browser.close()
            except Exception:
                pass
        if pw:
            try:
                await pw.stop()
            except Exception:
                pass
        return result

    try:
        console_errors = []
        console_warnings = []
        api_404s = []
        api_500s = []
        api_422s = []
        # 200-OK /api/ GET responses collected for EMPTY-PAYLOAD analysis. A route
        # that swallows all upstream exceptions (except: pass) returns 200 with
        # all-empty data — invisible to the 404/500/422 status checks. Bodies are
        # read later (after page load settles) while the context is still open.
        api_ok_responses = []  # list of (path, response)
        # Request-lifecycle tracking to catch HANGING / SLOW /api/ requests. A data route
        # that embeds a blocking 15-90s LLM call never returns within the render-check
        # window, so its fetch is still in-flight when we inspect the page — the exact
        # cause of permanent 'Loading…' spinners. Status-code checks (404/500/422) cannot
        # see this because no response ever arrives. We record start times on request,
        # completion on requestfinished/requestfailed, and at the end flag any /api/
        # request that never completed (pending) or took longer than SLOW_API_THRESHOLD_S.
        import time as _time
        api_req_start = {}     # request object -> monotonic start time
        api_req_done = {}      # path -> duration seconds (finished)
        api_req_failed = {}    # path -> failure text

        def _api_path(url):
            # Strip everything up to and including '/api/', then strip the module-name
            # mount prefix (main.py mounts every module router at /api/{module_name}/...)
            # and any query string. Without this, api_404s/api_500s/etc. end up containing
            # garbage like 'weather_and_planetary_intelligence/weather/current?lat=39.8283&lon=-98.5795'
            # instead of the actual FastAPI route path '/weather/current' — which is then
            # fed verbatim into repair prompts and todo items, telling the LLM/patcher to
            # "fix" or "add" a route that can never exist (double-prefixed, with a literal
            # query string baked into the path), guaranteeing the repair never converges.
            p = url.split('/api/', 1)[-1] if '/api/' in url else url
            p = p.split('?', 1)[0]
            prefix = f"{module_name}/"
            if p.startswith(prefix):
                p = p[len(prefix):]
            return p

        def _on_console(msg):
            text = msg.text
            if "cdn.tailwindcss.com should not be used in production" in text:
                return
            if msg.type == "error":
                console_errors.append(f"[error] {text}")
            elif msg.type == "warning":
                console_warnings.append(f"[warning] {text}")

        def _on_page_error(error):
            console_errors.append(f"[uncaught] {error.message if hasattr(error, 'message') else str(error)}")

        def _on_request(request):
            if '/api/' in request.url:
                api_req_start[request] = _time.monotonic()

        def _on_request_finished(request):
            if request in api_req_start:
                api_req_done[_api_path(request.url)] = _time.monotonic() - api_req_start.pop(request)

        def _on_request_failed(request):
            if request in api_req_start:
                api_req_start.pop(request, None)
                ft = ""
                try:
                    ft = request.failure or ""
                except Exception:
                    pass
                api_req_failed[_api_path(request.url)] = ft

        def _on_response(response):
            if '/api/' in response.url:
                path = _api_path(response.url)
                if response.status == 404:
                    if path not in api_404s:
                        api_404s.append(path)
                elif response.status == 500:
                    if path not in api_500s:
                        api_500s.append(path)
                elif response.status == 422:
                    if path not in api_422s:
                        api_422s.append(path)
                elif response.status == 200:
                    try:
                        if response.request.method == "GET" and '/ai/' not in path:
                            api_ok_responses.append((path, response))
                    except Exception:
                        pass

        page.on("console", _on_console)
        page.on("pageerror", _on_page_error)
        page.on("request", _on_request)
        page.on("requestfinished", _on_request_finished)
        page.on("requestfailed", _on_request_failed)
        page.on("response", _on_response)

        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
        except Exception as nav_err:
            result["error_summary"] = f"Navigation failed: {nav_err}"
            result["console_errors"] = console_errors
            result["console_warnings"] = console_warnings
            narrate("Dr. Mira Kessler", f"Render check FAILED: could not load page — {nav_err}")
            return result

        await page.wait_for_timeout(2000)
        try:
            await page.wait_for_load_state("networkidle", timeout=14000)
        except Exception:
            pass
        try:
            await page.wait_for_function(
                "() => { "
                "  const spinners = document.querySelectorAll('[class*=\"loading\"], [class*=\"Loading\"], [class*=\"spinner\"], [class*=\"Spinner\"]'); "
                "  return spinners.length === 0 || Array.from(spinners).every(s => s.offsetHeight === 0 || window.getComputedStyle(s).display === 'none'); "
                "}",
                timeout=3000
            )
        except Exception:
            pass
        await page.wait_for_timeout(1000)

        root_info = await page.evaluate("""() => {
            const root = document.getElementById('root');
            if (!root) return { exists: false, childCount: 0, htmlLength: 0, text: '' };
            return {
                exists: true,
                childCount: root.children.length,
                htmlLength: root.innerHTML.length,
                text: root.innerText.substring(0, 500)
            };
        }""")

        result["root_html_length"] = root_info.get("htmlLength", 0)
        result["console_errors"] = console_errors
        result["console_warnings"] = console_warnings
        result["page_title"] = await page.title()

        if not root_info.get("exists"):
            result["error_summary"] = "No #root element found in DOM"
            narrate("Dr. Mira Kessler", "Render check FAILED: #root element missing from DOM.")
            return result
        elif root_info.get("htmlLength", 0) < 50:
            error_msgs = [e for e in console_errors if "[uncaught]" in e or "[error]" in e]
            summary = "; ".join(error_msgs[:5]) if error_msgs else "No console errors captured — component returned empty JSX"
            result["error_summary"] = f"Blank render (root innerHTML={root_info['htmlLength']} chars). Errors: {summary}"
            narrate("Dr. Mira Kessler", f"Render check FAILED: blank page detected ({root_info['htmlLength']} chars in #root). {len(console_errors)} console error(s).")
            return result
        
        root_text = root_info.get("text", "")
        error_boundary_keywords = [
            "Module View Error", "View Module Error", "View Render Error", "Render Error",
            "View Error", "Something went wrong", "Component Error", "critical error",
            "application shell has safely caught", "Module Rendering Error", "Module Render Error",
            "Rendering Error", "View Crashed", "View Render Failure", "Attempt Recovery",
            "Retry View Initialization", "Invariant failed"
        ]
        if any(keyword in root_text for keyword in error_boundary_keywords):
            result["error_summary"] = f"ErrorBoundary crash detected: {root_text[:200]}"
            narrate("Dr. Mira Kessler", f"Render check FAILED: ErrorBoundary caught a crash. Page shows error UI instead of functional content.")
            return result

        result["rendered"] = True
        narrate("Dr. Mira Kessler", f"Render check PASSED: page rendered ({root_info['htmlLength']} chars, {root_info['childCount']} children). Running functional tests...")

        # ── FUNCTIONAL SMOKE TESTS ──
        functional_failures = []
        func_results = {}
        maps = {}
        btns = {}
        navs = {}

        try:
            func_results = await page.evaluate(FUNCTIONAL_CHECK_JS)
            result["functional"] = func_results

            maps = func_results.get("maps", {})
            if maps.get("found", 0) > 0 and maps.get("rendered", 0) == 0:
                functional_failures.append(
                    f"MAPS: {maps['found']} map container(s) found but NONE rendered (no tiles, no canvas, no SVG). "
                    f"Likely: Leaflet not initialized, missing MapContainer/TileLayer, or map container has 0 height."
                )
            elif maps.get("found", 0) > 0:
                not_visible = [d for d in maps.get("details", []) if not d.get("visible")]
                if not_visible:
                    functional_failures.append(
                        f"MAPS: {len(not_visible)}/{maps['found']} map(s) have 0 height/width — invisible to user. "
                        f"Likely: parent container needs explicit height style."
                    )

            btns = func_results.get("buttons", {})
            if btns.get("found", 0) > 0 and btns.get("with_handlers", 0) == 0:
                functional_failures.append(
                    f"BUTTONS: {btns['found']} button(s) found but NONE have click handlers. "
                    f"All buttons are non-functional. Likely: onClick props missing or not bound."
                )
            elif btns.get("found", 0) > 3:
                dead_pct = 1 - (btns.get("with_handlers", 0) / btns["found"])
                if dead_pct > 0.5:
                    dead_labels = [d["label"] for d in btns.get("details", []) if not d.get("hasHandler") and d.get("label")][:5]
                    functional_failures.append(
                        f"BUTTONS: {btns['found'] - btns['with_handlers']}/{btns['found']} buttons have NO click handlers. "
                        f"Examples: {', '.join(dead_labels)}. Likely: onClick not bound to these buttons."
                    )

            navs = func_results.get("nav_tabs", {})
            if navs.get("found", 0) > 0 and navs.get("clickable", 0) == 0:
                functional_failures.append(
                    f"NAVIGATION: {navs['found']} nav/tab items found but NONE are clickable. "
                    f"Users cannot switch between pages/views."
                )

            toggles = func_results.get("toggles", {})
            if toggles.get("found", 0) > 0 and toggles.get("responsive", 0) == 0:
                functional_failures.append(
                    f"TOGGLES: {toggles['found']} toggle/switch elements found but NONE have onChange/onClick handlers. "
                    f"All toggles are non-functional."
                )

            data = func_results.get("data_sections", {})
            _ds_found = data.get("found", 0)
            _ds_with_content = data.get("with_content", 0)
            if _ds_found > 3 and _ds_with_content < max(1, _ds_found // 4):
                _ds_empty_pct = int(100 * (1 - _ds_with_content / _ds_found))
                _ds_empty_examples = data.get("empty", [])[:4]
                functional_failures.append(
                    f"DATA SECTIONS: {_ds_found} card/panel/section elements found but {_ds_empty_pct}% are empty "
                    f"({_ds_with_content} have content). No meaningful data is being displayed. "
                    f"Empty sections: {', '.join(str(e) for e in _ds_empty_examples)}. "
                    f"Likely: API calls failing, wrong field names, or data not bound to JSX."
                )

            imgs = func_results.get("images", {})
            if imgs.get("found", 0) > 0 and imgs.get("loaded", 0) == 0:
                broken_srcs = imgs.get("broken", [])[:3]
                functional_failures.append(
                    f"IMAGES: {imgs['found']} image(s) found but NONE loaded. "
                    f"Broken sources: {', '.join(broken_srcs) if broken_srcs else 'unknown'}"
                )

            # ── VISUAL QUALITY CHECKS (deterministic, no AI) ──
            visual = func_results.get("visual_quality", {})
            
            # Tile coverage issues
            tile_issues = visual.get("tile_coverage_issues", [])
            if tile_issues:
                for issue in tile_issues[:3]:  # Report up to 3 maps
                    functional_failures.append(
                        f"VISUAL QUALITY - TILE COVERAGE: Map #{issue['map_index']} - {issue['issue']}"
                    )
            
            # Marker density issues
            marker_issues = visual.get("marker_density_issues", [])
            if marker_issues:
                for issue in marker_issues[:3]:  # Report up to 3 maps
                    functional_failures.append(
                        f"VISUAL QUALITY - MARKER DENSITY: Map #{issue['map_index']} - {issue['issue']}"
                    )
            
            # Icon differentiation issues
            icon_issues = visual.get("icon_differentiation_issues", [])
            if icon_issues:
                for issue in icon_issues[:3]:  # Report up to 3 maps
                    functional_failures.append(
                        f"VISUAL QUALITY - ICON DIFFERENTIATION: Map #{issue['map_index']} - {issue['issue']}"
                    )
            
            # Layout issues
            layout_issues = visual.get("layout_issues", [])
            if layout_issues:
                for issue in layout_issues[:3]:  # Report up to 3 maps
                    functional_failures.append(
                        f"VISUAL QUALITY - LAYOUT: Map #{issue['map_index']} - {issue['issue']}"
                    )

        except Exception as func_err:
            narrate("Dr. Mira Kessler", f"Functional static analysis error (non-fatal): {func_err}")

        # ── INTERACTIVE TESTS (click buttons, navigate tabs) ──
        pre_click_errors = len(console_errors)
        try:
            btn_test = await page.evaluate(BUTTON_CLICK_TEST_JS)
            result["functional"]["button_click_test"] = btn_test
            if btn_test.get("errors"):
                for e in btn_test["errors"]:
                    functional_failures.append(f"BUTTON CRASH: {e}")
            if btn_test.get("clicked", 0) > 0:
                narrate("Dr. Mira Kessler", f"Button click test: {btn_test['clicked']} button(s) clicked without crash.")
        except Exception as btn_err:
            narrate("Dr. Mira Kessler", f"Button click test error (non-fatal): {btn_err}")

        post_btn_errors = console_errors[pre_click_errors:]
        crash_errors = [e for e in post_btn_errors if "[uncaught]" in e]
        if crash_errors:
            functional_failures.append(
                f"BUTTON RUNTIME ERRORS: {len(crash_errors)} uncaught error(s) after clicking buttons: "
                + "; ".join(crash_errors[:3])
            )

        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
            await page.wait_for_timeout(2000)
            try:
                await page.wait_for_load_state("networkidle", timeout=14000)
            except Exception:
                pass
            nav_test = await page.evaluate(PER_VIEW_TEST_JS)
            result["functional"]["nav_click_test"] = nav_test
            if nav_test.get("errors"):
                for e in nav_test["errors"]:
                    functional_failures.append(e)
            if nav_test.get("switched", 0) > 0:
                narrate("Dr. Mira Kessler", f"Per-view test: {nav_test['switched']} view(s) tested: {', '.join(nav_test.get('views_found', []))}")
            view_reports = nav_test.get("view_reports", [])
            if view_reports:
                narrate("Dr. Mira Kessler", f"Per-view test: {len(view_reports)} view(s) have functional issues.")
                # Deduplicate identical issue payloads across views. Without this, a
                # single shell-level decorative button (or any element shared between
                # views) is reported once per nav click, ballooning the failure list
                # and confusing the targeted-patch repair into thinking 4 separate
                # fixes are required when only ONE button needs an onClick handler.
                _seen_iss_signatures = set()
                for vr in view_reports:
                    for iss in vr.get("issues", []):
                        # Strip the leading `VIEW "<label>": ` prefix so the same
                        # underlying defect collapses to a single signature regardless
                        # of which view's nav button surfaced it.
                        _sig = re.sub(r'^VIEW "[^"]*":\s*', '', iss).strip()
                        if _sig in _seen_iss_signatures:
                            continue
                        _seen_iss_signatures.add(_sig)
                        narrate("Dr. Mira Kessler", f"  VIEW FAIL: {iss[:200]}")
                        functional_failures.append(iss)
        except Exception as nav_err:
            err_msg = str(nav_err)
            narrate("Dr. Mira Kessler", f"Per-view test error (non-fatal): {err_msg}")

        # FIX 5: Require navs >= len(views) and buttons >= 1 when module.json declares views
        if result.get("functional", {}).get("nav_click_test"):
            nav_test = result["functional"]["nav_click_test"]
            navs_clicked = nav_test.get("switched", 0)
            buttons_with_handlers = func_results.get("buttons", {}).get("with_handlers", 0)
            # Check if module.json declares views
            try:
                import json
                _module_json_path = Path(__file__).resolve().parent.parent / "modules" / module_name / "module.json"
                if _module_json_path.exists():
                    with open(_module_json_path, "r", encoding="utf-8") as _mjf:
                        _module_json = json.load(_mjf)
                    _declared_views = len(_module_json.get("views", []))
                    if _declared_views > 0:
                        if navs_clicked < _declared_views:
                            functional_failures.append(
                                f"HEALTH CHECK FAILED: Module declares {_declared_views} views but only {navs_clicked} nav tab(s) were clickable. "
                                f"Expected navs_clicked >= {_declared_views}."
                            )
                        if buttons_with_handlers < 1:
                            functional_failures.append(
                                f"HEALTH CHECK FAILED: Module declares views but no buttons with click handlers found. "
                                f"Expected buttons_with_handlers >= 1, got {buttons_with_handlers}."
                            )
            except Exception as _hj_err:
                narrate("Dr. Mira Kessler", f"Could not read module.json for health check: {_hj_err}")

        # API 404 DETECTION: report any /api/ routes that returned 404 during this session.
        # These indicate a mismatch between frontend fetches and registered backend routes.
        # Surfacing them here lets the render-fix LLM (and the MISSING ROUTE REPAIR handler)
        # know that a backend route is absent — not just a JS crash or empty DOM.
        result["api_404s"] = api_404s
        if api_404s:
            functional_failures.append(
                f"API 404: {len(api_404s)} backend route(s) returned 404 — "
                f"frontend fetches these but they are not registered in app.py: "
                + ", ".join(f"/{p}" for p in api_404s[:8])
                + ". Add the missing @router.get/post entries to app.py."
            )

        # API 500 DETECTION: report any /api/ routes that returned 500 during this session.
        # 500 errors indicate a runtime exception in the backend route handler — e.g. a
        # NameError because a module-level cache dict was referenced inside the function
        # without being declared at module scope, or a missing import, or a failed assertion.
        # These must be treated as build failures because every page load will hit these errors
        # and the affected data panels will always be empty. Unlike 404s (missing route), 500s
        # mean the route exists but crashes on every call.
        result["api_500s"] = api_500s
        if api_500s:
            functional_failures.append(
                f"API 500: {len(api_500s)} backend route(s) returned 500 (server crash) — "
                f"these routes exist in app.py but throw an exception on every request: "
                + ", ".join(f"/{p}" for p in api_500s[:8])
                + ". Fix the crash in app.py (common causes: NameError from undeclared "
                "module-level variable, missing import, uninitialized cache dict). "
                "Declare any module-level dict (e.g. `_cache = {'result': None, 'timestamp': 0}`) "
                "BEFORE the first @router decorator."
            )

        # API 422 DETECTION: report any /api/ routes that returned 422 (Unprocessable Entity).
        # 422 means the route exists and doesn't crash, but the request was rejected because
        # required query parameters (lat, lon, etc.) were missing or had wrong types in the
        # frontend fetch call. The route returns 200 when called correctly, so this is purely
        # a frontend parameter-passing bug. Every affected endpoint returns empty/zero data
        # because the frontend URL is missing required params like ?lat={lat}&lon={lon}.
        result["api_422s"] = api_422s
        if api_422s:
            functional_failures.append(
                f"API 422: {len(api_422s)} backend route(s) returned 422 (Unprocessable Entity) — "
                f"the frontend fetch URL for these routes is missing required query parameters "
                f"(most commonly lat and lon): "
                + ", ".join(f"/{p}" for p in api_422s[:8])
                + ". Fix in index.tsx: ensure every fetch call to these endpoints includes ALL "
                "required query params, e.g. `fetch('/api/.../route?lat=${lat}&lon=${lon}')`. "
                "Check the backend @router.get signature for the required parameter names."
            )

        # API EMPTY-DATA DETECTION: the silent killer of data pages. A backend route
        # that wraps every upstream fetch in `except: pass` returns HTTP 200 with an
        # all-empty payload ({\"events\": [], \"count\": 0, ...}) whenever the upstream
        # APIs fail — bad/expired key, timeout, dead URL, DNS. The 404/500/422/hang
        # checks above CANNOT see it (status is 200, response is instant), so pages
        # render every panel with no data and the platform reports \"healthy\".
        # Here we read the JSON bodies of the 200-OK data routes and flag routes
        # whose payload carries ZERO meaningful data values (prose/analysis strings
        # excluded — a generated sentence about empty data is not data).
        def _count_meaningful_data(v, _depth=0):
            """Count leaf values that represent real data (not prose, not empty)."""
            if _depth > 8:
                return 0
            if v is None or v is False:
                return 0
            # H-59: Boolean true should not score as a data point
            if isinstance(v, bool):
                return 0
            if isinstance(v, (int, float)):
                return 1 if v != 0 else 0
            if isinstance(v, str):
                s = v.strip()
                # Long/prose strings and placeholder strings are not data points.
                if not s or len(s) > 80 or s.lower() in ("n/a", "unknown", "none", "null"):
                    return 0
                return 1
            if isinstance(v, list):
                if not v:
                    return 0
                return sum(_count_meaningful_data(i, _depth + 1) for i in v[:50])
            if isinstance(v, dict):
                if not v:
                    return 0
                total = 0
                for _k, _x in list(v.items())[:60]:
                    # Prose/narrative fields never count as data — a route that
                    # returns {\"events\": [], \"analysis\": \"No events detected\"}
                    # is still an empty-data route.
                    if isinstance(_k, str) and re.search(
                        r'analysis|summary|description|message|narrative|briefing|'
                        r'explanation|recommendation|_text$|^text$|insight',
                        _k, re.IGNORECASE,
                    ):
                        continue
                    total += _count_meaningful_data(_x, _depth + 1)
                return total
            return 1

        _empty_data_routes = []
        _auto_stub_routes = []
        _probed_data_routes = 0
        _seen_resp_paths = set()
        for _p, _resp in api_ok_responses:
            _p_base = _p.split("?", 1)[0]
            if _p_base in _seen_resp_paths:
                continue
            _seen_resp_paths.add(_p_base)
            _probed_data_routes += 1
            try:
                _body = await _resp.json()
            except Exception:
                continue
            # AUTO-STUB DETECTION: llm_router's "missing route" auto-repair appends
            # placeholder routes returning {'status':'ok','source':'auto-stub','data':{}}
            # when the LLM fails to implement a real route. Those metadata fields
            # ('status'/'source') are short non-empty strings, so the generic
            # meaningful-data counter below would score them as 2 data points and
            # NEVER flag them as empty -- silently treating "unimplemented" as "fixed"
            # forever. The explicit '_auto_stub' marker lets us always flag these,
            # regardless of what metadata strings are present in the body.
            if isinstance(_body, dict) and _body.get("_auto_stub") is True:
                _empty_data_routes.append(_p_base)
                _auto_stub_routes.append(_p_base)
                continue
            try:
                if _count_meaningful_data(_body) == 0:
                    _empty_data_routes.append(_p_base)
            except Exception:
                continue
        result["api_empty"] = sorted(_empty_data_routes)
        result["api_auto_stub"] = sorted(_auto_stub_routes)
        if _auto_stub_routes:
            functional_failures.append(
                f"UNIMPLEMENTED STUB ROUTE(S): {len(_auto_stub_routes)} route(s) are auto-generated "
                "placeholder stubs (never implemented by the repair LLM), returning no real data: "
                + ", ".join(f"/{p}" for p in sorted(_auto_stub_routes)[:8])
                + ". These MUST be implemented with a real upstream data source -- this is NOT a "
                "transient empty-data condition, the route has no implementation at all."
            )
        # H-60: Lowered threshold — even a single empty route in a single-route module
        # is a real problem. Previously required >=2 empty routes, letting single-route
        # modules return empty forever without being flagged.
        if len(_empty_data_routes) >= 1 or (
            _probed_data_routes >= 1 and len(_empty_data_routes) >= _probed_data_routes / 2
        ):
            functional_failures.append(
                f"API EMPTY DATA: {len(_empty_data_routes)}/{_probed_data_routes} data route(s) "
                f"returned HTTP 200 with ZERO meaningful data (all lists empty, all numbers 0/null): "
                + ", ".join(f"/{p}" for p in sorted(_empty_data_routes)[:8])
                + ". Pages render with every panel empty while health checks stay green. "
                "Root cause is almost always in app.py: upstream exceptions swallowed by bare "
                "'except: pass' blocks, missing/unloaded .env API keys, wrong upstream URLs, or "
                "timeouts too short for the upstream API. Fix the listed routes: log the real "
                "exception, verify os.getenv() keys exist in the module .env, and raise "
                "HTTPException(503) when ALL upstream sources fail so the UI can show an error "
                "state instead of empty cards."
            )

        # EMPTY SHELL DETECTION: A multi-page module that renders zero maps, zero buttons,
        # and zero navigation tabs is an ErrorBoundary shell or stub — NOT a functional app.
        # This catches the case where esbuild passes but the page shows only an error message
        # or a blank container. Per Gemini suggestion: fail if maps=0 && buttons=0 && navs=0
        # on multi-page modules (extracted_views count indicates complexity).
        _maps_found = maps.get("found", 0)
        _btns_found = btns.get("found", 0)
        _navs_found = navs.get("found", 0)
        _is_multi_page = False
        try:
            _module_json_path = Path(__file__).resolve().parent.parent / "modules" / module_name / "module.json"
            if _module_json_path.exists():
                import json
                with open(_module_json_path, "r", encoding="utf-8") as _mjf:
                    _module_data = json.load(_mjf)
                _declared_views = len(_module_data.get("views", []))
                _is_multi_page = _declared_views > 1
        except Exception:
            pass
        if _is_multi_page and _maps_found == 0 and _btns_found == 0 and _navs_found == 0:
            functional_failures.append(
                f"EMPTY SHELL DETECTED: Multi-page module rendered but found 0 maps, 0 buttons, "
                f"0 navigation tabs. This is an ErrorBoundary crash or stub component, not a "
                f"functional application. Check for: (1) undefined component imports that were "
                f"stubbed to empty fallbacks, (2) runtime errors caught by ErrorBoundary, "
                f"(3) missing createRoot or App component in index.tsx."
            )

        # HANGING / SLOW /api/ REQUEST DETECTION: the single biggest cause of permanently
        # stuck pages is a data route that blocks on a 15-90s LLM call (or any slow upstream)
        # and never returns within the page-load window. Such a request is still in-flight
        # (present in api_req_start, never moved to api_req_done) when we finish inspecting,
        # or it eventually finished but took far longer than a page-load fetch should.
        _SLOW_API_THRESHOLD_S = 6.0
        _pending = sorted({_api_path(req.url) for req in list(api_req_start.keys())})
        if _pending:
            result["api_pending"] = _pending
            functional_failures.append(
                f"API HANG: {len(_pending)} backend route(s) never responded within the page-load "
                f"window — the fetch is still pending, so the view is stuck on 'Loading…'/'Awaiting…' "
                f"FOREVER: " + ", ".join(f"/{p}" for p in _pending[:8]) + ". The route handler is "
                "blocking (most commonly an `await _safe_call_llm(...)`/`call_llm_async(...)` LLM call "
                "embedded in a data/GET route). Remove ALL LLM calls from page-load data routes — the "
                "LLM is an on-demand tool that belongs ONLY in /ai/... button routes."
            )
        _slow = sorted(p for p, d in api_req_done.items() if d > _SLOW_API_THRESHOLD_S)
        if _slow:
            result["api_slow"] = _slow
            functional_failures.append(
                f"API SLOW: {len(_slow)} backend route(s) took >{_SLOW_API_THRESHOLD_S:.0f}s to respond — "
                f"the view shows a long spinner before any data appears: "
                + ", ".join(f"/{p} ({api_req_done[p]:.0f}s)" for p in _slow[:8])
                + ". A page-load data route must respond in well under a second; move any LLM/heavy "
                "work to an on-demand /ai/... button route."
            )

        # NETWORK FAILURE DETECTION: report any /api/ requests that failed at the network level
        # (CORS blocks, connection resets, DNS failures, timeouts before response). These are
        # distinct from HTTP status errors (404/500/422) because no response was received at all.
        # Common causes: backend server crashed mid-request, CORS misconfiguration, firewall
        # blocking, or network interruption during the request lifecycle.
        result["api_req_failed"] = api_req_failed
        if api_req_failed:
            failure_details = []
            for path, failure_text in sorted(api_req_failed.items())[:8]:
                detail = f"/{path}"
                if failure_text:
                    detail += f" ({failure_text})"
                failure_details.append(detail)
            functional_failures.append(
                f"API NETWORK FAILURE: {len(api_req_failed)} backend route(s) failed at the network level "
                f"— no HTTP response received (CORS block, connection reset, DNS failure, or timeout): "
                + ", ".join(failure_details)
                + ". These routes never reached the backend handler. Check: (1) backend server is running "
                "and accessible, (2) CORS headers are configured correctly in main.py, (3) no firewall "
                "or proxy is blocking the connection, (4) request timeout is not too short for slow routes."
            )

        # STUCK-VIEW DETECTION: after all waits + nav clicks, if the visible page text is still
        # dominated by a loading/awaiting/acquiring placeholder, the primary data fetch never
        # resolved. This catches full-view spinner overlays ("Loading Space Weather Intelligence…",
        # "Acquiring Deep Sky Imagery…", "Loading marine data…") that the old check counted as
        # rendered content because the spinner text alone exceeded the length threshold.
        try:
            _stuck = await page.evaluate("""() => {
                const root = document.getElementById('root') || document.body;
                const t = (root.innerText || '');
                const re = /(loading|awaiting|acquiring|please wait|fetching|synthesiz)/i;
                const hits = (t.match(new RegExp(re, 'gi')) || []);
                // Stuck if placeholder words are present AND the page is otherwise sparse.
                return { hit: hits.length > 0, count: hits.length, len: t.length,
                         sample: (t.match(re) ? t.substr(Math.max(0, t.search(re)-10), 60) : '') };
            }""")
            if _stuck.get("hit") and _stuck.get("len", 0) < 1200:
                result["stuck_view"] = _stuck
                functional_failures.append(
                    f"STUCK VIEW: the page is still showing a loading/awaiting placeholder after "
                    f"full load + interaction (\"{_stuck.get('sample','').strip()}\") with little other "
                    f"content (only {_stuck.get('len',0)} chars). The primary data fetch never resolved — "
                    "almost always a blocking LLM call in a data route. Data routes must return immediately."
                )
        except Exception:
            pass

        # EMPTY-SHELL FALSE POSITIVE DETECTION: A multi-view module that renders with 0 buttons,
        # 0 navs, and <500 chars is an empty wrapper shell, NOT a healthy build. This catches the
        # case where Mira Kessler's LLM repair stripped all domain view imports and replaced them
        # with empty stubs, discarding >675KB of real UI code.
        _rendered_chars = root_info.get("htmlLength", 0)
        _buttons_count = func_results.get("buttons", {}).get("found", 0)
        _navs_count = func_results.get("nav_tabs", {}).get("found", 0)
        
        if _rendered_chars < 500 and _buttons_count == 0 and _navs_count == 0:
            functional_failures.append(
                f"EMPTY SHELL: Page rendered only {_rendered_chars} chars with 0 buttons and 0 nav items. "
                f"This is an empty wrapper shell, not a functional module. Likely cause: LLM repair stripped "
                f"domain view imports (./WeatherView, ./OceanicIntelligenceView, etc.) and replaced them with "
                f"empty stubs, discarding all generated *View.tsx files. Fix: ensure ESBUILD PRE-FLIGHT copies "
                f"all domain view files to temp directory before bundling, and never send index.tsx to LLM when "
                f"esbuild fails with 'Could not resolve' errors."
            )
        
        result["functional_failures"] = functional_failures

        if functional_failures:
            # Page rendered but has functional issues - keep rendered=True to distinguish from dead page
            result["rendered"] = True  # Page DID render, just has issues
            summary = "; ".join(functional_failures[:5])
            result["error_summary"] = f"Page renders but has {len(functional_failures)} functional issue(s): {summary}"
            narrate("Dr. Mira Kessler", f"Functional test FAILED: {len(functional_failures)} issue(s) found.")
            for ff in functional_failures:
                narrate("Dr. Mira Kessler", f"  FAIL: {ff[:200]}")
        else:
            # Page rendered and has no functional issues
            result["rendered"] = True
            narrate("Dr. Mira Kessler", f"Functional tests PASSED: maps={func_results.get('maps',{}).get('rendered',0)}, "
                     f"buttons={func_results.get('buttons',{}).get('with_handlers',0)}, "
                     f"navs={func_results.get('nav_tabs',{}).get('clickable',0)}, "
                     f"toggles={func_results.get('toggles',{}).get('responsive',0)}")

    except Exception as e:
        result["error_summary"] = f"Render check exception: {e}"
        narrate("Dr. Mira Kessler", f"Render check ERROR: {e}")
    finally:
        if context:
            try:
                await context.close()
            except Exception:
                pass
        if browser:
            try:
                await browser.close()
            except Exception:
                pass
        if pw:
            try:
                await pw.stop()
            except Exception:
                pass

    return result
