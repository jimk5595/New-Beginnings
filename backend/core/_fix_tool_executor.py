import os

content = '''import json
import re
import logging

logger = logging.getLogger("ToolExecutor")

class ToolExecutor:
    def __init__(self):
        from core.toolset import (
            FS_LIST_DIR, FS_READ_FILE, FS_WRITE_FILE, FS_APPEND_FILE,
            FS_SEARCH_IN_FILE, FS_READ_FILE_LINES, FS_GET_PROJECT_MAP,
            RUN_BUILD_SCRIPT, RUN_RENDER_CHECK_DIAGNOSTIC, RUN_MODULE_DIAGNOSTIC
        )
        self.tools = {
            "FS_LIST_DIR": FS_LIST_DIR,
            "FS_READ_FILE": FS_READ_FILE,
            "FS_WRITE_FILE": FS_WRITE_FILE,
            "FS_APPEND_FILE": FS_APPEND_FILE,
            "FS_SEARCH_IN_FILE": FS_SEARCH_IN_FILE,
            "FS_READ_FILE_LINES": FS_READ_FILE_LINES,
            "FS_GET_PROJECT_MAP": FS_GET_PROJECT_MAP,
            "RUN_BUILD_SCRIPT": RUN_BUILD_SCRIPT,
            "RUN_RENDER_CHECK_DIAGNOSTIC": RUN_RENDER_CHECK_DIAGNOSTIC,
            "RUN_MODULE_DIAGNOSTIC": RUN_MODULE_DIAGNOSTIC,
        }

    def parse_tool_calls(self, response):
        tool_calls = []
        pattern = r\'<tool_call>\\s*<function=(\\w+)>\\s*<parameters>(.*?)</parameters>\\s*</function>\\s*</tool_call>\'
        matches = re.findall(pattern, response, re.DOTALL)
        for name, params_str in matches:
            try:
                args = json.loads(params_str.strip())
                tool_calls.append({"name": name, "args": args})
            except json.JSONDecodeError as e:
                logger.warning(f"Failed to parse tool args for {name}: {e}")
                continue
        return tool_calls

    def execute_tool(self, name, args):
        if name not in self.tools:
            return f"Error: Unknown tool \'{name}\'"
        try:
            result = self.tools[name](**args)
            return str(result)
        except Exception as e:
            logger.error(f"Tool {name} failed: {e}")
            return f"Error executing {name}: {str(e)}"

tool_executor = ToolExecutor()
'''

target = os.path.join(os.path.dirname(__file__), "tool_executor.py")
with open(target, "w", encoding="utf-8") as f:
    f.write(content)
print("Fixed tool_executor.py written successfully")

# Bug #4 fix: Update RuntimeSimulator.validate() in backend/core/validation/systems.py
import pathlib as _pl
_validation_path = os.path.join(os.path.dirname(__file__), "validation", "systems.py")
if os.path.isfile(_validation_path):
    with open(_validation_path, "r", encoding="utf-8") as _vf:
        _vcontent = _vf.read()
    _old_block = (
        '        if not route_count:\n'
        '            raise RuntimeError(\n'
        '                "No route handlers defined in app.py"\n'
        '            )'
    )
    _new_block = (
        '        routers_dir = module_path / "routers"\n'
        '        if routers_dir.is_dir():\n'
        '            for router_file in routers_dir.glob("*.py"):\n'
        '                router_text = router_file.read_text(encoding="utf-8")\n'
        '                route_count += len(re.findall(r"@router\\.(get|post|put|delete|patch)", router_text))\n'
        '        if not route_count:\n'
        '            raise RuntimeError(\n'
        '                "No route handlers defined in app.py or routers/*.py"\n'
        '            )'
    )
    if _old_block in _vcontent:
        _vcontent = _vcontent.replace(_old_block, _new_block)
        with open(_validation_path, "w", encoding="utf-8") as _vf:
            _vf.write(_vcontent)
        print("Bug #4 fixed: RuntimeSimulator.validate() now scans routers/*.py")
    else:
        print("Warning: Could not locate target block in systems.py for Bug #4 fix")
else:
    print(f"Warning: {os.path.abspath(_validation_path)} not found; Bug #4 fix skipped")
