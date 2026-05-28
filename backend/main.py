from fastapi import FastAPI, File, UploadFile, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageDraw
import easyocr
import numpy as np
import io
import base64
import json
from typing import Optional
from pdf2image import convert_from_bytes
from pdf2image.exceptions import PDFPageCountError

app = FastAPI(title="OCR Demo API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://localhost"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_reader = None


def get_reader() -> easyocr.Reader:
    global _reader
    if _reader is None:
        _reader = easyocr.Reader(["en", "th"], gpu=False)
    return _reader


def pil_to_b64(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=85)
    return base64.b64encode(buf.getvalue()).decode()


def annotate(img: Image.Image, detections: list) -> str:
    out = img.copy().convert("RGB")
    draw = ImageDraw.Draw(out)
    for det in detections:
        pts = [(int(p[0]), int(p[1])) for p in det["bbox"]]
        draw.polygon(pts, outline=(34, 197, 94), width=2)
    return pil_to_b64(out)


def run_ocr(img: Image.Image) -> dict:
    arr = np.array(img.convert("RGB"))
    results = get_reader().readtext(arr)
    detections = [
        {"bbox": [[int(p[0]), int(p[1])] for p in bbox], "text": text, "confidence": round(conf * 100, 1)}
        for bbox, text, conf in results
    ]
    return {
        "original": pil_to_b64(img),
        "annotated": annotate(img, detections),
        "detections": detections,
    }


def run_ocr_region(img: Image.Image, region: Optional[dict]) -> dict:
    if region:
        w, h = img.size
        x1 = int(region["x"] * w)
        y1 = int(region["y"] * h)
        x2 = int((region["x"] + region["w"]) * w)
        y2 = int((region["y"] + region["h"]) * h)
        img = img.crop((x1, y1, x2, y2))
    return run_ocr(img)


def pdf_to_images(data: bytes, password: Optional[str], dpi: int = 200) -> list:
    try:
        return convert_from_bytes(data, dpi=dpi, userpw=password or "")
    except PDFPageCountError as e:
        msg = str(e).lower()
        if "incorrect password" in msg or "password" in msg or "encrypted" in msg:
            if password:
                raise HTTPException(status_code=400, detail="incorrect_password")
            raise HTTPException(status_code=400, detail="password_required")
        raise HTTPException(status_code=500, detail=str(e))


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


@app.post("/preview")
async def preview_endpoint(file: UploadFile = File(...), password: Optional[str] = Form(None)):
    data = await file.read()
    ct = file.content_type or ""

    if ct == "application/pdf":
        images = pdf_to_images(data, password, dpi=72)
        previews = [pil_to_b64(img) for img in images]
    elif ct in ALLOWED_IMAGE_TYPES:
        img = Image.open(io.BytesIO(data))
        img.thumbnail((1200, 1600), Image.LANCZOS)
        previews = [pil_to_b64(img)]
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ct}")

    return {"pages": previews}


@app.post("/ocr")
async def ocr_endpoint(
    file: UploadFile = File(...),
    password: Optional[str] = Form(None),
    crops: Optional[str] = Form(None),
):
    data = await file.read()
    ct = file.content_type or ""
    crops_data = json.loads(crops) if crops else None

    if ct == "application/pdf":
        images = pdf_to_images(data, password)
    elif ct in ALLOWED_IMAGE_TYPES:
        images = [Image.open(io.BytesIO(data))]
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ct}")

    pages = []
    for i, img in enumerate(images):
        page_crops = crops_data[i] if crops_data and i < len(crops_data) else None
        if page_crops:
            regions = [run_ocr_region(img, crop) for crop in page_crops]
        else:
            regions = [run_ocr_region(img, None)]
        pages.append({"regions": regions})

    return {"pages": pages}


@app.get("/health")
def health():
    return {"status": "ok"}
