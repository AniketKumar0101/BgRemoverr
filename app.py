"""
===================================================================================
BGClear Studio Pro - AI Background Removal & Biometric Photo Suite
===================================================================================
Architecture:
  1. In-Memory Caching & Revision Control:
     - LRUCache: O(1) HashMap + Doubly Linked List for instant repeated preset/backdrop switches.
     - HistoryStackManager: Bounded undo / redo state manager (max 15 states).
     - Queue-based Batch Processing: FIFO collections.deque for multi-image pipelines.
  2. Computer Vision & Image Processing:
     - Hybrid AI Segmentation: BiRefNet + ISNet-Anime routing with OpenCV GrabCut fallback.
     - Alpha Refinement & Halo Decontamination: Sub-pixel foreground edge cleanup.
     - Studio Output Modes: Country Visa & Passport ID presets, E-Commerce Product Card,
       interactive Touch-Up Brush commits, and 300 DPI PNG/WebP/JPG/PDF exports.
  3. Local Audit Persistence:
     - SQLite3 (WAL mode) operation logging and metrics aggregation.
===================================================================================
"""

import os
import gc
import io
import time
import base64
import hashlib
import sqlite3
import zipfile
import collections
from datetime import datetime
from typing import Optional, Tuple, Dict, Any, List

from flask import Flask, request, jsonify, render_template, send_file
from PIL import Image, ImageFilter, ImageOps, ImageEnhance, ImageDraw
import numpy as np
import cv2

# Dedicated Ultra-Precision Multi-Pass SOTA Inference Engine
MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.models')
os.environ['U2NET_HOME'] = MODELS_DIR
os.environ['REMBG_HOME'] = MODELS_DIR

HAS_REMBG = True
_rembg_sessions: Dict[str, Any] = {}
SUPPORTED_MODELS = ("birefnet-general-lite", "isnet-anime", "isnet-general-use", "silueta", "u2net", "u2netp")


def get_container_mem_limit_mb() -> Optional[int]:
    """Return Linux cgroup memory limit in MB if constrained, else None."""
    for cg_path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        if os.path.exists(cg_path):
            try:
                raw = open(cg_path, "r", encoding="utf-8").read().strip()
                if raw != "max":
                    val_mb = int(int(raw) / (1024 * 1024))
                    if 64 <= val_mb < 32768:
                        return val_mb
            except Exception:
                pass
    return None


def is_cloud_env() -> bool:
    """True when running in Railway/Docker cloud deployment."""
    flag = os.environ.get("CLOUD_LOW_MEM", "").strip().lower()
    if flag in ("1", "true", "yes"):
        return True
    if flag in ("0", "false", "no"):
        return False
    limit_mb = get_container_mem_limit_mb()
    return limit_mb is not None and limit_mb < 2200


def is_low_memory_env() -> bool:
    """Keep backward-compatible helper name for cloud memory tier checks."""
    return is_cloud_env()


def get_rembg_session(model_name: str = "birefnet-general-lite"):
    """
    Retrieve or lazily initialize an optimized ONNX session for the requested model.
    On cloud containers, uses memory-lean ORT options and single-session caching.
    """
    global _rembg_sessions
    cloud = is_cloud_env()
    key = model_name if model_name in SUPPORTED_MODELS else "birefnet-general-lite"
    if _rembg_sessions.get(key) is None:
        try:
            if cloud and _rembg_sessions:
                _rembg_sessions.clear()
                gc.collect()

            os.environ['U2NET_HOME'] = MODELS_DIR
            os.environ['REMBG_HOME'] = MODELS_DIR
            import rembg
            import onnxruntime as ort

            sess_opts = ort.SessionOptions()
            cpu_threads = min(4 if cloud else 8, os.cpu_count() or 2)
            sess_opts.intra_op_num_threads = cpu_threads
            sess_opts.inter_op_num_threads = 1
            sess_opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
            sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            sess_opts.enable_cpu_mem_arena = not cloud
            sess_opts.enable_mem_pattern = not cloud

            _rembg_sessions[key] = rembg.new_session(key, sess_opts=sess_opts)
            print(f"✅ Initialized '{key}' session ({cpu_threads} CPU threads, cloud={cloud}) from {MODELS_DIR}")
        except Exception as e:
            print(f"Failed to initialize '{key}' session:", e)
            _rembg_sessions[key] = None
    return _rembg_sessions.get(key)

active_session = {
    "source_bytes": None,
    "cutout_bytes": None,
    "current_filename": "portrait.jpg",
}

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16 MB max upload
DB_PATH = os.path.join(os.path.dirname(__file__), 'studio_telemetry.db')


# ===================================================================================
# 1. IN-MEMORY LEAST RECENTLY USED (LRU) CACHE (O(1) GET & PUT)
# ===================================================================================
class Node:
    """
    Doubly Linked List Node for LRU Cache.
    Time Complexity: O(1) pointer updates.
    Space Complexity: O(1) per node.
    """
    def __init__(self, key: str, value: bytes, meta: Optional[Dict[str, Any]] = None):
        self.key: str = key                    # md5 hash identifier
        self.value: bytes = value              # Processed PNG image bytes
        self.meta: Dict[str, Any] = meta or {} # Operation metadata, size, timestamps
        self.prev: Optional['Node'] = None
        self.next: Optional['Node'] = None
        self.hits: int = 0


class LRUCache:
    """
    Textbook Least Recently Used (LRU) Cache implementation combining:
      1. Hash Map (dict): Maps key -> Node for O(1) lookups.
      2. Doubly Linked List: Dummy Head (MRU) <-> Dummy Tail (LRU) for O(1) removal/insertion.

    Time Complexity:
      - get(key): O(1)
      - put(key, val): O(1)
    Space Complexity:
      - O(Capacity) bounded in RAM.
    """
    def __init__(self, capacity: int = 5):
        self.capacity: int = capacity
        self.cache: Dict[str, Node] = {}
        self.head: Node = Node("__HEAD__", b"")  # Most Recently Used (MRU) sentinel
        self.tail: Node = Node("__TAIL__", b"")  # Least Recently Used (LRU) sentinel
        self.head.next = self.tail
        self.tail.prev = self.head
        self.total_hits: int = 0
        self.total_misses: int = 0

    def _remove(self, node: Node) -> None:
        """Helper: Detach an existing node from the Doubly Linked List (O(1))."""
        prev_node = node.prev
        next_node = node.next
        if prev_node and next_node:
            prev_node.next = next_node
            next_node.prev = prev_node

    def _add_to_head(self, node: Node) -> None:
        """Helper: Insert a node right after the dummy head (MRU position) (O(1))."""
        first = self.head.next
        node.prev = self.head
        node.next = first
        if first:
            first.prev = node
        self.head.next = node

    def get(self, key: str) -> Optional[bytes]:
        """
        Fetch value from cache in O(1) time.
        If found, move node to MRU head and increment hit counters.
        """
        if key in self.cache:
            node = self.cache[key]
            self._remove(node)
            self._add_to_head(node)
            self.total_hits += 1
            node.hits += 1
            return node.value
        self.total_misses += 1
        return None

    def put(self, key: str, value: bytes, meta: Optional[Dict[str, Any]] = None) -> None:
        """
        Insert or update a key-value pair in O(1) time.
        If capacity is reached, evict the Least Recently Used node before dummy tail.
        """
        if key in self.cache:
            node = self.cache[key]
            node.value = value
            node.meta = meta or node.meta
            self._remove(node)
            self._add_to_head(node)
            return

        if len(self.cache) >= self.capacity:
            # Evict LRU node (tail.prev)
            lru_node = self.tail.prev
            if lru_node and lru_node != self.head:
                self._remove(lru_node)
                del self.cache[lru_node.key]

        new_node = Node(key, value, meta)
        self.cache[key] = new_node
        self._add_to_head(new_node)

    def get_state(self) -> Dict[str, Any]:
        """Return serialized state of the Doubly Linked List for visualizer HUD."""
        nodes_list = []
        curr = self.head.next
        total_bytes = 0

        while curr and curr != self.tail:
            total_bytes += len(curr.value)
            nodes_list.append({
                "short_key": curr.key[:8],
                "operation": curr.meta.get("operation", "UNKNOWN"),
                "size_kb": round(len(curr.value) / 1024, 1),
                "hits": curr.hits,
                "timestamp": curr.meta.get("timestamp", "")
            })
            curr = curr.next

        total_requests = self.total_hits + self.total_misses
        hit_ratio = round((self.total_hits / total_requests * 100), 1) if total_requests > 0 else 0.0

        return {
            "capacity": self.capacity,
            "current_size": len(self.cache),
            "total_hits": self.total_hits,
            "total_misses": self.total_misses,
            "hit_ratio_percent": hit_ratio,
            "memory_saved_mb": round(total_bytes / (1024 * 1024), 2),
            "order_mru_to_lru": nodes_list
        }


# ===================================================================================
# 2. BOUNDED TWO-STACK UNDO/REDO ENGINE (O(1) PUSH & POP)
# ===================================================================================
class HistoryStackManager:
    """
    Two-Stack History Manager supporting multi-step Undo and Redo operations.
    Data Structures:
      - undo_stack: List[dict] (bounded to max_size=15 to prevent memory exhaustion)
      - redo_stack: List[dict]
    Time Complexity:
      - push(): O(1)
      - undo(): O(1)
      - redo(): O(1)
      - jump_to_state(): O(N) where N <= max_size
    """
    def __init__(self, max_size: int = 15):
        self.max_size: int = max_size
        self.undo_stack: List[Dict[str, Any]] = []
        self.redo_stack: List[Dict[str, Any]] = []
        self.action_counter: int = 0

    def clear(self) -> None:
        """Clear both undo and redo stacks and reset action counter."""
        self.undo_stack.clear()
        self.redo_stack.clear()
        self.action_counter = 0

    def reset(
        self,
        initial_bytes: bytes,
        source_bytes: Optional[bytes] = None,
        filename: str = "image.png",
        operation: str = "REMOVE_BG",
        cutout_bytes: Optional[bytes] = None
    ) -> None:
        """Reset the history stack when a new asset is loaded, establishing the cleaned cutout as the base state."""
        self.clear()
        self.push(
            operation=operation,
            image_bytes=initial_bytes,
            source_bytes=source_bytes or initial_bytes,
            cutout_bytes=cutout_bytes or initial_bytes,
            filename=filename,
            params={"is_base": True}
        )

    def push(
        self,
        operation: str,
        image_bytes: bytes,
        source_bytes: Optional[bytes] = None,
        cutout_bytes: Optional[bytes] = None,
        filename: str = "image.png",
        params: Optional[Dict[str, Any]] = None
    ) -> None:
        """Push a new state onto undo_stack and clear redo_stack."""
        self.action_counter += 1
        state = {
            "id": self.action_counter,
            "operation": operation,
            "filename": filename,
            "source_bytes": source_bytes,
            "cutout_bytes": cutout_bytes,
            "processed_bytes": image_bytes,
            "image_bytes": image_bytes,
            "params": params or {},
            "timestamp": datetime.now().strftime("%H:%M:%S")
        }
        self.undo_stack.append(state)

        # Enforce bounded memory constraint: pop oldest state (after base if possible) if exceeding max_size
        if len(self.undo_stack) > self.max_size:
            # Preserve base state at index 0 if it is the base original, otherwise pop 0
            if len(self.undo_stack) > 2 and self.undo_stack[0].get("params", {}).get("is_base"):
                self.undo_stack.pop(1)
            else:
                self.undo_stack.pop(0)

        # New user action invalidates the redo history
        self.redo_stack.clear()

    def undo(self) -> Optional[Dict[str, Any]]:
        """Pop top state from undo_stack, push to redo_stack, return new active state."""
        if len(self.undo_stack) <= 1:
            return None  # Cannot undo past initial base image

        current_state = self.undo_stack.pop()
        self.redo_stack.append(current_state)
        return self.undo_stack[-1]

    def redo(self) -> Optional[Dict[str, Any]]:
        """Pop from redo_stack, push back to undo_stack, return restored state."""
        if not self.redo_stack:
            return None

        restored_state = self.redo_stack.pop()
        self.undo_stack.append(restored_state)
        return restored_state

    def jump_to_state(self, target_id: int) -> Optional[Dict[str, Any]]:
        """Jump to a specific state by ID by transferring states between undo and redo stacks."""
        # 1. Check if target_id is in undo_stack
        target_idx = -1
        for i, s in enumerate(self.undo_stack):
            if s["id"] == target_id:
                target_idx = i
                break

        if target_idx != -1:
            # Pop elements above target_idx to redo_stack
            while len(self.undo_stack) - 1 > target_idx:
                popped = self.undo_stack.pop()
                self.redo_stack.append(popped)
            return self.undo_stack[-1]

        # 2. Check if target_id is in redo_stack
        target_in_redo = any(s["id"] == target_id for s in self.redo_stack)
        if target_in_redo:
            while self.redo_stack:
                item = self.redo_stack.pop()
                self.undo_stack.append(item)
                if item["id"] == target_id:
                    return item

        return None

    def get_state(self) -> Dict[str, Any]:
        """Return stack summary for real-time frontend visualization."""
        return {
            "undo_depth": len(self.undo_stack),
            "redo_depth": len(self.redo_stack),
            "max_capacity": self.max_size,
            "undo_operations": [
                {
                    "id": s["id"],
                    "op": s["operation"],
                    "time": s["timestamp"],
                    "filename": s.get("filename", ""),
                    "is_base": bool(s.get("params", {}).get("is_base"))
                }
                for s in self.undo_stack
            ],
            "redo_operations": [
                {
                    "id": s["id"],
                    "op": s["operation"],
                    "time": s["timestamp"],
                    "filename": s.get("filename", ""),
                    "is_base": bool(s.get("params", {}).get("is_base"))
                }
                for s in reversed(self.redo_stack)
            ]
        }


# Global Cache & History Managers
lru_cache = LRUCache(capacity=5)
history_manager = HistoryStackManager(max_size=15)


# ===================================================================================
# 3. SQLITE DATABASE TELEMETRY & AUDIT LOGGER
# ===================================================================================
def init_db() -> None:
    """Initialize local SQLite database table for operations telemetry."""
    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.cursor()
        cursor.execute("PRAGMA journal_mode = WAL;")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS processing_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                operation TEXT NOT NULL,
                latency_ms REAL NOT NULL,
                cache_status TEXT NOT NULL,
                file_size_kb REAL NOT NULL,
                sql_preview TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)
        conn.commit()


def log_operation_to_db(filename: str, operation: str, latency_ms: float, cache_status: str, file_size_kb: float) -> str:
    """Insert an execution log into SQLite and return the raw SQL executed."""
    sql_query = (
        "INSERT INTO processing_logs (filename, operation, latency_ms, cache_status, file_size_kb, sql_preview) "
        f"VALUES ('{filename}', '{operation}', {latency_ms:.2f}, '{cache_status}', {file_size_kb:.2f}, 'INSERT');"
    )
    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO processing_logs (filename, operation, latency_ms, cache_status, file_size_kb, sql_preview)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (filename, operation, round(latency_ms, 2), cache_status, round(file_size_kb, 2), sql_query))
        conn.commit()
    return sql_query


def get_db_telemetry() -> Dict[str, Any]:
    """Execute aggregate SQL queries for operation latency and cache hit telemetry."""
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()

        # Aggregate Metrics Query (computes true arithmetic mean of actual processing operations)
        agg_sql = """
            SELECT 
                COUNT(*) as total_jobs,
                COALESCE(AVG(CASE WHEN cache_status = 'MISS' AND latency_ms < 10000 THEN latency_ms ELSE NULL END),
                         AVG(CASE WHEN latency_ms < 10000 THEN latency_ms ELSE NULL END), 0.0) as avg_latency,
                COALESCE(SUM(CASE WHEN cache_status = 'HIT' THEN 1 ELSE 0 END), 0) as total_hits,
                COALESCE(SUM(CASE WHEN cache_status = 'MISS' THEN 1 ELSE 0 END), 0) as total_misses
            FROM processing_logs;
        """
        cursor.execute(agg_sql)
        row = cursor.fetchone()

        total_jobs = row["total_jobs"]
        avg_latency = round(row["avg_latency"], 1)
        total_hits = row["total_hits"]
        total_misses = row["total_misses"]
        hit_ratio = round((total_hits / total_jobs * 100), 1) if total_jobs > 0 else 0.0

        # Recent 8 Logs Query
        recent_sql = "SELECT id, filename, operation, latency_ms, cache_status, created_at FROM processing_logs ORDER BY id DESC LIMIT 8;"
        cursor.execute(recent_sql)
        recent_logs = [dict(r) for r in cursor.fetchall()]

    return {
        "metrics": {
            "total_jobs": total_jobs,
            "avg_latency_ms": avg_latency,
            "cache_hits": total_hits,
            "cache_misses": total_misses,
            "hit_ratio_percent": hit_ratio
        },
        "recent_logs": recent_logs,
        "executed_queries": [
            agg_sql.strip(),
            recent_sql.strip()
        ]
    }


# ===================================================================================
# 4. COMPUTER VISION & IMAGE PROCESSING ENGINE (OPENCV + PILLOW)
# ===================================================================================
class ImageProcessor:
    """
    Robust image processing engine with hybrid rembg and pure OpenCV GrabCut fallback.
    Guarantees 100% offline functionality without requiring cloud API keys.
    """

    @staticmethod
    def _detect_corner_bg(rgb_arr: np.ndarray) -> Tuple[Tuple[int, int, int], float]:
        """Estimate outer background color and uniformity (MAD) from upper-left and upper-right corners."""
        h, w = rgb_arr.shape[:2]
        tl = rgb_arr[:max(8, int(h * 0.15)), :max(8, int(w * 0.08))].reshape(-1, 3)
        tr = rgb_arr[:max(8, int(h * 0.15)), -max(8, int(w * 0.08)):].reshape(-1, 3)
        corners = np.concatenate([tl, tr], axis=0)
        med = np.median(corners, axis=0)
        mad = float(np.median(np.abs(corners.astype(np.float32) - med), axis=0).mean())
        return tuple(med.astype(np.uint8).tolist()), mad

    @staticmethod
    def _is_illustration(rgb_arr: np.ndarray) -> bool:
        """Fast (<5ms) gradient-flatness & micro-noise classifier for 2D/anime vs natural photos."""
        h, w = rgb_arr.shape[:2]
        scale = 512.0 / max(h, w)
        small = cv2.resize(rgb_arr, (max(32, int(w * scale)), max(32, int(h * scale))), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
        gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
        flat_ratio = float(np.mean(np.sqrt(gx * gx + gy * gy) < 8.0))
        blur = cv2.GaussianBlur(gray.astype(np.float32), (5, 5), 1.0)
        hf_noise = float(np.median(np.abs(gray.astype(np.float32) - blur)))
        return flat_ratio > 0.34 and hf_noise < 0.72

    @staticmethod
    def _predict_border_aware_mask(session: Any, pil_img: Image.Image) -> np.ndarray:
        """
        Run BiRefNet with proportional ~6.5% corner-matched padding when outer background is uniform
        so dark edge-touching clothing/limbs are preserved without smearing edge foregrounds.
        """
        rgb = pil_img.convert("RGB")
        arr = np.asarray(rgb)
        h, w = arr.shape[:2]
        bg_rgb, bg_mad = ImageProcessor._detect_corner_bg(arr)

        if bg_mad < 22.0:
            pad = max(32, int(max(h, w) * 0.065))
            padded = Image.new("RGB", (w + pad * 2, h + pad * 2), bg_rgb)
            padded.paste(rgb, (pad, pad))
            masks = session.predict(padded)
            return np.array(masks[0])[pad:pad + h, pad:pad + w]

        masks = session.predict(rgb)
        return np.array(masks[0])

    @staticmethod
    def refine_cutout_alpha(cutout_img: Image.Image) -> Image.Image:
        """
        SOTA Sub-Pixel Alpha Refinement & Edge Decontamination:
          1. Suppresses faint semi-transparent background haze when outer background is uniform.
          2. Clamps background ghosting (alpha <= 8 -> 0) and locks solid core (alpha >= 250 -> 255).
          3. Removes tiny detached floating noise specks via connected-component filtering.
          4. Fast OpenCV edge color decontamination on boundary pixels (0 < alpha < 238) to eliminate halos
             while leaving solid interior regions (eyes, hair, clothing) 100% untouched.
        """
        if cutout_img.mode != "RGBA":
            cutout_img = cutout_img.convert("RGBA")
        arr_rgba = np.asarray(cutout_img, dtype=np.uint8)
        rgb = arr_rgba[:, :, :3].copy()
        a = arr_rgba[:, :, 3].copy()
        h, w = a.shape

        # 1. Uniform outer-background haze cleanup (never touches solid >= 215 pixels)
        bg_pixels = rgb[a <= 15]
        if len(bg_pixels) > max(100, int(h * w * 0.03)):
            bg_med = np.median(bg_pixels, axis=0)
            bg_mad = float(np.median(np.abs(bg_pixels.astype(np.float32) - bg_med), axis=0).mean())
            if bg_mad < 15.0:
                dist = np.linalg.norm(rgb.astype(np.float32) - bg_med.astype(np.float32), axis=2)
                a = np.where((a < 215) & (dist < 24.0), 0, a)

        # 2. Clean residual low-alpha haze & lock solid foreground core
        a = np.where(a <= 8, 0, a)
        a = np.where(a >= 250, 255, a)

        # 3. Remove tiny detached floating dust/smudge specks
        fg_bin = (a > 25).astype(np.uint8)
        num_fg, fg_labels, fg_stats, _ = cv2.connectedComponentsWithStats(fg_bin, connectivity=8)
        if num_fg > 2:
            min_speck = max(40, int(h * w * 0.0004))
            for cid in range(1, num_fg):
                if fg_stats[cid, cv2.CC_STAT_AREA] < min_speck:
                    a[fg_labels == cid] = 0

        # 4. Sub-pixel smoothing + fast RGB edge color decontamination
        solid_mask = (a >= 238).astype(np.uint8)
        edge_mask = (a > 0) & (a < 238)
        if np.any(edge_mask) and np.any(solid_mask):
            a_blur = cv2.GaussianBlur(a, (3, 3), 0.45)
            a = np.where((a > 8) & (a < 250), a_blur, a)

            fg_only = rgb.copy()
            fg_only[solid_mask == 0] = 0
            sum_rgb = cv2.boxFilter(fg_only.astype(np.float32), -1, (7, 7), normalize=False)
            sum_w = cv2.boxFilter(solid_mask.astype(np.float32), -1, (7, 7), normalize=False)
            valid = (sum_w > 0.5) & edge_mask
            if np.any(valid):
                est_rgb = sum_rgb[valid] / sum_w[valid, np.newaxis]
                rgb[valid] = np.clip(0.35 * rgb[valid] + 0.65 * est_rgb, 0, 255).astype(np.uint8)

        return Image.fromarray(np.dstack([rgb, a]), mode="RGBA")

    @staticmethod
    def remove_background(image_bytes: bytes, model_name: str = "birefnet-general-lite") -> Tuple[bytes, str]:
        """
        Ultra-Precision & High-Speed Background Removal:
          1. Multi-threaded ONNX inference via BiRefNet SOTA (Ultra Precision).
          2. Border-aware adaptive padding (~6.5%) preventing dark/cropped edge clipping.
          3. Fast adaptive resolution (up to 1920px Full HD) maintaining low RAM usage.
          4. Sub-pixel alpha refinement & edge color decontamination for halo-free edges.
          5. Fast lossless PNG export via compress_level=1.
          6. Pure OpenCV GrabCut fallback if rembg is unavailable.
        """
        cloud = is_cloud_env()
        cgroup_mb = get_container_mem_limit_mb() if cloud else None
        strict_tiny_ram = cgroup_mb is not None and cgroup_mb < 850

        try:
            pil_img = Image.open(io.BytesIO(image_bytes))
            pil_img = ImageOps.exif_transpose(pil_img)

            res_cap = 1280 if strict_tiny_ram else (1600 if cloud else 1920)
            w, h = pil_img.size
            max_dim = max(w, h)
            if max_dim > res_cap:
                scale = res_cap / max_dim
                pil_img = pil_img.resize((int(w * scale), int(h * scale)), Image.Resampling.BILINEAR)

            rgb_img = pil_img.convert("RGB")
            arr_rgb = np.asarray(rgb_img)
            is_illus = ImageProcessor._is_illustration(arr_rgb)

            if strict_tiny_ram:
                session = get_rembg_session("silueta")
                if not session:
                    raise RuntimeError("No lightweight session available")
                mask_arr = ImageProcessor._predict_border_aware_mask(session, rgb_img)
                engine_label = "Silueta Fast Neural (512MB Tier)"
            elif cloud:
                # 1024x1024 DIS SOTA models (~914MB peak RAM, single active session to avoid OOM)
                chosen = "isnet-anime" if is_illus else "isnet-general-use"
                session = get_rembg_session(chosen)
                if not session:
                    raise RuntimeError(f"Failed to load {chosen}")
                if is_illus:
                    mask_arr = np.array(session.predict(rgb_img)[0])
                    engine_label = "ISNet-Anime SOTA (Cloud)"
                else:
                    mask_arr = ImageProcessor._predict_border_aware_mask(session, rgb_img)
                    engine_label = "ISNet-General SOTA (Cloud)"
            else:
                session = get_rembg_session("birefnet-general-lite")
                if not session:
                    raise RuntimeError("BiRefNet session unavailable")
                if is_illus:
                    anime_sess = get_rembg_session("isnet-anime")
                    if anime_sess:
                        m_anime = np.array(anime_sess.predict(rgb_img)[0])
                        m_lite = ImageProcessor._predict_border_aware_mask(session, rgb_img)
                        mask_arr = m_anime.copy()

                        bg_pixels = arr_rgb[mask_arr <= 15]
                        if len(bg_pixels) > max(100, int(arr_rgb.shape[0] * arr_rgb.shape[1] * 0.03)):
                            bg_med = np.median(bg_pixels, axis=0)
                            outer_mad = float(np.median(np.abs(bg_pixels.astype(np.float32) - bg_med), axis=0).mean())
                            if outer_mad < 18.0:
                                dist = np.linalg.norm(arr_rgb.astype(np.float32) - bg_med.astype(np.float32), axis=2)
                                hole_mask = (m_lite < 60) & (dist < 26.0)
                                mask_arr = np.where(hole_mask, np.minimum(mask_arr, m_lite), mask_arr)
                        engine_label = "Ultra Precision (Hybrid Neural + Anime SOTA)"
                    else:
                        mask_arr = ImageProcessor._predict_border_aware_mask(session, rgb_img)
                        engine_label = "Ultra Precision (BiRefNet SOTA)"
                else:
                    mask_arr = ImageProcessor._predict_border_aware_mask(session, rgb_img)
                    engine_label = "Ultra Precision (BiRefNet SOTA)"

            cutout_pil = rgb_img.convert("RGBA")
            cutout_pil.putalpha(Image.fromarray(mask_arr, mode="L"))
            refined_cutout = ImageProcessor.refine_cutout_alpha(cutout_pil)

            out_io = io.BytesIO()
            refined_cutout.save(out_io, format="PNG", compress_level=1)
            return out_io.getvalue(), engine_label
        except Exception as e:
            print("rembg inference error, falling back to OpenCV:", e)

        return ImageProcessor.remove_background_opencv(image_bytes), "OpenCV GrabCut (Offline Engine)"

    @staticmethod
    def remove_background_opencv(image_bytes: bytes) -> bytes:
        """
        Pure OpenCV GrabCut & Contour Segmentation:
          - Converts image to RGB NumPy array.
          - Runs cv2.grabCut with center bounding box.
          - Applies morphological closing to smooth edges.
          - Returns transparent PNG bytes.
        """
        # Decode image from bytes
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return image_bytes

        h, w = img.shape[:2]

        # Define GrabCut bounding box around subject (10% padding border)
        rect = (int(w * 0.08), int(h * 0.08), int(w * 0.84), int(h * 0.84))
        mask = np.zeros((h, w), np.uint8)
        bgd_model = np.zeros((1, 65), np.float64)
        fgd_model = np.zeros((1, 65), np.float64)

        try:
            cv2.grabCut(img, mask, rect, bgd_model, fgd_model, 4, cv2.GC_INIT_WITH_RECT)
            # 0, 2 are background; 1, 3 are foreground
            mask2 = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype('uint8')
        except Exception:
            # High-speed fallback: Otsu thresholding + edge morphological expansion
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            blurred = cv2.GaussianBlur(gray, (5, 5), 0)
            _, mask2 = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

        # Smooth edges with morphological operations
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        mask2 = cv2.morphologyEx(mask2, cv2.MORPH_CLOSE, kernel, iterations=2)
        mask2 = cv2.GaussianBlur(mask2, (3, 3), 0)

        # Merge BGR channels with alpha mask to create BGRA
        b, g, r = cv2.split(img)
        bgra = cv2.merge([b, g, r, mask2])

        # Encode back to PNG bytes
        is_success, buffer = cv2.imencode(".png", bgra)
        return buffer.tobytes() if is_success else image_bytes

    @staticmethod
    def add_sticker_border(image_bytes: bytes, thickness: int = 16, border_color: Tuple[int, int, int] = (255, 255, 255)) -> bytes:
        """
        Automated Die-Cut Sticker Generator:
          - Extracts alpha channel mask.
          - Dilates alpha contour using Pillow's ImageFilter.MaxFilter.
          - Composites a crisp white sticker contour behind the subject.
        """
        img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
        alpha = img.split()[-1]

        # Dilate alpha channel by thickness using MaxFilter
        filter_size = max(3, thickness if thickness % 2 != 0 else thickness + 1)
        dilated_alpha = alpha.filter(ImageFilter.MaxFilter(filter_size))

        # Create solid border layer
        border_layer = Image.new("RGBA", img.size, border_color + (255,))
        border_layer.putalpha(dilated_alpha)

        # Composite original subject on top of sticker border
        final_img = Image.alpha_composite(border_layer, img)

        out_io = io.BytesIO()
        final_img.save(out_io, format="PNG", compress_level=1)
        return out_io.getvalue()

    @staticmethod
    def add_drop_shadow(
        image_bytes: bytes,
        offset_x: int = 0,
        offset_y: int = 18,
        blur_radius: int = 22,
        opacity: float = 0.65,
        shadow_color: Tuple[int, int, int] = (0, 0, 0)
    ) -> bytes:
        """
        Dynamic Drop Shadow Generator:
          - Extracts subject alpha mask.
          - Offsets and applies Gaussian blur to create smooth shadow map.
          - Composites shadow layer beneath subject.
        """
        img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
        w, h = img.size

        # Create padded canvas to avoid clipped shadows
        pad_x = abs(offset_x) + blur_radius * 2
        pad_y = abs(offset_y) + blur_radius * 2
        new_w, new_h = w + pad_x * 2, h + pad_y * 2

        shadow_canvas = Image.new("RGBA", (new_w, new_h), (0, 0, 0, 0))
        alpha = img.split()[-1]

        # Create shadow mask
        shadow_mask = Image.new("L", img.size, 0)
        shadow_mask.paste(alpha, (0, 0))
        shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(blur_radius))

        # Apply opacity scale
        alpha_arr = np.array(shadow_mask, dtype=np.float32) * opacity
        shadow_mask = Image.fromarray(alpha_arr.astype(np.uint8))

        # Place shadow with offset
        shadow_layer = Image.new("RGBA", img.size, shadow_color + (255,))
        shadow_layer.putalpha(shadow_mask)

        shadow_canvas.paste(shadow_layer, (pad_x + offset_x, pad_y + offset_y), shadow_layer)
        shadow_canvas.paste(img, (pad_x, pad_y), img)

        # Crop back to original dimensions
        final_img = shadow_canvas.crop((pad_x, pad_y, pad_x + w, pad_y + h))

        out_io = io.BytesIO()
        final_img.save(out_io, format="PNG", compress_level=1)
        return out_io.getvalue()

    @staticmethod
    def _parse_hex_rgba(bg_color: Optional[str]) -> Optional[Tuple[int, int, int, int]]:
        """Parse optional #RRGGBB hex string into an opaque RGBA tuple, or None for transparent."""
        if not bg_color:
            return None
        val = bg_color.strip().upper()
        if val in ("", "TRANSPARENT", "ALPHA", "NONE"):
            return None
        if len(val) == 7 and val.startswith("#"):
            try:
                return (int(val[1:3], 16), int(val[3:5], 16), int(val[5:7], 16), 255)
            except ValueError:
                return None
        return None

    PASSPORT_PRESETS: Dict[str, Tuple[int, int]] = {
        "US_2X2": (600, 600),
        "UK_35X45": (413, 531),
        "CA_50X70": (591, 827),
    }

    @staticmethod
    def apply_passport_preset(
        image_bytes: bytes,
        crop_box: Optional[Tuple[float, ...]] = None,
        bg_color: Optional[str] = "TRANSPARENT",
        visa_preset: str = "US_2X2",
    ) -> bytes:
        """
        Visa / Passport ID Photo Preset:
          - Supports US/India 2x2" (600x600), UK/Schengen 35x45mm (413x531), Canada 50x70mm (591x827).
          - Strips background if not already cutout.
          - Uses explicit normalized crop_box when provided by the user,
            or falls back to smart subject-aware framing preserving biometric headroom.
          - Resizes output cleanly to exact official preset pixel dimensions (@ 300 DPI).
          - Preserves RGBA transparency when bg_color is TRANSPARENT, or composites onto the requested ID color.
        """
        target_w, target_h = ImageProcessor.PASSPORT_PRESETS.get(
            (visa_preset or "US_2X2").upper(),
            (600, 600),
        )
        target_aspect = target_w / target_h

        img = Image.open(io.BytesIO(image_bytes))
        if img.mode != "RGBA":
            cutout_bytes, _ = ImageProcessor.remove_background(image_bytes)
            img = Image.open(io.BytesIO(cutout_bytes)).convert("RGBA")
        else:
            img = img.convert("RGBA")

        w, h = img.size
        min_dim = min(w, h)
        if crop_box is not None and len(crop_box) >= 4:
            norm_x, norm_y, norm_w, norm_h = crop_box[:4]
            cw = max(32, min(w, int(round(norm_w * w))))
            ch = max(32, min(h, int(round(norm_h * h))))
            left = max(0, min(w - cw, int(round(norm_x * w))))
            top = max(0, min(h - ch, int(round(norm_y * h))))
            img = img.crop((left, top, left + cw, top + ch))
        elif crop_box is not None and len(crop_box) == 3:
            norm_x, norm_y, norm_size = crop_box
            side = max(32, min(min_dim, int(round(norm_size * min_dim))))
            cw = min(w, side)
            ch = min(h, int(round(cw / target_aspect)))
            if ch > h:
                ch = h
                cw = min(w, int(round(ch * target_aspect)))
            left = max(0, min(w - cw, int(round(norm_x * w))))
            top = max(0, min(h - ch, int(round(norm_y * h))))
            img = img.crop((left, top, left + cw, top + ch))
        else:
            if (w / h) >= target_aspect:
                ch = h
                cw = min(w, int(round(ch * target_aspect)))
            else:
                cw = w
                ch = min(h, int(round(cw / target_aspect)))
            bbox = img.split()[-1].getbbox()
            if bbox:
                x0, y0, x1, _ = bbox
                cx = (x0 + x1) // 2
                left = max(0, min(w - cw, cx - cw // 2))
                # Anchor near top of head with ~8% biometric headroom
                top = max(0, min(h - ch, y0 - int(ch * 0.08)))
            else:
                left = (w - cw) // 2
                top = (h - ch) // 2
            img = img.crop((left, top, left + cw, top + ch))

        if img.size != (target_w, target_h):
            img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)

        bg_rgba = ImageProcessor._parse_hex_rgba(bg_color)
        if bg_rgba is not None:
            bg = Image.new("RGBA", img.size, bg_rgba)
            final_img = Image.alpha_composite(bg, img).convert("RGB")
        else:
            final_img = img

        out_io = io.BytesIO()
        final_img.save(out_io, format="PNG", compress_level=1)
        return out_io.getvalue()

    @staticmethod
    def apply_ecommerce_preset(image_bytes: bytes) -> bytes:
        """
        Amazon E-Commerce Studio Card Preset:
          - Strips background if not already cutout.
          - Adds subtle ground contact drop shadow.
          - Composites onto pure white (#FFFFFF) background.
        """
        img = Image.open(io.BytesIO(image_bytes))
        if img.mode != "RGBA":
            cutout_bytes, _ = ImageProcessor.remove_background(image_bytes)
        else:
            cutout_bytes = image_bytes

        shadow_bytes = ImageProcessor.add_drop_shadow(cutout_bytes, offset_x=0, offset_y=16, blur_radius=18, opacity=0.3)
        img = Image.open(io.BytesIO(shadow_bytes)).convert("RGBA")

        white_bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        final_img = Image.alpha_composite(white_bg, img).convert("RGB")

        out_io = io.BytesIO()
        final_img.save(out_io, format="PNG", compress_level=1)
        return out_io.getvalue()

    @staticmethod
    def encode_for_export(
        image_bytes: bytes,
        fmt: str = "PNG",
        bg_color: Optional[str] = "TRANSPARENT",
        max_kb: Optional[int] = None,
    ) -> Tuple[bytes, str, str]:
        """
        Convert RGBA/RGB PNG bytes into PNG, WEBP, JPG, or PDF bytes for Solo/Batch export.
        When fmt='JPG' and max_kb is specified, steps quality (and scale if needed) to stay <= max_kb KB.
        Returns (encoded_bytes, file_extension, mimetype).
        """
        norm_fmt = (fmt or "PNG").strip().upper()
        if norm_fmt == "JPEG":
            norm_fmt = "JPG"

        img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
        bg_rgba = ImageProcessor._parse_hex_rgba(bg_color)

        out_io = io.BytesIO()
        if norm_fmt == "WEBP":
            target = img
            if bg_rgba is not None:
                bg = Image.new("RGBA", img.size, bg_rgba)
                target = Image.alpha_composite(bg, img).convert("RGB")
            target.save(out_io, format="WEBP", quality=92, method=4)
            return out_io.getvalue(), "webp", "image/webp"

        if norm_fmt == "JPG":
            fill_rgba = bg_rgba if bg_rgba is not None else (255, 255, 255, 255)
            bg = Image.new("RGBA", img.size, fill_rgba)
            target = Image.alpha_composite(bg, img).convert("RGB")
            if max_kb and max_kb > 0:
                limit_bytes = max_kb * 1024
                scaled = target
                for _ in range(4):
                    for q in (94, 88, 82, 76, 70, 62, 54, 46, 38):
                        attempt = io.BytesIO()
                        scaled.save(attempt, format="JPEG", quality=q, optimize=True)
                        data = attempt.getvalue()
                        if len(data) <= limit_bytes:
                            return data, "jpg", "image/jpeg"
                    nw = max(120, int(scaled.width * 0.85))
                    nh = max(120, int(scaled.height * 0.85))
                    scaled = scaled.resize((nw, nh), Image.Resampling.LANCZOS)
                scaled.save(out_io, format="JPEG", quality=35, optimize=True)
                return out_io.getvalue(), "jpg", "image/jpeg"
            target.save(out_io, format="JPEG", quality=94, optimize=True)
            return out_io.getvalue(), "jpg", "image/jpeg"

        if norm_fmt == "PDF":
            fill_rgba = bg_rgba if bg_rgba is not None else (255, 255, 255, 255)
            bg = Image.new("RGBA", img.size, fill_rgba)
            target = Image.alpha_composite(bg, img).convert("RGB")
            target.save(out_io, format="PDF", resolution=150.0)
            return out_io.getvalue(), "pdf", "application/pdf"

        target = img
        if bg_rgba is not None:
            bg = Image.new("RGBA", img.size, bg_rgba)
            target = Image.alpha_composite(bg, img).convert("RGB")
        target.save(out_io, format="PNG", compress_level=1)
        return out_io.getvalue(), "png", "image/png"

    @staticmethod
    def build_passport_print_sheet_pdf(image_bytes: bytes) -> bytes:
        """
        Generate a print-ready 6x4 inch (1800x1200 px @ 300 DPI) Passport/Visa sheet PDF
        preserving exact photo aspect ratio with light cut guides.
        """
        from PIL import ImageDraw

        tile_img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
        white_tile = Image.new("RGBA", tile_img.size, (255, 255, 255, 255))
        tile_rgb = Image.alpha_composite(white_tile, tile_img).convert("RGB")

        src_w, src_h = tile_rgb.size
        sheet_w, sheet_h = 1800, 1200
        gap = 36

        # Use 2x3 grid when aspect fits comfortably (2x2 or 35x45mm); otherwise 1x3 upright row (50x70mm)
        if src_w == src_h:
            cols, rows = 3, 2
            tile_w, tile_h = 540, 540
        elif src_w <= 500 and src_h <= 560:
            cols, rows = 3, 2
            tile_w, tile_h = src_w, src_h
        else:
            cols, rows = 3, 1
            scale = min((sheet_w - (cols + 1) * gap) / (cols * src_w), (sheet_h - 2 * gap) / src_h, 1.0)
            tile_w = int(round(src_w * scale))
            tile_h = int(round(src_h * scale))

        tile_rgb = tile_rgb.resize((tile_w, tile_h), Image.Resampling.LANCZOS)

        sheet = Image.new("RGB", (sheet_w, sheet_h), (255, 255, 255))
        draw = ImageDraw.Draw(sheet)

        margin_x = (sheet_w - (cols * tile_w + (cols - 1) * gap)) // 2
        margin_y = (sheet_h - (rows * tile_h + (rows - 1) * gap)) // 2

        for row in range(rows):
            for col in range(cols):
                x = margin_x + col * (tile_w + gap)
                y = margin_y + row * (tile_h + gap)
                sheet.paste(tile_rgb, (x, y))
                draw.rectangle((x, y, x + tile_w - 1, y + tile_h - 1), outline=(210, 214, 220), width=2)

        out_io = io.BytesIO()
        sheet.save(out_io, format="PDF", resolution=300.0)
        return out_io.getvalue()

    apply_passport_preset_from_cutout = apply_passport_preset
    apply_ecommerce_preset_from_cutout = apply_ecommerce_preset


# Helper: Generate high-resolution procedural portrait on startup
def generate_default_sample() -> bytes:
    """Generate a clean procedural studio portrait canvas for immediate demo testing."""
    sample_path = os.path.join(os.path.dirname(__file__), 'static', 'samples', 'portrait.jpg')
    if os.path.exists(sample_path):
        with open(sample_path, 'rb') as f:
            return f.read()

    # Create procedural image if file missing
    c = Image.new("RGB", (720, 520), (35, 37, 49))
    draw = ImageDraw.Draw(c)
    draw.ellipse([270, 140, 450, 360], fill=(225, 160, 130), outline=(20, 20, 20), width=2)
    draw.ellipse([200, 340, 520, 540], fill=(255, 75, 110))
    out_io = io.BytesIO()
    c.save(out_io, format="JPEG")
    return out_io.getvalue()


# ===================================================================================
# 5. FLASK REST API ENDPOINTS
# ===================================================================================

@app.route('/')
def index():
    """Render main 3-Panel Studio Dashboard."""
    return render_template('index.html')


@app.route('/api/sample')
def get_sample_image():
    """Provide built-in sample portrait bytes on demand."""
    sample_bytes = generate_default_sample()
    return send_file(io.BytesIO(sample_bytes), mimetype='image/jpeg')


@app.route('/api/process', methods=['POST'])
def process_image():
    """
    Main Image Processing Route with LRU Cache & History Stack:
      1. Receives image upload or uses current cached state.
      2. If reset_history flag is set, re-initializes base state.
      3. Computes MD5 Hash of (image_bytes + operation + params).
      4. Checks LRU Cache -> returns in O(1) time on cache hit!
      5. On cache miss: runs requested Computer Vision operation.
      6. Pushes state to Two-Stack History Manager.
      7. Logs metrics to SQLite database.
    """
    start_time = time.time()
    operation = request.form.get('operation', 'REMOVE_BG').upper()
    model_name = request.form.get('model', 'birefnet-general-lite').lower().strip()
    filename = request.form.get('filename', 'uploaded_image.png')
    reset_history = request.form.get('reset_history') == 'true'

    # Read uploaded file bytes or fetch from request
    if 'image' in request.files and request.files['image'].filename:
        file_bytes = request.files['image'].read()
        filename = request.files['image'].filename
        active_session["source_bytes"] = file_bytes
        active_session["cutout_bytes"] = None
        active_session["current_filename"] = filename
    elif request.form.get('use_sample') == 'true':
        file_bytes = generate_default_sample()
        filename = "portrait.jpg"
        active_session["source_bytes"] = file_bytes
        active_session["cutout_bytes"] = None
        active_session["current_filename"] = filename
    elif active_session.get("source_bytes"):
        file_bytes = active_session["source_bytes"]
        filename = active_session.get("current_filename", filename)
    else:
        file_bytes = generate_default_sample()
        filename = "portrait.jpg"
        active_session["source_bytes"] = file_bytes
        active_session["cutout_bytes"] = None
        active_session["current_filename"] = filename

    # Reset history only when explicitly requested (e.g. new image/sample loaded)
    if reset_history:
        history_manager.clear()

    crop_x_str = request.form.get('crop_x')
    crop_y_str = request.form.get('crop_y')
    crop_w_str = request.form.get('crop_w')
    crop_h_str = request.form.get('crop_h')
    crop_size_str = request.form.get('crop_size')
    crop_box: Optional[Tuple[float, ...]] = None
    if crop_x_str is not None and crop_y_str is not None:
        if crop_w_str is not None and crop_h_str is not None:
            try:
                crop_box = (float(crop_x_str), float(crop_y_str), float(crop_w_str), float(crop_h_str))
            except ValueError:
                crop_box = None
        elif crop_size_str is not None:
            try:
                crop_box = (float(crop_x_str), float(crop_y_str), float(crop_size_str))
            except ValueError:
                crop_box = None

    visa_preset_raw = (request.form.get('visa_preset') or 'US_2X2').strip().upper()
    visa_preset = visa_preset_raw if visa_preset_raw in ImageProcessor.PASSPORT_PRESETS else 'US_2X2'

    passport_bg_raw = (request.form.get('passport_bg') or 'TRANSPARENT').strip().upper()
    passport_bg = passport_bg_raw if ImageProcessor._parse_hex_rgba(passport_bg_raw) is not None else 'TRANSPARENT'

    def _build_cache_key(op: str, thickness: Any = 16, blur: Any = 22) -> str:
        crop_sig = "_" + "_".join(f"{v:.4f}" for v in crop_box) if (op == "PASSPORT" and crop_box) else ""
        bg_sig = f"_vp_{visa_preset}_bg_{passport_bg}" if op == "PASSPORT" else ""
        extra = f"{model_name}_{thickness}_{blur}{crop_sig}{bg_sig}"
        return hashlib.md5(file_bytes + (op + extra).encode('utf-8')).hexdigest()

    def _ensure_base_cutout(thickness: Any = 16, blur: Any = 22) -> Tuple[bytes, str]:
        if active_session.get("cutout_bytes"):
            return active_session["cutout_bytes"], "Cached Cutout"
        base_key = _build_cache_key("REMOVE_BG", thickness, blur)
        cached_base = lru_cache.get(base_key)
        if cached_base:
            active_session["cutout_bytes"] = cached_base
            return cached_base, f"Cached ({model_name})"
        cutout, eng = ImageProcessor.remove_background(file_bytes, model_name=model_name)
        active_session["cutout_bytes"] = cutout
        lru_cache.put(base_key, cutout, {
            "operation": "REMOVE_BG",
            "engine": eng,
            "timestamp": datetime.now().strftime("%H:%M:%S")
        })
        return cutout, eng

    # Finishing tools require an existing cutout; primary modes (REMOVE_BG, PASSPORT, ECOMMERCE) can run when invoked via Remove Background
    if operation in ("STICKER", "SHADOW") and not active_session.get("cutout_bytes"):
        return jsonify({
            "success": False,
            "requires_remove_bg": True,
            "message": "Click Remove Background first before applying Edge & Shadow finishing."
        })

    thickness_val = request.form.get('thickness', 16)
    blur_val = request.form.get('blur', 22)
    cache_key = _build_cache_key(operation, thickness_val, blur_val)

    # 1. LRU Cache Check (O(1))
    cached_result = lru_cache.get(cache_key)
    if cached_result:
        latency_ms = (time.time() - start_time) * 1000
        sql_log = log_operation_to_db(filename, f"{operation} ({model_name})", latency_ms, "HIT", len(cached_result) / 1024)

        if operation == "REMOVE_BG":
            active_session["cutout_bytes"] = cached_result
        else:
            _ensure_base_cutout(thickness_val, blur_val)

        # Ensure state #1 (base) is always the BG-cleaned cutout, never an uncleaned original
        if len(history_manager.undo_stack) == 0 and operation != "REMOVE_BG":
            history_manager.push(
                "REMOVE_BG",
                active_session["cutout_bytes"],
                source_bytes=file_bytes,
                cutout_bytes=active_session["cutout_bytes"],
                filename=filename,
                params={"cached": True, "model": model_name, "is_base": True}
            )

        is_base_state = len(history_manager.undo_stack) == 0 and operation == "REMOVE_BG"
        history_manager.push(
            operation,
            cached_result,
            source_bytes=file_bytes,
            cutout_bytes=active_session.get("cutout_bytes"),
            filename=filename,
            params={"cached": True, "model": model_name, "is_base": is_base_state}
        )

        return jsonify({
            "success": True,
            "cache_status": "HIT",
            "latency_ms": round(latency_ms, 2),
            "operation": operation,
            "is_base": is_base_state,
            "engine": f"Cached ({model_name})",
            "filename": filename,
            "image_b64": f"data:image/png;base64,{base64.b64encode(cached_result).decode('utf-8')}",
            "source_b64": f"data:image/png;base64,{base64.b64encode(file_bytes).decode('utf-8')}",
            "dsa": {
                "lru": lru_cache.get_state(),
                "history": history_manager.get_state()
            },
            "sql": {
                "last_query": sql_log,
                "telemetry": get_db_telemetry()
            }
        })

    # 2. Cache Miss: Execute requested Computer Vision operation
    engine_name = "Python Engine"
    if operation == "REMOVE_BG":
        processed_bytes, engine_name = ImageProcessor.remove_background(file_bytes, model_name=model_name)
        active_session["cutout_bytes"] = processed_bytes
    elif operation == "STICKER":
        thickness = int(thickness_val)
        base_cutout, engine_name = _ensure_base_cutout(thickness_val, blur_val)
        processed_bytes = ImageProcessor.add_sticker_border(base_cutout, thickness=thickness)
    elif operation == "SHADOW":
        offset_y = int(request.form.get('offset_y', 18))
        blur = int(blur_val)
        base_cutout, engine_name = _ensure_base_cutout(thickness_val, blur_val)
        processed_bytes = ImageProcessor.add_drop_shadow(base_cutout, offset_y=offset_y, blur_radius=blur)
    elif operation == "PASSPORT":
        base_cutout, engine_name = _ensure_base_cutout(thickness_val, blur_val)
        processed_bytes = ImageProcessor.apply_passport_preset(
            base_cutout,
            crop_box=crop_box,
            bg_color=passport_bg,
            visa_preset=visa_preset,
        )
    elif operation == "ECOMMERCE":
        base_cutout, engine_name = _ensure_base_cutout(thickness_val, blur_val)
        processed_bytes = ImageProcessor.apply_ecommerce_preset(base_cutout)
    else:
        processed_bytes, engine_name = ImageProcessor.remove_background(file_bytes, model_name=model_name)
        active_session["cutout_bytes"] = processed_bytes

    latency_ms = (time.time() - start_time) * 1000

    # Ensure state #1 (base) is always the BG-cleaned cutout before pushing subsequent edits
    if len(history_manager.undo_stack) == 0 and operation != "REMOVE_BG":
        history_manager.push(
            "REMOVE_BG",
            active_session["cutout_bytes"],
            source_bytes=file_bytes,
            cutout_bytes=active_session["cutout_bytes"],
            filename=filename,
            params={"engine": engine_name, "is_base": True}
        )

    is_base_state = len(history_manager.undo_stack) == 0 and operation == "REMOVE_BG"

    # 3. Store in LRU Cache and Two-Stack History Manager
    meta = {
        "operation": operation,
        "engine": engine_name,
        "timestamp": datetime.now().strftime("%H:%M:%S"),
        "is_base": is_base_state
    }
    lru_cache.put(cache_key, processed_bytes, meta)
    history_manager.push(
        operation,
        processed_bytes,
        source_bytes=file_bytes,
        cutout_bytes=active_session.get("cutout_bytes"),
        filename=filename,
        params=meta
    )

    # 4. Log to SQLite
    sql_log = log_operation_to_db(filename, operation, latency_ms, "MISS", len(processed_bytes) / 1024)

    return jsonify({
        "success": True,
        "cache_status": "MISS",
        "engine": engine_name,
        "latency_ms": round(latency_ms, 2),
        "operation": operation,
        "is_base": is_base_state,
        "filename": filename,
        "image_b64": f"data:image/png;base64,{base64.b64encode(processed_bytes).decode('utf-8')}",
        "source_b64": f"data:image/png;base64,{base64.b64encode(file_bytes).decode('utf-8')}",
        "dsa": {
            "lru": lru_cache.get_state(),
            "history": history_manager.get_state()
        },
        "sql": {
            "last_query": sql_log,
            "telemetry": get_db_telemetry()
        }
    })


def _build_history_response(restored: Dict[str, Any]) -> Any:
    """Restore active session state from a history snapshot and serialize JSON response."""
    if restored.get("source_bytes"):
        active_session["source_bytes"] = restored["source_bytes"]

    if restored.get("cutout_bytes"):
        active_session["cutout_bytes"] = restored["cutout_bytes"]
    elif restored["operation"] == "REMOVE_BG":
        active_session["cutout_bytes"] = restored.get("processed_bytes") or restored.get("image_bytes")

    active_session["current_filename"] = restored.get("filename", "image.png")

    processed = restored.get("processed_bytes") or restored.get("image_bytes")
    source = restored.get("source_bytes") or processed

    return jsonify({
        "success": True,
        "operation": restored["operation"],
        "is_base": bool(restored.get("params", {}).get("is_base")),
        "filename": restored.get("filename", "image.png"),
        "image_b64": f"data:image/png;base64,{base64.b64encode(processed).decode('utf-8')}",
        "source_b64": f"data:image/png;base64,{base64.b64encode(source).decode('utf-8')}",
        "dsa": {
            "lru": lru_cache.get_state(),
            "history": history_manager.get_state()
        }
    })


@app.route('/api/undo', methods=['POST'])
def undo_action():
    """Undo operation: pop from undo_stack, push to redo_stack."""
    restored = history_manager.undo()
    if not restored:
        return jsonify({"success": False, "message": "At initial state, cannot undo further."})
    return _build_history_response(restored)


@app.route('/api/redo', methods=['POST'])
def redo_action():
    """Redo operation: pop from redo_stack, push back to undo_stack."""
    restored = history_manager.redo()
    if not restored:
        return jsonify({"success": False, "message": "No actions to redo."})
    return _build_history_response(restored)


@app.route('/api/history/jump', methods=['POST'])
def jump_history():
    """Jump to a specific point in the undo/redo timeline by state ID."""
    state_id = request.form.get('state_id') or (request.json.get('state_id') if request.is_json else None)
    if not state_id:
        return jsonify({"success": False, "message": "Missing state_id"}), 400
    try:
        target_id = int(state_id)
    except ValueError:
        return jsonify({"success": False, "message": "Invalid state_id"}), 400

    restored = history_manager.jump_to_state(target_id)
    if not restored:
        return jsonify({"success": False, "message": f"State {target_id} not found."}), 404
    return _build_history_response(restored)


@app.route('/api/cutout', methods=['POST'])
def get_active_cutout():
    """Return the full uncropped transparent RGBA cutout for interactive crop framing."""
    cutout = active_session.get("cutout_bytes")
    if not cutout:
        return jsonify({
            "success": False,
            "requires_remove_bg": True,
            "message": "Click Remove Background first before adjusting crop."
        })

    return jsonify({
        "success": True,
        "image_b64": f"data:image/png;base64,{base64.b64encode(cutout).decode('utf-8')}"
    })


@app.route('/api/session/reset', methods=['POST'])
def reset_session_state():
    """Clear current revision history and cutout buffer when staging a new source image."""
    history_manager.clear()
    active_session["cutout_bytes"] = None
    return jsonify({
        "success": True,
        "dsa": {
            "lru": lru_cache.get_state(),
            "history": history_manager.get_state()
        }
    })


@app.route('/api/telemetry', methods=['GET'])
def get_telemetry():
    """Expose local SQL telemetry and cache/history metrics."""
    return jsonify({
        "sql": get_db_telemetry(),
        "dsa": {
            "lru": lru_cache.get_state(),
            "history": history_manager.get_state()
        }
    })


@app.route('/api/batch-zip', methods=['POST'])
def batch_process_zip():
    """
    Queue-Based Batch Processing & Compressed ZIP Export:
      - Enqueues up to 10 images into collections.deque (FIFO).
      - Processes each image sequentially/concurrently.
      - Packages outputs into an in-memory ZIP archive with manifest.json.
      - Streams ZIP to client.
    """
    files = request.files.getlist('images')
    model_name = request.form.get('model', 'birefnet-general-lite')
    return_preview = (request.form.get('return_preview') or '').strip().lower() == 'true'
    if not files:
        return jsonify({"error": "No files provided"}), 400

    # FIFO Queue
    queue = collections.deque(files[:10])
    zip_buffer = io.BytesIO()
    manifest_entries = []
    preview_items = []
    cached_batch_items = []
    processed_count = 0

    with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
        idx = 1
        while queue:
            file_obj = queue.popleft()
            raw_bytes = file_obj.read()
            filename = os.path.splitext(file_obj.filename)[0] or f"item_{idx}"

            item_start = time.time()
            cutout_bytes, engine_used = ImageProcessor.remove_background(raw_bytes, model_name=model_name)
            latency = (time.time() - item_start) * 1000

            output_name = f"{filename}_transparent.png"
            # Add to ZIP
            zf.writestr(f"cutouts/{output_name}", cutout_bytes)
            cached_batch_items.append({
                "base_name": filename,
                "original_filename": file_obj.filename or output_name,
                "png_bytes": cutout_bytes,
            })

            if return_preview:
                with Image.open(io.BytesIO(cutout_bytes)) as out_pil:
                    out_w, out_h = out_pil.size
                preview_items.append({
                    "original_filename": file_obj.filename or output_name,
                    "output_filename": output_name,
                    "base_name": filename,
                    "width": out_w,
                    "height": out_h,
                    "image_b64": f"data:image/png;base64,{base64.b64encode(cutout_bytes).decode('utf-8')}",
                })

            manifest_entries.append({
                "item_number": idx,
                "original_filename": file_obj.filename,
                "output_filename": output_name,
                "engine": engine_used,
                "latency_ms": round(latency, 2),
                "original_size_kb": round(len(raw_bytes) / 1024, 1),
                "cutout_size_kb": round(len(cutout_bytes) / 1024, 1)
            })
            idx += 1
            processed_count += 1

        # Write manifest.json report inside ZIP
        manifest_data = {
            "project": "BGClear PRO - AI Image Studio",
            "batch_processed_count": processed_count,
            "export_timestamp": datetime.now().isoformat(),
            "items": manifest_entries
        }
        import json
        zf.writestr("manifest.json", json.dumps(manifest_data, indent=2))

    zip_bytes = zip_buffer.getvalue()
    zip_filename = f"bgclear_pro_batch_{int(time.time())}.zip"
    active_session["last_batch_zip"] = zip_bytes
    active_session["last_batch_name"] = zip_filename
    active_session["last_batch_items"] = cached_batch_items

    if return_preview:
        return jsonify({
            "success": True,
            "count": processed_count,
            "items": preview_items,
            "zip_url": "/api/batch-zip/download",
            "zip_filename": zip_filename,
        })

    return send_file(
        io.BytesIO(zip_bytes),
        mimetype='application/zip',
        as_attachment=True,
        download_name=zip_filename
    )


@app.route('/api/batch-zip/download', methods=['GET'])
def download_last_batch_zip():
    """Download the most recently generated batch ZIP archive."""
    zip_bytes = active_session.get("last_batch_zip")
    if not zip_bytes:
        return jsonify({"error": "No batch export available"}), 404
    return send_file(
        io.BytesIO(zip_bytes),
        mimetype='application/zip',
        as_attachment=True,
        download_name=active_session.get("last_batch_name") or "bgclear_pro_batch.zip"
    )


@app.route('/api/batch-export', methods=['GET'])
def export_batch_in_format():
    """Export the latest processed batch items as PNG/WEBP/JPG ZIP or multi-page PDF."""
    items = active_session.get("last_batch_items")
    if not items:
        return jsonify({"error": "No batch images processed yet"}), 404

    fmt = (request.args.get('fmt') or 'png').strip().upper()
    bg_mode = (request.args.get('bg') or 'alpha').strip().lower()
    bg_hex = {'white': '#FFFFFF', 'dark': '#121316'}.get(bg_mode, 'TRANSPARENT')

    if fmt == "PDF":
        fill_rgba = ImageProcessor._parse_hex_rgba(bg_hex) or (255, 255, 255, 255)
        pages = []
        for item in items:
            im = Image.open(io.BytesIO(item["png_bytes"])).convert("RGBA")
            bg_img = Image.new("RGBA", im.size, fill_rgba)
            pages.append(Image.alpha_composite(bg_img, im).convert("RGB"))

        pdf_io = io.BytesIO()
        pages[0].save(pdf_io, format="PDF", save_all=True, append_images=pages[1:], resolution=150.0)
        pdf_io.seek(0)
        return send_file(
            pdf_io,
            mimetype='application/pdf',
            as_attachment=True,
            download_name=f"bgclear_batch_{int(time.time())}.pdf"
        )

    zip_buf = io.BytesIO()
    import json
    manifest_items = []
    with zipfile.ZipFile(zip_buf, 'w', zipfile.ZIP_DEFLATED) as zf:
        for item in items:
            encoded, ext, _ = ImageProcessor.encode_for_export(item["png_bytes"], fmt=fmt, bg_color=bg_hex)
            out_name = f"{item['base_name']}.{ext}"
            zf.writestr(f"cutouts/{out_name}", encoded)
            manifest_items.append({
                "original_filename": item["original_filename"],
                "output_filename": out_name,
                "format": ext.upper(),
                "size_kb": round(len(encoded) / 1024, 1)
            })
        zf.writestr("manifest.json", json.dumps({
            "project": "BGClear PRO - Batch Export",
            "format": fmt,
            "backdrop": bg_mode,
            "count": len(manifest_items),
            "items": manifest_items
        }, indent=2))

    zip_buf.seek(0)
    return send_file(
        zip_buf,
        mimetype='application/zip',
        as_attachment=True,
        download_name=f"bgclear_batch_{fmt.lower()}_{int(time.time())}.zip"
    )


@app.route('/api/export-pdf', methods=['POST'])
def export_single_pdf():
    """Export a single composited image (or 6-up 2x2 Passport print sheet) as PDF."""
    data = request.get_json(silent=True) or {}
    image_b64 = data.get('image_b64') or ''
    layout = (data.get('layout') or 'single').strip().lower()

    if not image_b64:
        return jsonify({"error": "No image payload provided"}), 400

    if ',' in image_b64:
        image_b64 = image_b64.split(',', 1)[1]
    try:
        raw_bytes = base64.b64decode(image_b64)
    except Exception:
        return jsonify({"error": "Invalid image encoding"}), 400

    if layout == 'passport_sheet':
        pdf_bytes = ImageProcessor.build_passport_print_sheet_pdf(raw_bytes)
        dl_name = f"bgclear_passport_sheet_{int(time.time())}.pdf"
    else:
        pdf_bytes, _, _ = ImageProcessor.encode_for_export(raw_bytes, fmt="PDF", bg_color="#FFFFFF")
        dl_name = f"bgclear_export_{int(time.time())}.pdf"

    return send_file(
        io.BytesIO(pdf_bytes),
        mimetype='application/pdf',
        as_attachment=True,
        download_name=dl_name
    )


@app.route('/api/export-jpg', methods=['POST'])
def export_single_jpg_optimized():
    """Export a single composited image as JPG, optionally compressed under max_kb for Visa portals."""
    data = request.get_json(silent=True) or {}
    image_b64 = data.get('image_b64') or ''
    max_kb_raw = data.get('max_kb')
    max_kb = int(max_kb_raw) if max_kb_raw else None

    if not image_b64:
        return jsonify({"error": "No image payload provided"}), 400
    if ',' in image_b64:
        image_b64 = image_b64.split(',', 1)[1]
    try:
        raw_bytes = base64.b64decode(image_b64)
    except Exception:
        return jsonify({"error": "Invalid image encoding"}), 400

    jpg_bytes, _, _ = ImageProcessor.encode_for_export(raw_bytes, fmt="JPG", bg_color="#FFFFFF", max_kb=max_kb)
    return send_file(
        io.BytesIO(jpg_bytes),
        mimetype='image/jpeg',
        as_attachment=True,
        download_name=f"bgclear_visa_{int(time.time())}.jpg"
    )


@app.route('/api/touchup', methods=['POST'])
def commit_touchup_cutout():
    """Save a manually edited RGBA cutout from the Touch-Up Brush into active session & history."""
    start_time = time.time()
    data = request.get_json(silent=True) or {}
    image_b64 = data.get('image_b64') or ''
    active_op = (data.get('active_op') or 'REMOVE_BG').strip().upper()
    visa_preset = (data.get('visa_preset') or 'US_2X2').strip().upper()
    passport_bg = (data.get('passport_bg') or 'TRANSPARENT').strip().upper()
    crop_data = data.get('crop') or None

    if not image_b64:
        return jsonify({"error": "No cutout image provided"}), 400
    if ',' in image_b64:
        image_b64 = image_b64.split(',', 1)[1]
    try:
        raw_bytes = base64.b64decode(image_b64)
        with Image.open(io.BytesIO(raw_bytes)) as im:
            rgba_io = io.BytesIO()
            im.convert("RGBA").save(rgba_io, format="PNG", compress_level=1)
            cutout_bytes = rgba_io.getvalue()
    except Exception:
        return jsonify({"error": "Invalid cutout image payload"}), 400

    active_session["cutout_bytes"] = cutout_bytes
    processed_bytes = cutout_bytes
    result_op = "TOUCHUP"

    if active_op == "PASSPORT":
        crop_box = None
        if isinstance(crop_data, dict):
            try:
                if "crop_w" in crop_data and "crop_h" in crop_data:
                    crop_box = (
                        float(crop_data["crop_x"]),
                        float(crop_data["crop_y"]),
                        float(crop_data["crop_w"]),
                        float(crop_data["crop_h"]),
                    )
                elif "crop_size" in crop_data:
                    crop_box = (
                        float(crop_data["crop_x"]),
                        float(crop_data["crop_y"]),
                        float(crop_data["crop_size"]),
                    )
            except (KeyError, TypeError, ValueError):
                crop_box = None
        processed_bytes = ImageProcessor.apply_passport_preset(
            cutout_bytes,
            crop_box=crop_box,
            bg_color=passport_bg,
            visa_preset=visa_preset,
        )
        result_op = "PASSPORT"
    elif active_op == "ECOMMERCE":
        processed_bytes = ImageProcessor.apply_ecommerce_preset(cutout_bytes)
        result_op = "ECOMMERCE"

    filename = active_session.get("current_filename") or "portrait.png"
    source_bytes = active_session.get("source_bytes") or processed_bytes
    history_manager.push(
        result_op,
        processed_bytes,
        source_bytes=source_bytes,
        cutout_bytes=cutout_bytes,
        filename=filename,
        params={"engine": "Manual Brush Touch-Up", "touchup": True},
    )
    latency_ms = (time.time() - start_time) * 1000
    log_operation_to_db(filename, "TOUCHUP", latency_ms, "MANUAL", len(processed_bytes) / 1024)

    return jsonify({
        "success": True,
        "operation": result_op,
        "filename": filename,
        "image_b64": f"data:image/png;base64,{base64.b64encode(processed_bytes).decode('utf-8')}",
        "cutout_b64": f"data:image/png;base64,{base64.b64encode(cutout_bytes).decode('utf-8')}",
        "dsa": {
            "lru": lru_cache.get_state(),
            "history": history_manager.get_state(),
        },
    })


# ===================================================================================
# 6. APPLICATION BOOTSTRAP
# ===================================================================================
def initialize_app() -> None:
    """Initialize SQLite schema and seed default sample bytes for both WSGI and CLI runs."""
    init_db()
    if active_session.get("source_bytes") is None:
        active_session["source_bytes"] = generate_default_sample()
        active_session["cutout_bytes"] = None
        active_session["current_filename"] = "portrait.jpg"


initialize_app()

if __name__ == '__main__':
    history_manager.clear()
    session = get_rembg_session("birefnet-general-lite")
    anime_session = get_rembg_session("isnet-anime")
    for s_name, sess_obj in [("BiRefNet", session), ("ISNet-Anime", anime_session)]:
        if sess_obj:
            try:
                dummy = Image.new("RGB", (64, 64), (240, 240, 240))
                sess_obj.predict(dummy)
                print(f"🚀 Ultra Precision {s_name} Engine pre-warmed & primed")
            except Exception as e:
                print(f"Warmup notice ({s_name}):", e)

    port = int(os.environ.get("PORT", 5000))
    debug_mode = os.environ.get("FLASK_DEBUG", "true").lower() == "true"

    print("\n" + "=" * 75)
    print("⚡ BGClear Studio - Enterprise AI Image Processing Suite")
    print("=" * 75)
    print(f"   → Running on: http://127.0.0.1:{port}")
    print("   → In-Memory Cache: Active (Capacity = 5)")
    print("   → Revision History: Active (Max 15 States)")
    print("   → Audit Persistence: Active (studio_telemetry.db)")
    print(f"   → Segmentation Engine: {'Dedicated BiRefNet Ultra Precision SOTA (Active)' if session else 'OpenCV GrabCut (Active)'}")
    print("=" * 75 + "\n")

    app.run(host='0.0.0.0', port=port, debug=debug_mode)
