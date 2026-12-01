---
title: BGClear Studio Pro
emoji: ⚡
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
---

# ⚡ BGClear Studio Pro — AI Background Removal & Passport Studio

> **A full-stack AI image segmentation studio built for instant background removal, biometric Visa & Passport ID prep, e-commerce product cards, and multi-format Solo/Batch exports.**

Built with **Python (Flask)**, **ONNX Runtime (`birefnet-general-lite` & `isnet-anime`)**, **OpenCV**, **Pillow**, **SQLite3**, and **Vanilla JavaScript** with adaptive Light/Dark themes.

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Launch the application
python app.py
```

Open **[http://127.0.0.1:5000](http://127.0.0.1:5000)** in your browser.

---

## ✨ Key Features

- **User-Controlled Output Workflow**: Stage an uploaded, dropped, or clipboard-pasted (`Ctrl+V`) image, choose your **Output Mode** (**Normal BG Remove**, **Official Visa & Passport ID**, or **E-Commerce Product Card**), and start segmentation when ready.
- **Hybrid AI Segmentation Engine**:
  - Uses **`birefnet-general-lite`** with border-aware padding and sub-pixel alpha halo decontamination for photography.
  - Automatically routes 2D/cel-shaded illustrations to **`isnet-anime`** combined with color-aware gap cleanup, with an automatic **OpenCV (`cv2.grabCut`)** fallback if `rembg` is unavailable.
- **Official Visa & Passport ID Studio**:
  - **Country Size Presets**: Exact 300 DPI sizing for **US / India `2×2"` (`600×600`)**, **UK / Schengen `35×45 mm` (`413×531`)**, and **Canada `50×70 mm` (`591×827`)**, plus an interactive **Adjust Crop** modal (drag + zoom + head-oval guide) usable *before or after* background removal.
  - **Portal Ready Exports**: Selectable **ID Backdrop** swatches (**Transparent**, Pure White `#FFFFFF`, Light Gray `#F4F6F8`, Official Blue `#2563EB`, Light Blue `#DCEEFB`, Official Red `#C8102E`, or any custom color) plus optional **JPG `< 240 KB`** portal compression.
- **E-Commerce Product Card**: Automatically adds a clean contact ground shadow on a pure `#FFFFFF` backdrop.
- **Interactive Before / After Viewport**:
  - **Zoom & Pan** (`100%`–`400%` scroll-wheel / pill controls + click-and-drag pan), drag handle or `←` / `→` keys (`Cutout | Split | Original`), plus live **Alpha**, **White**, **Gray**, **Dark**, or **Custom** (solid color, gradient, uploaded/preset scenery with bokeh blur) preview backdrops.
- **Interactive Touch-Up Brush**:
  - Open **Touch-Up Brush (`Erase` / `Restore`)** after background removal to clean stray halos or bring back missed details with brush sizing, modal zoom, Alpha/White/Dark inspection, and stroke undo.
- **Solo & Batch Multi-Format Export (`PNG`, `WebP`, `JPG`, `PDF`)**:
  - **Solo Export**: Download transparent `PNG` / `WebP`, solid `JPG`, single-page `PDF`, or a **6-up 4×6" (`1800×1200` px @ 300 DPI) Passport Print Sheet PDF** with cut guides.
  - **Batch Cutout Gallery**: Process up to **10 images** (`FIFO deque`), preview all cutouts on **Alpha / White / Dark** surfaces, download individual files, or export all at once as a compressed `.zip` (`PNG` / `WebP` / `JPG` + `manifest.json`) or a **combined multi-page `PDF`**.

---

## 🏛️ Backend Architecture

- **`LRUCache`** ([app.py](app.py)): HashMap + Doubly Linked List (`capacity=5`) caching processed outputs in `O(1)` time by payload + mode + crop/color hash.
- **`HistoryStackManager`** ([app.py](app.py)): Bounded two-stack undo/redo engine (up to `15` states) supporting `Ctrl+Z`, `Ctrl+Y`, and direct timeline jumps.
- **`ImageProcessor`** ([app.py](app.py)): Segmentation, alpha refinement, studio presets, and multi-format / 300 DPI PDF encoders (`PNG`, `WEBP`, `JPEG`, `PDF`).
- **SQLite3 Persistence**: Logs operation timing and cache resolution stats to `studio_telemetry.db` (`WAL` mode).
