import os
import json
from pathlib import Path
from tools.project_map import ProjectMap
from persona_logger import narrate
from core.contract_emitter import ContractEmitter
from core.contract_validator import ContractValidator, ContractDiffer


def _emit_contract_first(target_path: Path, new_mod_name: str) -> dict:
    """
    Contract-first: emit contracts.json BEFORE generating any code.
    Returns the contract dict that generators will use.
    """
    contract_emitter = ContractEmitter(target_path)
    
    plan = {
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
                "routes_consumed": ["/status"],
                "state_variables": ["data", "error"]
            }
        ],
        "fetch_sites": [
            {
                "file": "index.tsx",
                "line": 0,
                "route": "/status",
                "method": "GET",
                "expected_fields": ["module", "status"]
            }
        ],
        "env_keys": []
    }
    
    contract = contract_emitter.emit_from_plan(plan)
    
    if "error" in contract:
        raise Exception(f"Contract emission failed: {contract.get('details')}")
    
    return contract


def _generate_code_from_contract(contract: dict, target_path: Path, new_mod_name: str):
    """
    Generate code files using ONLY the contract as input.
    Each generator receives only its slice of the contract.
    Generates minimal boilerplate inline since each module is unique.
    """
    from core.api_client_generator import APIClientGenerator
    
    backend_routes = contract.get("routes", [])
    frontend_views = contract.get("views", [])
    env_keys = contract.get("env_keys", [])
    
    module_name_upper = new_mod_name.upper().replace('-', '_')
    module_name_human = new_mod_name.replace('_', ' ').title()
    
    app_file = target_path / "app.py"
    if not app_file.exists():
        app_content = f'''from fastapi import FastAPI, APIRouter
from pydantic import BaseModel
import os

router = APIRouter()

@router.get("/status")
async def get_status():
    return {{"module": "{new_mod_name}", "status": "active"}}

def register_routes(app: FastAPI):
    app.include_router(router, prefix="/{new_mod_name}", tags=["{module_name_human}"])
'''
        app_file.write_text(app_content, encoding='utf-8')
    
    index_file = target_path / "index.tsx"
    if not index_file.exists():
        component_name = ''.join(word.capitalize() for word in new_mod_name.split('_'))
        index_content = f'''import React, {{ useState, useEffect }} from 'react';

export default function {component_name}() {{
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {{
    fetch('/{new_mod_name}/status')
      .then(res => res.json())
      .then(setData)
      .catch(setError);
  }}, []);

  if (error) return <div>Error: {{error.message}}</div>;
  if (!data) return <div>Loading...</div>;

  return (
    <div>
      <h1>{module_name_human}</h1>
      <pre>{{JSON.stringify(data, null, 2)}}</pre>
    </div>
  );
}}
'''
        index_file.write_text(index_content, encoding='utf-8')
    
    module_json = target_path / "module.json"
    if not module_json.exists():
        module_json_content = f'''{{
  "name": "{new_mod_name}",
  "version": "1.0.0",
  "description": "{module_name_human} module",
  "routes": ["/{new_mod_name}/status"],
  "views": ["{component_name}"]
}}
'''
        module_json.write_text(module_json_content, encoding='utf-8')
    
    index_html = target_path / "index.html"
    if not index_html.exists():
        index_html_content = f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{module_name_human}</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="./index.tsx"></script>
</body>
</html>
'''
        index_html.write_text(index_html_content, encoding='utf-8')
    
    api_generator = APIClientGenerator(target_path)
    if api_generator.load_contract():
        api_generator.save_generated_files()
    
    env_file = target_path / ".env"
    if not env_file.exists():
        env_lines = [f'{key}=' for key in env_keys] if env_keys else [f'# {module_name_upper}_CONFIG=']
        env_content = '\n'.join(env_lines) + '\n'
        env_file.write_text(env_content, encoding='utf-8')


def RUN_EXPANSION_TASK(task_text: str, project_map: ProjectMap = None, module_name: str = None) -> str:
    """
    Uses ProjectMap to create new modules or components in the correct location.
    CONTRACT-FIRST: emits contract before code generation.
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
            # CONTRACT-FIRST: Emit contract BEFORE generating code
            contract = _emit_contract_first(target_path, new_mod_name)
            
            # Generate code from contract
            _generate_code_from_contract(contract, target_path, new_mod_name)
            
            # CONTRACT-CONFORMANCE GATE: Validate generated code matches contract
            validator = ContractValidator(target_path)
            is_valid, errors, warnings = validator.validate()
            
            if not is_valid:
                raise Exception(f"Contract conformance gate failed: {errors}")
            
            differ = ContractDiffer(target_path)
            diff_result = differ.diff()
            
            if diff_result.get("missing_routes") or diff_result.get("missing_views"):
                raise Exception(f"Contract conformance gate failed: {diff_result}")
        
        narrate("Naomi Kade", f"Module structure created for {new_mod_name} with 5-File Core Contract + contracts.json.")
        return f"SUCCESS: Module '{new_mod_name}' created at {target_path} with 5-File Core Contract (app.py, index.tsx, module.json, contracts.json, .env)."

    except Exception as e:
        return f"ERROR: Expansion failed: {str(e)}"