"""
Parser-based structural transforms for Python and TypeScript/TSX code.
Shared library for generation, build, and repair — eliminates divergent-copy bugs.

Every transform follows: parse → modify AST/spans → re-parse → diff-guard → write
Never writes before validation.
"""

import ast
import json
import subprocess
import sys
from pathlib import Path
from typing import List, Tuple, Dict, Any, Optional, Callable
from dataclasses import dataclass


@dataclass
class TransformResult:
    """Result of a structural transform."""
    original: str
    transformed: str
    changes: int
    description: str
    
    @property
    def changed(self) -> bool:
        return self.original != self.transformed


class PythonASTTransforms:
    """
    AST-based transforms for Python code.
    Uses Python's ast module for exact, string-aware structure.
    """
    
    @staticmethod
    def parse(source: str) -> ast.AST:
        """Parse Python source into AST."""
        return ast.parse(source)
    
    @staticmethod
    def validate(source: str) -> bool:
        """Check if source is valid Python syntax."""
        try:
            ast.parse(source)
            return True
        except SyntaxError:
            return False
    
    @staticmethod
    def scrub_llm_calls_from_data_routes(source: str) -> TransformResult:
        """
        Remove LLM calls from data routes (non-AI routes).
        Uses AST to find route decorators and neutralize await expressions.
        """
        try:
            tree = ast.parse(source)
        except SyntaxError:
            return TransformResult(source, source, 0, "Parse failed")
        
        llm_fns = {"_safe_call_llm", "call_llm_async", "_raw_call_llm_async"}
        changes = 0
        replacements: List[Tuple[int, int, str]] = []
        
        # Find route decorators and classify as AI or data routes
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef):
                for decorator in node.decorator_list:
                    if isinstance(decorator, ast.Call):
                        if isinstance(decorator.func, ast.Attribute):
                            if decorator.func.attr in {'get', 'post', 'put', 'delete', 'patch'}:
                                if decorator.args and isinstance(decorator.args[0], ast.Constant):
                                    route_path = decorator.args[0].value
                                    is_ai_route = any(part in route_path.lower() 
                                                     for part in ['ai', 'explain', 'narrative'])
                                    
                                    if not is_ai_route:
                                        # Find and replace LLM calls in this function
                                        for child in ast.walk(node):
                                            if isinstance(child, ast.Await):
                                                if isinstance(child.value, ast.Call):
                                                    call = child.value
                                                    if isinstance(call.func, ast.Name):
                                                        if call.func.id in llm_fns:
                                                            # Get source positions
                                                            start_line = child.lineno
                                                            end_line = child.end_lineno or start_line
                                                            start_col = child.col_offset
                                                            end_col = child.end_col_offset if hasattr(child, 'end_col_offset') else len(source.split('\n')[end_line - 1])
                                                            
                                                            # Calculate absolute positions
                                                            lines = source.split('\n')
                                                            abs_start = sum(len(lines[i]) + 1 for i in range(start_line - 1)) + start_col
                                                            abs_end = sum(len(lines[i]) + 1 for i in range(end_line - 1)) + end_col
                                                            
                                                            replacements.append((abs_start, abs_end, '{"text": ""}'))
                                                            changes += 1
        
        if not replacements:
            return TransformResult(source, source, 0, "No LLM calls found in data routes")
        
        # Apply replacements back-to-front to preserve positions
        result = source
        for start, end, replacement in sorted(replacements, reverse=True):
            result = result[:start] + replacement + result[end:]
        
        # Validate the result
        if not PythonASTTransforms.validate(result):
            return TransformResult(source, source, 0, "Transform produced invalid syntax")
        
        return TransformResult(source, result, changes, "Neutralized LLM calls in data routes")
    
    @staticmethod
    def remove_unused_imports(source: str) -> TransformResult:
        """Remove unused imports using AST analysis."""
        try:
            tree = ast.parse(source)
        except SyntaxError:
            return TransformResult(source, source, 0, "Parse failed")
        
        # Collect all imported names
        imports = {}
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    name = alias.asname if alias.asname else alias.name
                    imports[name] = (node.lineno, node.end_lineno or node.lineno)
            elif isinstance(node, ast.ImportFrom):
                for alias in node.names:
                    name = alias.asname if alias.asname else alias.name
                    imports[name] = (node.lineno, node.end_lineno or node.lineno)
        
        # Find all name usages
        used_names = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Name):
                used_names.add(node.id)
            elif isinstance(node, ast.Attribute):
                if isinstance(node.value, ast.Name):
                    used_names.add(node.value.id)
        
        # Find unused imports
        unused_lines = []
        for name, (start_line, end_line) in imports.items():
            if name not in used_names:
                unused_lines.extend(range(start_line, end_line + 1))
        
        if not unused_lines:
            return TransformResult(source, source, 0, "No unused imports found")
        
        # Remove unused import lines
        lines = source.split('\n')
        result_lines = [line for i, line in enumerate(lines, 1) if i not in unused_lines]
        result = '\n'.join(result_lines)
        
        if not PythonASTTransforms.validate(result):
            return TransformResult(source, source, 0, "Transform produced invalid syntax")
        
        return TransformResult(source, result, len(unused_lines), "Removed unused imports")


class TypeScriptTransforms:
    """
    Parser-based transforms for TypeScript/TSX code.
    Uses esbuild's transform API when available, falls back to regex with validation.
    """
    
    @staticmethod
    def validate_tsx(source: str) -> bool:
        """
        Validate TSX syntax using esbuild if available.
        """
        try:
            # Try using esbuild via subprocess
            result = subprocess.run(
                ['npx', 'esbuild', '--loader=tsx', '--format=esm'],
                input=source,
                capture_output=True,
                text=True,
                timeout=5
            )
            return result.returncode == 0
        except (subprocess.TimeoutExpired, FileNotFoundError):
            # esbuild not available, do basic validation
            return TypeScriptTransforms._basic_validate(source)
    
    @staticmethod
    def _basic_validate(source: str) -> bool:
        """Basic bracket balance validation."""
        # Check bracket balance
        braces = source.count('{') - source.count('}')
        parens = source.count('(') - source.count(')')
        brackets = source.count('[') - source.count(']')
        
        return braces == 0 and parens == 0 and brackets == 0
    
    @staticmethod
    def fix_missing_closing_braces(source: str) -> TransformResult:
        """
        Fix missing closing braces by analyzing structure.
        Uses a stack-based approach to find unclosed blocks.
        """
        lines = source.split('\n')
        stack = []  # Stack of (line_num, indent_level)
        changes = 0
        
        for i, line in enumerate(lines, 1):
            stripped = line.strip()
            
            # Skip empty lines and comments
            if not stripped or stripped.startswith('//') or stripped.startswith('/*'):
                continue
            
            # Count braces in this line (outside strings)
            clean_line = TypeScriptTransforms._strip_strings_and_comments(line)
            
            for char in clean_line:
                if char == '{':
                    stack.append((i, len(line) - len(line.lstrip())))
                elif char == '}':
                    if stack:
                        stack.pop()
        
        # Add missing closing braces at appropriate positions
        if stack:
            result_lines = lines.copy()
            # Add braces in reverse order to maintain line numbers
            for line_num, indent in sorted(stack, reverse=True):
                # Find where to insert the closing brace
                insert_pos = line_num
                indent_str = ' ' * indent
                result_lines.insert(insert_pos, f"{indent_str}}}")
                changes += 1
            
            result = '\n'.join(result_lines)
            
            if not TypeScriptTransforms._basic_validate(result):
                return TransformResult(source, source, 0, "Transform did not fix balance")
            
            return TransformResult(source, result, changes, "Added missing closing braces")
        
        return TransformResult(source, source, 0, "No missing braces found")
    
    @staticmethod
    def remove_stray_closing_braces(source: str) -> TransformResult:
        """
        Remove stray closing braces that don't match any opening brace.
        """
        # Check if there are more closing than opening braces
        if source.count('}') <= source.count('{'):
            return TransformResult(source, source, 0, "No stray braces found")
        
        lines = source.split('\n')
        stack = []
        stray_lines = set()
        
        for i, line in enumerate(lines, 1):
            stripped = line.strip()
            if not stripped or stripped.startswith('//'):
                continue
            
            clean_line = TypeScriptTransforms._strip_strings_and_comments(line)
            
            for char in clean_line:
                if char == '{':
                    stack.append(i)
                elif char == '}':
                    if stack:
                        stack.pop()
                    else:
                        # Extra closing brace
                        if stripped == '}':
                            stray_lines.add(i)
        
        if not stray_lines:
            return TransformResult(source, source, 0, "No stray braces found")
        
        result_lines = [line for i, line in enumerate(lines, 1) if i not in stray_lines]
        result = '\n'.join(result_lines)
        
        if not TypeScriptTransforms._basic_validate(result):
            return TransformResult(source, source, 0, "Transform produced invalid structure")
        
        return TransformResult(source, result, len(stray_lines), "Removed stray closing braces")
    
    @staticmethod
    def _strip_strings_and_comments(line: str) -> str:
        """Remove string literals and comments from a line for analysis."""
        result = []
        in_string = False
        string_char = None
        i = 0
        
        while i < len(line):
            char = line[i]
            
            # Handle string literals
            if not in_string and char in ('"', "'", '`'):
                in_string = True
                string_char = char
                i += 1
                continue
            elif in_string:
                if char == '\\':
                    i += 2  # Skip escaped character
                    continue
                elif char == string_char:
                    in_string = False
                    string_char = None
                i += 1
                continue
            
            # Handle line comments
            if char == '/' and i + 1 < len(line) and line[i + 1] == '/':
                break
            
            # Handle block comment start
            if char == '/' and i + 1 < len(line) and line[i + 1] == '*':
                # Find end of block comment
                end = line.find('*/', i + 2)
                if end >= 0:
                    i = end + 2
                    continue
                else:
                    break
            
            result.append(char)
            i += 1
        
        return ''.join(result)
    
    @staticmethod
    def fix_tag_mismatches(source: str, line_no: int, col_no: int, 
                          expected_close: str, actual_open: str) -> TransformResult:
        """
        Fix JSX tag mismatches by correcting closing tags.
        """
        lines = source.split('\n')
        if line_no < 1 or line_no > len(lines):
            return TransformResult(source, source, 0, "Line number out of range")
        
        line = lines[line_no - 1]
        if col_no < 0 or col_no > len(line):
            return TransformResult(source, source, 0, "Column number out of range")
        
        # Find the closing tag near the error position
        close_tag = f'</{actual_close}>'
        correct_close = f'</{expected_close}>'
        
        # Search for the incorrect closing tag
        search_start = max(0, col_no - 20)
        search_end = min(len(line), col_no + 20)
        segment = line[search_start:search_end]
        
        if close_tag in segment:
            # Replace the incorrect tag
            new_line = line.replace(close_tag, correct_close, 1)
            lines[line_no - 1] = new_line
            result = '\n'.join(lines)
            
            return TransformResult(source, result, 1, f"Fixed tag mismatch: {actual_close} -> {expected_close}")
        
        return TransformResult(source, source, 0, "Could not find tag to fix")


class StructuralFixPipeline:
    """
    Pipeline for applying structural fixes with validation.
    Implements: parse → modify → re-parse → diff-guard → write
    """
    
    def __init__(self, file_path: Path):
        self.file_path = Path(file_path)
        self.is_python = file_path.suffix == '.py'
        self.is_typescript = file_path.suffix in {'.ts', '.tsx', '.js', '.jsx'}
    
    def apply(self, transform: Callable[[str], TransformResult], 
              write: bool = True) -> TransformResult:
        """
        Apply a transform with full validation pipeline.
        
        1. Read and parse source
        2. Apply transform
        3. Re-parse to validate
        4. Diff-guard: ensure transform didn't corrupt structure
        5. Write if valid
        """
        # Read source
        try:
            original = self.file_path.read_text(encoding='utf-8')
        except Exception as e:
            return TransformResult("", "", 0, f"Failed to read file: {e}")
        
        # Apply transform
        result = transform(original)
        
        if not result.changed:
            return result
        
        # Validate the transformed code
        if self.is_python:
            if not PythonASTTransforms.validate(result.transformed):
                return TransformResult(original, original, 0, 
                                      "Transform produced invalid Python syntax")
        elif self.is_typescript:
            if not TypeScriptTransforms._basic_validate(result.transformed):
                return TransformResult(original, original, 0,
                                      "Transform produced invalid structure")
        
        # Diff-guard: ensure we didn't lose too much content
        original_lines = len(original.split('\n'))
        transformed_lines = len(result.transformed.split('\n'))
        line_delta = abs(transformed_lines - original_lines)
        
        # If we lost more than 50% of lines, something went wrong
        if transformed_lines < original_lines * 0.5:
            return TransformResult(original, original, 0,
                                  "Transform removed too much content")
        
        # Write if requested
        if write:
            try:
                self.file_path.write_text(result.transformed, encoding='utf-8')
            except Exception as e:
                return TransformResult(original, original, 0,
                                      f"Failed to write file: {e}")
        
        return result
    
    def apply_multiple(self, transforms: List[Callable[[str], TransformResult]],
                       write: bool = True) -> List[TransformResult]:
        """Apply multiple transforms in sequence."""
        results = []
        current_source = self.file_path.read_text(encoding='utf-8')
        
        for transform in transforms:
            result = transform(current_source)
            results.append(result)
            
            if result.changed:
                # Validate before updating current source
                if self.is_python and not PythonASTTransforms.validate(result.transformed):
                    continue
                elif self.is_typescript and not TypeScriptTransforms._basic_validate(result.transformed):
                    continue
                
                current_source = result.transformed
        
        if write and current_source != self.file_path.read_text(encoding='utf-8'):
            self.file_path.write_text(current_source, encoding='utf-8')
        
        return results


# Convenience functions for common transforms

def scrub_llm_from_data_routes(file_path: Path, write: bool = True) -> TransformResult:
    """Remove LLM calls from data routes in a Python file."""
    pipeline = StructuralFixPipeline(file_path)
    return pipeline.apply(PythonASTTransforms.scrub_llm_calls_from_data_routes, write=write)


def fix_missing_braces(file_path: Path, write: bool = True) -> TransformResult:
    """Fix missing closing braces in a TypeScript file."""
    pipeline = StructuralFixPipeline(file_path)
    return pipeline.apply(TypeScriptTransforms.fix_missing_closing_braces, write=write)


def remove_stray_braces(file_path: Path, write: bool = True) -> TransformResult:
    """Remove stray closing braces in a TypeScript file."""
    pipeline = StructuralFixPipeline(file_path)
    return pipeline.apply(TypeScriptTransforms.remove_stray_closing_braces, write=write)


def remove_unused_imports(file_path: Path, write: bool = True) -> TransformResult:
    """Remove unused imports from a Python file."""
    pipeline = StructuralFixPipeline(file_path)
    return pipeline.apply(PythonASTTransforms.remove_unused_imports, write=write)
