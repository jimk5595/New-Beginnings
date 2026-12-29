"""
Shared file-selection utility for build_gate and deterministic_repair.
Ensures both systems use the same logic to select files for validation and repair.
"""
from pathlib import Path
from typing import List, Dict, Optional
import json
import re


def get_view_manifest_files(module_dir: Path) -> List[str]:
    """
    Get list of view files from view_manifest.json.
    Returns list of component names (e.g., ['WeatherView', 'GlobalmapView']).
    """
    manifest_path = module_dir / "view_manifest.json"
    if not manifest_path.exists():
        return []
    
    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            manifest = json.load(f)
        return [entry.get('component', '') for entry in manifest if entry.get('component')]
    except Exception:
        return []


def get_domain_view_files(module_dir: Path, domain: Optional[str] = None) -> List[str]:
    """
    Get view files for a specific domain or all domains.
    Returns list of filenames (e.g., ['WeatherView.tsx', 'GlobalmapView.tsx']).
    
    Args:
        module_dir: Module directory path
        domain: Optional domain name (e.g., 'weather', 'oceanic'). If None, returns all.
    """
    manifest_path = module_dir / "view_manifest.json"
    if not manifest_path.exists():
        return []
    
    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            manifest = json.load(f)
        
        view_files = []
        for entry in manifest:
            component = entry.get('component', '')
            entry_id = entry.get('id', '')
            
            if domain:
                # Match by domain ID (case-insensitive)
                if domain.lower() in entry_id.lower():
                    view_files.append(f"{component}.tsx")
            else:
                # Return all view files
                if component:
                    view_files.append(f"{component}.tsx")
        
        return view_files
    except Exception:
        return []


def get_backend_route_files(module_dir: Path, domain: Optional[str] = None) -> List[str]:
    """
    Get backend route files for a specific domain or all domains.
    Returns list of filenames (e.g., ['weather_routes.py', 'oceanic_routes.py']).
    
    Args:
        module_dir: Module directory path
        domain: Optional domain name. If None, returns all route files.
    """
    route_files = []
    
    # Check for domain-specific route files
    if domain:
        pattern = f"*{domain.lower()}*_routes.py"
        route_files = [f.name for f in module_dir.glob(pattern)]
    else:
        # Return all route files
        route_files = [f.name for f in module_dir.glob("*_routes.py")]
    
    return route_files


def get_files_for_rule(rule: Dict, module_dir: Path, blob: Dict[str, str]) -> List[str]:
    """
    Determine which files a validation rule should check based on view_manifest.json.
    
    Args:
        rule: Validation rule from validation_rules.json
        module_dir: Module directory path
        blob: File contents dictionary
    
    Returns:
        List of filenames to check
    """
    target = rule.get('target', 'index.tsx')
    page_scope = rule.get('page_scope', [])
    
    # Backend rules
    if target == 'app.py':
        # Check app.py and all route files (both *_routes.py and routers/*.py)
        files = ['app.py']
        
        # Add domain route files if they exist (old format)
        all_route_files = [f for f in blob.keys() if f.endswith('_routes.py')]
        files.extend(all_route_files)
        
        # Add routers/*.py files (new split architecture format)
        router_files = [f for f in blob.keys() if f.startswith('routers/') and f.endswith('.py') and f != 'routers/__init__.py']
        files.extend(router_files)
        
        return files
    
    # Frontend rules
    # Check index.tsx
    files = ['index.tsx']
    
    # If page_scope is specified, only check views for those domains
    if page_scope:
        for domain in page_scope:
            view_files = get_domain_view_files(module_dir, domain)
            files.extend(view_files)
            # Also include component files for this domain
            component_files = [f for f in blob.keys() if f.startswith(f'components/{domain}/') and f.endswith('.tsx')]
            files.extend(component_files)
    else:
        # Check all view files from manifest
        all_view_files = get_domain_view_files(module_dir)
        files.extend(all_view_files)
        # Also include all component files
        component_files = [f for f in blob.keys() if f.startswith('components/') and f.endswith('.tsx')]
        files.extend(component_files)
    
    # Filter to only files that exist in blob
    files = [f for f in files if f in blob]
    
    # Exclude Layout and Nav files from data mandate rules (they are structural, not data logic)
    # This prevents rules from firing on files that only contain layout/styling code
    rule_id = rule.get('id', '')
    error_category = rule.get('error_category', '')
    # Keep Layout/Nav only for structural rules (UI_ERROR, VIEW_MANIFEST_ERROR, DENSITY_ERROR)
    structural_rule_ids = ('UI_ERROR', 'VIEW_MANIFEST', 'DENSITY', 'HOOKS_EARLY_RETURN', 'SYNTAX_ERROR')
    if not any(rule_id.startswith(s) or error_category.startswith(s) for s in structural_rule_ids):
        files = [f for f in files if 'Layout' not in f and 'Nav' not in f]
    
    return files


def get_layout_files_for_domain(module_dir: Path, domain: str) -> List[str]:
    """
    Get layout files for a specific domain (e.g., WeatherLayout.tsx).
    
    Args:
        module_dir: Module directory path
        domain: Domain name (e.g., 'weather', 'oceanic')
    
    Returns:
        List of layout filenames
    """
    layout_files = []
    
    # Search in components subdirectory
    components_dir = module_dir / "components"
    if components_dir.exists():
        for domain_dir in components_dir.iterdir():
            if domain_dir.is_dir() and domain.lower() in domain_dir.name.lower():
                for layout_file in domain_dir.glob("*Layout*.tsx"):
                    layout_files.append(f"components/{domain_dir.name}/{layout_file.name}")
    
    return layout_files


def resolve_file_target(error_text: str, module_dir: Path, blob: Dict[str, str]) -> str:
    """
    Resolve which file an error should be attributed to.
    Used by both build_gate and repair_orchestrator.
    
    Args:
        error_text: Error message text
        module_dir: Module directory path
        blob: File contents dictionary
    
    Returns:
        Filename to attribute the error to
    """
    # Try to extract filename from error message
    filename_match = re.search(r'\[([^\]]+\.(?:tsx|py))\]', error_text)
    if filename_match:
        filename = filename_match.group(1)
        if filename in blob:
            return filename
    
    # Try to extract from error location format (filename.tsx:LINE:COL)
    location_match = re.search(r'([\w\-]+\.(?:tsx|py)):\d+:\d+', error_text)
    if location_match:
        filename = location_match.group(1)
        if filename in blob:
            return filename
    
    # Extract domain from error text and find matching view file
    domain_keywords = {
        'weather': ['weather', 'temperature', 'forecast', 'hourly'],
        'oceanic': ['ocean', 'marine', 'wave', 'current'],
        'seismic': ['earthquake', 'seismic', 'volcano', 'volcanic'],
        'space': ['space', 'solar', 'magnetosphere', 'aurora'],
        'hazard': ['hazard', 'fire', 'flood', 'tsunami'],
        'ailab': ['ai lab', 'model comparison', 'what-if'],
        'globalmap': ['global', 'map', 'radar'],
        'planetarystarmap': ['planetary', 'star', 'astronomy']
    }
    
    error_lower = error_text.lower()
    for domain, keywords in domain_keywords.items():
        if any(kw in error_lower for kw in keywords):
            view_files = get_domain_view_files(module_dir, domain)
            if view_files:
                return view_files[0]
    
    # Default to index.tsx for frontend errors, app.py for backend errors
    if '.tsx' in error_text or 'frontend' in error_text.lower():
        return 'index.tsx'
    elif '.py' in error_text or 'backend' in error_text.lower():
        return 'app.py'
    
    return 'index.tsx'
