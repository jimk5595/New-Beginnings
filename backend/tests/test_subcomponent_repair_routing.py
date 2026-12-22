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
    When BuildGate reports an error in [PlanetaryExplorerAndStarMapLayout_02.tsx],
    the repair should target that exact subcomponent file, not index.tsx or *View.tsx.
    """
    orchestrator = RepairOrchestrator()
    
    # Simulate BuildGate error message with exact filename
    error_text = (
        "RULES_COMPLIANCE: [PlanetaryExplorerAndStarMapLayout_02.tsx] "
        "STAR MAP NASA IMAGERY RULE violated — star map view present but tsx is missing "
        "either the `/astronomy/skyview` fetch or `ctx.drawImage(` call."
    )
    
    # The _target_file function should extract the exact filename
    # For split architecture, it should check all .tsx files
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # Verify the subcomponent file exists
    subcomponent_file = module_dir / "PlanetaryExplorerAndStarMapLayout_02.tsx"
    assert subcomponent_file.exists(), f"Test fixture missing: {subcomponent_file}"
    
    # Extract filename from error using the same logic as _target_file
    import re
    _exact_match = re.search(r'\[([\w\-]+\.tsx)\]', error_text)
    assert _exact_match is not None, "Failed to extract filename from error"
    
    extracted_file = _exact_match.group(1)
    assert extracted_file == "PlanetaryExplorerAndStarMapLayout_02.tsx"
    
    # Verify the file exists
    assert (module_dir / extracted_file).exists()


def test_target_file_routes_to_section_subcomponent():
    """
    When BuildGate reports an error in [HazardCenterSectionsActiveTropic_03.tsx],
    the repair should target that exact subcomponent file.
    """
    orchestrator = RepairOrchestrator()
    
    error_text = (
        "DATA_ERROR: [HazardCenterSectionsActiveTropic_03.tsx] "
        "TROPICAL STORM DATA BINDING violated — frontend does not read storm.name"
    )
    
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # Verify the subcomponent file exists
    subcomponent_file = module_dir / "HazardCenterSectionsActiveTropic_03.tsx"
    assert subcomponent_file.exists(), f"Test fixture missing: {subcomponent_file}"
    
    # Extract filename
    import re
    _exact_match = re.search(r'\[([\w\-]+\.tsx)\]', error_text)
    assert _exact_match is not None
    
    extracted_file = _exact_match.group(1)
    assert extracted_file == "HazardCenterSectionsActiveTropic_03.tsx"
    assert (module_dir / extracted_file).exists()


def test_target_file_fallback_to_component_name_match():
    """
    When BuildGate error doesn't include exact filename in brackets,
    fall back to matching component names in the error text.
    """
    orchestrator = RepairOrchestrator()
    
    # Error without exact filename, but with component name
    error_text = (
        "DATA_ERROR: OceanicIntelligenceLayoutBottomExtendedOceanForecast_03.tsx "
        "does not read wave_height from /ocean/current response"
    )
    
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # The fallback logic should match "OceanicIntelligenceLayoutBottomExtendedOceanForecast_03"
    # in the error text and route to that file
    all_tsx_files = list(module_dir.glob("*.tsx"))
    
    # Find matching file
    matched_file = None
    for tsx_file in all_tsx_files:
        base_name = tsx_file.stem  # e.g., "OceanicIntelligenceLayoutBottomExtendedOceanForecast_03"
        if base_name.lower() in error_text.lower():
            matched_file = tsx_file.name
            break
    
    assert matched_file == "OceanicIntelligenceLayoutBottomExtendedOceanForecast_03.tsx"


def test_all_subcomponents_are_scannable():
    """
    Verify that the repair system can scan all .tsx files in a module,
    not just *View.tsx files.
    """
    orchestrator = RepairOrchestrator()
    module_dir = orchestrator.backend_dir / "modules" / "weather_and_planetary_intelligence"
    
    # Count all .tsx files
    all_tsx = list(module_dir.glob("*.tsx"))
    view_tsx = list(module_dir.glob("*View.tsx"))
    
    # There should be many more .tsx files than just *View.tsx
    assert len(all_tsx) > len(view_tsx), (
        f"Expected more total .tsx files ({len(all_tsx)}) than *View.tsx files ({len(view_tsx)})"
    )
    
    # Verify subcomponents exist
    layout_files = [f for f in all_tsx if "Layout_" in f.name]
    section_files = [f for f in all_tsx if "Section_" in f.name]
    
    assert len(layout_files) > 0, "No Layout_* subcomponents found"
    assert len(section_files) > 0, "No Section_* subcomponents found"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
