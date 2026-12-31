import json
import re
import logging
from typing import List, Dict, Any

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

    def parse_tool_calls(self, response: str) -> List[Dict[str, Any]]:
        """Parse tool calls from model response"""
        tool_calls = []
        
        # Pattern to match tool call format
        pattern = r'<function=(\w+)>\s*<parameters>(.*?)</parameters>\s*</function>'
        matches = re.findall(pattern, response, re.DOTALL)
        
        for name, params_str in matches:
            try:
                args = json.loads(params_str.strip())
                tool_calls.append({"name": name, "args": args})
            except json.JSONDecodeError as e:
                logger.warning(f"Failed to parse tool args for {name}: {e}")
                continue
        
        return tool_calls

    def execute_tool(self, name: str, args: Dict[str, Any]) -> str:
        """Execute a tool with the given arguments"""
        if name not in self.tools:
            return f"Error: Unknown tool '{name}'"
        
        try:
            result = self.tools[name](**args)
            return str(result)
        except Exception as e:
            logger.error(f"Tool {name} failed: {e}")
            return f"Error executing {name}: {str(e)}"

tool_executor = ToolExecutor()
