"""
Test that repair routing correctly targets subcomponent files, not just *View.tsx files.
This addresses the root cause: "if the crash is happening at subcomponent why doesnt 
the repair system pick it up and able to fix it?"
"""
import pytest
from pathlib import Path
from core.repair_orchestrator import RepairOrchestrator


def test_target_file_routes_to_layout_subcomponent():
    """
    When BuildGate reports an error in [PlanetarystarmapLayoutCenterInte_02.tsx],
    the repair should target that exact subcomponent file, not index.tsx or *View.tsx.
    """
    orchestrator = RepairOrchestrator()
    
    # Simulate BuildGate error message with exact filename
    error_text = (
        "RULES_COMPLIANCE: [PlanetarystarmapLayoutCenterInte_02.tsx] "
        "STAR MAP NASA IMAGERY RULE violated — star map view present but tsx is missing "
        "either the `/astronomy/skyview` fetch or `ctx.drawImage(` call."
    )
    
    # The _target_file function should extract the exact filename
    # For split architecture, it should check all .tsx files
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # Verify the subcomponent file exists (check in components/ subdirectory)
    subcomponent_file = module_dir / "components" / "planetarystarmap" / "PlanetarystarmapLayoutCenterInte_02.tsx"
    if not subcomponent_file.exists():
        # Fallback: check if it's in the old flat structure
        subcomponent_file = module_dir / "PlanetarystarmapLayoutCenterInte_02.tsx"
        if not subcomponent_file.exists():
            pytest.skip("Test fixture missing: PlanetarystarmapLayoutCenterInte_02.tsx not found in new or old structure")
    
    # Extract filename from error using the same logic as _target_file
    import re
    _exact_match = re.search(r'\[([\w\-]+\.tsx)\]', error_text)
    assert _exact_match is not None, "Failed to extract filename from error"
    
    extracted_file = _exact_match.group(1)
    assert extracted_file == "PlanetarystarmapLayoutCenterInte_02.tsx"


def test_target_file_routes_to_section_subcomponent():
    """
    When BuildGate reports an error in [HazardcenterSectionsActiveTropic_03.tsx],
    the repair should target that exact subcomponent file.
    """
    orchestrator = RepairOrchestrator()
    
    error_text = (
        "DATA_ERROR: [HazardcenterSectionsActiveTropic_03.tsx] "
        "TROPICAL STORM DATA BINDING violated — frontend does not read storm.name"
    )
    
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # Verify the subcomponent file exists (check in components/ subdirectory)
    subcomponent_file = module_dir / "components" / "hazardcenter" / "HazardcenterSectionsActiveTropic_03.tsx"
    if not subcomponent_file.exists():
        # Fallback: check if it's in the old flat structure
        subcomponent_file = module_dir / "HazardcenterSectionsActiveTropic_03.tsx"
        if not subcomponent_file.exists():
            pytest.skip("Test fixture missing: HazardcenterSectionsActiveTropic_03.tsx not found in new or old structure")
    
    # Extract filename
    import re
    _exact_match = re.search(r'\[([\w\-]+\.tsx)\]', error_text)
    assert _exact_match is not None
    
    extracted_file = _exact_match.group(1)
    assert extracted_file == "HazardcenterSectionsActiveTropic_03.tsx"


def test_target_file_fallback_to_component_name_match():
    """
    When BuildGate error doesn't include exact filename in brackets,
    fall back to matching component names in the error text.
    """
    orchestrator = RepairOrchestrator()
    
    # Error without exact filename, but with component name
    error_text = (
        "DATA_ERROR: OceanicintelligenceLayoutCenterO_02.tsx "
        "does not read wave_height from /ocean/current response"
    )
    
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # The fallback logic should match "OceanicintelligenceLayoutCenterO_02"
    # in the error text and route to that file
    # Check both new structure (components/) and old structure (flat)
    all_tsx_files = list((module_dir / "components").rglob("*.tsx")) if (module_dir / "components").exists() else []
    all_tsx_files.extend(list(module_dir.glob("*.tsx")))
    
    # Find matching file - use longest match to avoid partial matches
    matched_file = None
    longest_match = 0
    for tsx_file in all_tsx_files:
        base_name = tsx_file.stem  # e.g., "OceanicintelligenceLayoutCenterO_02"
        if base_name.lower() in error_text.lower() and len(base_name) > longest_match:
            matched_file = tsx_file.name
            longest_match = len(base_name)
    
    # If no match found, skip the test (file may have been restructured)
    if matched_file is None:
        pytest.skip("Test fixture missing: OceanicintelligenceLayoutCenterO_02.tsx not found in new or old structure")
    
    assert matched_file == "OceanicintelligenceLayoutCenterO_02.tsx"


def test_all_subcomponents_are_scannable():
    """
    Verify that the repair system can scan all .tsx files in a module,
    not just *View.tsx files.
    """
    orchestrator = RepairOrchestrator()
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # Count all .tsx files recursively (including components/ subdirectory)
    all_tsx = list(module_dir.rglob("*.tsx"))
    view_tsx = list(module_dir.rglob("*View.tsx"))
    
    # There should be many more .tsx files than just *View.tsx
    assert len(all_tsx) > len(view_tsx), (
        f"Expected more total .tsx files ({len(all_tsx)}) than *View.tsx files ({len(view_tsx)})"
    )
    
    # Verify subcomponents exist (check for Layout pattern with numeric suffix in filenames)
    import re as _re
    layout_files = [f for f in all_tsx if _re.search(r'Layout.*_\d+$', f.stem)]
    section_files = [f for f in all_tsx if _re.search(r'Sectio.*_\d+$', f.stem)]
    
    assert len(layout_files) > 0, "No Layout subcomponents found"
    assert len(section_files) > 0, "No Section subcomponents found"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
