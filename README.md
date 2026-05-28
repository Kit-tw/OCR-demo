# OCR Demo

EasyOCR-powered web app — upload images or PDFs and extract text (English + Thai).

## Stack

- **Backend**: FastAPI + EasyOCR + Pillow + pdf2image
- **Frontend**: React (Vite) + Ant Design

## Prerequisites

- Python 3.9+
- Node 18+
- **poppler** (required for PDF support)
  - Ubuntu/WSL: `sudo apt install poppler-utils`
  - macOS: `brew install poppler`

## Quick start

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

API runs at http://localhost:8000 — docs at http://localhost:8000/docs

> First OCR run downloads EasyOCR models (~200 MB). Subsequent runs are fast.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

UI runs at http://localhost:5173

## Usage

1. Open http://localhost:5173
2. Drag-drop or click to upload a JPG/PNG/WEBP/PDF
3. Click **Run OCR**
4. View annotated image (bounding boxes) alongside the detected text table
5. For multi-page PDFs, results are shown per page in tabs
