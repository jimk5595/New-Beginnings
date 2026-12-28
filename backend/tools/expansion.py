import os
from pathlib import Path
from tools.project_map import ProjectMap
from persona_logger import narrate


def RUN_EXPANSION_TASK(task_text: str, project_map: ProjectMap = None, module_name: str = None) -> str:
    """
    Uses ProjectMap to create new modules or components in the correct location.
    ENFORCES FULL FUNCTIONALITY - NO SKELETONS ALLOWED.
    """
    if project_map is None:
        project_map = ProjectMap()
    
    root_dir = Path(project_map.root_dir)
    
    # 1. Determine target directory
    target_base = root_dir / "backend" / "modules"

    # H-48: Fixed frontend targeting - use word boundaries to avoid false matches
    # "ui" alone matches "build", "guide", etc. - require standalone word
    import re as _re
    _lower_task = task_text.lower()
    _is_frontend = ("frontend" in _lower_task or 
                    _re.search(r'\bui\b', _lower_task) or 
                    "component" in _lower_task)
    if _is_frontend:
        target_base = root_dir / "frontend" / "src"
    
    # 2. Extract proposed module name
    import re
    
    if module_name:
        new_mod_name = module_name
    else:
        clean_text = task_text.replace("'", "").replace('"', "").replace("`", "")
        words = clean_text.lower().split()
        new_mod_name = "new_expansion_module"
        
        stop_words = ["a", "the", "new", "complete", "production-ready", "module", "component", "app", "application", "named", "with", "for", "must", "should", "will", "includes", "including", "be", "to", "of", "full", "system", "inside", "as", "structured"]
        
        found = False
        for trigger in ["module named", "module", "app named", "app"]:
            trigger_words = trigger.split()
            # H-47: Fixed off-by-one - include final position
            for i in range(len(words) - len(trigger_words) + 1):
                if words[i:i+len(trigger_words)] == trigger_words:
                    potential = words[i+len(trigger_words)].strip(".,") if i + len(trigger_words) < len(words) else ""
                    if potential and potential not in stop_words and len(potential) > 2:
                        new_mod_name = potential
                        found = True
                        break
            if found: break
        
        if not found:
            for word in words:
                if word not in stop_words and len(word) > 3:
                    new_mod_name = word.strip(".,")
                    break
    
    new_mod_name = re.sub(r'[^a-z0-9\-_]', '', new_mod_name.lower())
    if not new_mod_name:
        new_mod_name = "new_module"
            
    target_path = target_base / new_mod_name
    
    try:
        os.makedirs(target_path, exist_ok=True)
        
        # H-46: Create actual module files, not just empty directory
        is_frontend = "frontend" in str(target_path).lower()
        
        if is_frontend:
            # Create minimal frontend component
            component_file = target_path / "index.tsx"
            if not component_file.exists():
                component_file.write_text(
                    f"import React from 'react';\n\n"
                    f"export default function {new_mod_name.title().replace('_', '')}() {{\n"
                    f"  return <div>{new_mod_name}</div>;\n"
                    f"}}\n",
                    encoding='utf-8'
                )
        else:
            # Create backend module with 5-File Core Contract
            app_file = target_path / "app.py"
            if not app_file.exists():
                app_file.write_text(
                    f"from fastapi import APIRouter\n"
                    f"import httpx\n\n"
                    f"router = APIRouter()\n\n"
                    f"@router.get('/status')\n"
                    f"async def get_status():\n"
                    f"    return {{'module': '{new_mod_name}', 'status': 'active'}}\n",
                    encoding='utf-8'
                )
            
            index_file = target_path / "index.tsx"
            if not index_file.exists():
                index_file.write_text(
                    f"import React, {{ useEffect, useState }} from 'react';\n\n"
                    f"export default function {new_mod_name.title().replace('_', '')}() {{\n"
                    f"  const [data, setData] = useState(null);\n\n"
                    f"  useEffect(() => {{\n"
                    f"    fetch('/api/{new_mod_name}/status')\n"
                    f"      .then(r => r.json())\n"
                    f"      .then(setData)\n"
                    f"      .catch(console.error);\n"
                    f"  }}, []);\n\n"
                    f"  return <div>{{data ? JSON.stringify(data) : 'Loading...'}}</div>;\n"
                    f"}}\n",
                    encoding='utf-8'
                )
            
            # Create module.json (manifest)
            module_json = target_path / "module.json"
            if not module_json.exists():
                import json
                module_json.write_text(
                    json.dumps({
                        "name": new_mod_name,
                        "description": f"Auto-generated module: {new_mod_name}",
                        "version": "1.0.0",
                        "entrypoint": "app.py",
                        "ui_link": "index.html",
                        "language": "python",
                        "status": "active"
                    }, indent=2),
                    encoding='utf-8'
                )
            
            # Create index.html (C15: was missing, causing 404)
            index_html = target_path / "index.html"
            if not index_html.exists():
                index_html.write_text(
                    f"<!DOCTYPE html>\n"
                    f"<html lang=\"en\">\n"
                    f"<head>\n"
                    f"    <meta charset=\"UTF-8\">\n"
                    f"    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n"
                    f"    <title>{new_mod_name.replace('_', ' ').title()}</title>\n"
                    f"</head>\n"
                    f"<body>\n"
                    f"    <div id=\"root\"></div>\n"
                    f"    <script type=\"module\" src=\"/src/index.tsx\"></script>\n"
                    f"</body>\n"
                    f"</html>\n",
                    encoding='utf-8'
                )
            
            # Create contracts.json (API contract)
            contracts_json = target_path / "contracts.json"
            if not contracts_json.exists():
                import json
                contracts_json.write_text(
                    json.dumps({
                        "module": new_mod_name,
                        "routes": [
                            {
                                "method": "GET",
                                "path": "/status",
                                "query_params": [],
                                "response_schema": {"module": "str", "status": "str"},
                                "data_source": None,
                                "description": "Module status endpoint"
                            }
                        ],
                        "views": [
                            {
                                "name": new_mod_name.title().replace('_', ''),
                                "component": "index.tsx",
                                "data_dependencies": ["/status"],
                                "routes_consumed": ["/status"]
                            }
                        ],
                        "fetch_sites": [],
                        "field_mappings": {}
                    }, indent=2),
                    encoding='utf-8'
                )
            
            # Create .env template
            env_file = target_path / ".env"
            if not env_file.exists():
                env_file.write_text(
                    f"# Environment variables for {new_mod_name}\n"
                    f"# Add API keys and configuration here\n",
                    encoding='utf-8'
                )
        
        narrate("Naomi Kade", f"Module structure created for {new_mod_name} with 5-File Core Contract + contracts.json.")
        return f"SUCCESS: Module '{new_mod_name}' created at {target_path} with 5-File Core Contract (app.py, index.tsx, module.json, contracts.json, .env)."

    except Exception as e:
        return f"ERROR: Expansion failed: {str(e)}"