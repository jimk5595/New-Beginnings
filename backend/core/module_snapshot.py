import hashlib
import json
import shutil
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Dict, Optional, Tuple


class ModuleSnapshot:
    """Content-addressed snapshot system for module directories.
    
    Provides atomic snapshot/restore for repair transactions.
    Each snapshot is identified by a content hash for deduplication.
    """
    
    def __init__(self, module_dir: Path, snapshot_base: Optional[Path] = None):
        """
        Args:
            module_dir: Path to the module directory to snapshot
            snapshot_base: Base directory for storing snapshots (default: module_dir/.snapshots)
        """
        self.module_dir = Path(module_dir)
        self.snapshot_base = snapshot_base or (self.module_dir / ".snapshots")
        self.snapshot_base.mkdir(parents=True, exist_ok=True)
        
    def _compute_content_hash(self, file_path: Path) -> str:
        """Compute SHA256 hash of file content."""
        try:
            content = file_path.read_bytes()
            return hashlib.sha256(content).hexdigest()[:16]
        except Exception:
            return ""
    
    def _get_manifest_path(self, snapshot_id: str) -> Path:
        """Get path to snapshot manifest file."""
        return self.snapshot_base / f"{snapshot_id}.manifest.json"
    
    def _get_snapshot_dir(self, snapshot_id: str) -> Path:
        """Get path to snapshot directory."""
        return self.snapshot_base / snapshot_id
    
    def create_snapshot(self, label: str = "") -> Tuple[str, Dict]:
        """
        Create a content-addressed snapshot of the module directory.
        
        Args:
            label: Optional human-readable label for the snapshot
            
        Returns:
            Tuple of (snapshot_id, manifest_dict)
        """
        timestamp = datetime.now().isoformat()
        manifest = {
            "timestamp": timestamp,
            "label": label,
            "module_dir": str(self.module_dir),
            "files": {},
            "total_size": 0
        }
        
        # Walk module directory and record all files
        skip_dirs = {".snapshots", "node_modules", "__pycache__", ".git", "venv", "dist", "build"}
        
        for root, dirs, files in self.module_dir.walk():
            # Skip excluded directories
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            
            for file_name in files:
                file_path = Path(root) / file_name
                rel_path = file_path.relative_to(self.module_dir)
                
                try:
                    stat = file_path.stat()
                    content_hash = self._compute_content_hash(file_path)
                    
                    manifest["files"][str(rel_path)] = {
                        "hash": content_hash,
                        "size": stat.st_size,
                        "mtime": stat.st_mtime
                    }
                    manifest["total_size"] += stat.st_size
                except Exception as e:
                    manifest["files"][str(rel_path)] = {
                        "error": str(e),
                        "size": 0,
                        "mtime": 0
                    }
        
        # Generate snapshot ID from manifest content
        manifest_json = json.dumps(manifest, sort_keys=True)
        snapshot_id = hashlib.sha256(manifest_json.encode()).hexdigest()[:12]
        
        # Copy files to snapshot directory
        snapshot_dir = self._get_snapshot_dir(snapshot_id)
        snapshot_dir.mkdir(parents=True, exist_ok=True)
        
        for rel_path_str in manifest["files"]:
            src_path = self.module_dir / rel_path_str
            dst_path = snapshot_dir / rel_path_str
            
            if src_path.exists() and src_path.is_file():
                dst_path.parent.mkdir(parents=True, exist_ok=True)
                try:
                    shutil.copy2(src_path, dst_path)
                except Exception:
                    pass
        
        # Save manifest
        manifest_path = self._get_manifest_path(snapshot_id)
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        
        return snapshot_id, manifest
    
    def restore_snapshot(self, snapshot_id: str) -> bool:
        """
        Restore module directory to a previous snapshot state.
        
        Args:
            snapshot_id: ID of the snapshot to restore
            
        Returns:
            True if restore succeeded, False otherwise
        """
        manifest_path = self._get_manifest_path(snapshot_id)
        if not manifest_path.exists():
            return False
        
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            return False
        
        snapshot_dir = self._get_snapshot_dir(snapshot_id)
        if not snapshot_dir.exists():
            return False
        
        # Remove current module files (except .snapshots)
        skip_dirs = {".snapshots", "node_modules", "__pycache__", ".git", "venv"}
        
        for root, dirs, files in self.module_dir.walk():
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            
            for file_name in files:
                file_path = Path(root) / file_name
                try:
                    file_path.unlink()
                except Exception:
                    pass
        
        # Restore files from snapshot
        for rel_path_str in manifest["files"]:
            src_path = snapshot_dir / rel_path_str
            dst_path = self.module_dir / rel_path_str
            
            if src_path.exists() and src_path.is_file():
                dst_path.parent.mkdir(parents=True, exist_ok=True)
                try:
                    shutil.copy2(src_path, dst_path)
                except Exception:
                    pass
        
        return True
    
    def list_snapshots(self) -> list:
        """List all available snapshots with metadata."""
        snapshots = []
        
        for manifest_file in self.snapshot_base.glob("*.manifest.json"):
            try:
                manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
                snapshot_id = manifest_file.stem.replace(".manifest", "")
                
                snapshots.append({
                    "id": snapshot_id,
                    "timestamp": manifest.get("timestamp"),
                    "label": manifest.get("label", ""),
                    "file_count": len(manifest.get("files", {})),
                    "total_size": manifest.get("total_size", 0)
                })
            except Exception:
                pass
        
        # Sort by timestamp, newest first
        snapshots.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
        return snapshots
    
    def delete_snapshot(self, snapshot_id: str) -> bool:
        """Delete a snapshot and its files."""
        try:
            manifest_path = self._get_manifest_path(snapshot_id)
            snapshot_dir = self._get_snapshot_dir(snapshot_id)
            
            if manifest_path.exists():
                manifest_path.unlink()
            
            if snapshot_dir.exists():
                shutil.rmtree(snapshot_dir)
            
            return True
        except Exception:
            return False
    
    def cleanup_old_snapshots(self, keep_count: int = 5):
        """Remove old snapshots, keeping only the most recent ones."""
        snapshots = self.list_snapshots()
        
        if len(snapshots) <= keep_count:
            return
        
        # Delete oldest snapshots
        for snapshot in snapshots[keep_count:]:
            self.delete_snapshot(snapshot["id"])


class RepairTransaction:
    """Manages atomic repair operations with snapshot/rollback support."""
    
    def __init__(self, module_dir: Path, snapshot_manager: Optional[ModuleSnapshot] = None):
        """
        Args:
            module_dir: Path to the module directory
            snapshot_manager: Optional ModuleSnapshot instance (created if not provided)
        """
        self.module_dir = Path(module_dir)
        self.snapshot_manager = snapshot_manager or ModuleSnapshot(module_dir)
        self.pre_snapshot_id = None
        self.post_snapshot_id = None
        self.transaction_active = False
    
    def begin(self, label: str = "") -> str:
        """
        Begin a repair transaction by creating a pre-repair snapshot.
        
        Args:
            label: Optional label for the snapshot
            
        Returns:
            Snapshot ID of the pre-repair state
        """
        if self.transaction_active:
            raise RuntimeError("Transaction already active")
        
        self.pre_snapshot_id, _ = self.snapshot_manager.create_snapshot(
            label=f"pre-repair-{label}" if label else "pre-repair"
        )
        self.transaction_active = True
        
        return self.pre_snapshot_id
    
    def commit(self, label: str = "") -> str:
        """
        Commit the transaction by creating a post-repair snapshot.
        
        Args:
            label: Optional label for the snapshot
            
        Returns:
            Snapshot ID of the post-repair state
        """
        if not self.transaction_active:
            raise RuntimeError("No active transaction")
        
        self.post_snapshot_id, _ = self.snapshot_manager.create_snapshot(
            label=f"post-repair-{label}" if label else "post-repair"
        )
        self.transaction_active = False
        
        # Clean up old snapshots
        self.snapshot_manager.cleanup_old_snapshots(keep_count=5)
        
        return self.post_snapshot_id
    
    def rollback(self) -> bool:
        """
        Rollback the transaction by restoring the pre-repair snapshot.
        
        Returns:
            True if rollback succeeded, False otherwise
        """
        if not self.transaction_active:
            return False
        
        if not self.pre_snapshot_id:
            return False
        
        success = self.snapshot_manager.restore_snapshot(self.pre_snapshot_id)
        self.transaction_active = False
        
        return success
    
    def get_pre_snapshot_id(self) -> Optional[str]:
        """Get the ID of the pre-repair snapshot."""
        return self.pre_snapshot_id
    
    def get_post_snapshot_id(self) -> Optional[str]:
        """Get the ID of the post-repair snapshot."""
        return self.post_snapshot_id
