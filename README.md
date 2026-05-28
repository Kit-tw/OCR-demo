# OCR Demo

EasyOCR-powered web app — upload images or PDFs and extract text (English + Thai).

## Stack

- **Backend**: FastAPI + EasyOCR + Pillow + pdf2image + OpenCV
- **Frontend**: React (Vite) + Ant Design
- **Serving**: Nginx (Docker) / Vite dev server (local)

---

## Docker (recommended)

> Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/)

```bash
docker compose up --build
```

Then open **http://localhost** in your browser.

- First build takes ~5–10 min (EasyOCR models are downloaded during the build)
- Subsequent starts are fast — models are cached in a Docker volume
- To stop: `docker compose down`

---

## Local development

### Prerequisites

- Python 3.9+
- Node 18+
- **Poppler** (required for PDF support)
  - Ubuntu/WSL: `sudo apt install poppler-utils`
  - macOS: `brew install poppler`
  - Windows: [download binaries](https://github.com/oschwartz10612/poppler-windows/releases), add `bin/` to PATH

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

API runs at http://localhost:8000 — interactive docs at http://localhost:8000/docs

> First OCR run downloads EasyOCR models (~200 MB). Subsequent runs are fast.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

UI runs at http://localhost:5173

---

## Usage

1. Open the app in your browser
2. Drag-drop or click to upload a JPG / PNG / WEBP / PDF
3. Click **Run OCR**
4. View the annotated image (bounding boxes) alongside the detected text table
5. For multi-page PDFs, results are shown per page in tabs
6. Draw regions on the image to extract text from a specific area only
