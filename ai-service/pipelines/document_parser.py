import base64
import io
import zipfile

import fitz
from docx import Document
from PIL import Image
from .ocr import recognize


def extract_pages(encoded, mime):
    data = base64.b64decode(encoded, validate=True)
    if len(data) > 5 * 1024 * 1024:
        raise ValueError("Maximum upload size is 5 MiB.")
    if mime == "application/pdf":
        with fitz.open(stream=data, filetype="pdf") as pdf:
            if pdf.needs_pass or not 1 <= len(pdf) <= 50:
                raise ValueError("Upload an unlocked PDF of 1–50 pages.")
            pages = []
            for page in pdf:
                text = page.get_text().strip()
                if not text:
                    scale = min(2, 2200 / max(page.rect.width, page.rect.height, 1))
                    raster = page.get_pixmap(matrix=fitz.Matrix(scale, scale), colorspace=fitz.csRGB, alpha=False)
                    text = recognize(Image.frombytes("RGB", (raster.width, raster.height), raster.samples))
                pages.append(text)
    elif mime.startswith("image/"):
        with Image.open(io.BytesIO(data)) as im:
            if im.width * im.height > 18000000:
                raise ValueError("Use an image smaller than 18 megapixels.")
            pages = [recognize(im.convert("RGB"))]
    elif mime == "text/plain":
        pages = [data.decode("utf-8-sig")]
    elif mime == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        with zipfile.ZipFile(io.BytesIO(data)) as doc:
            if sum(f.file_size for f in doc.infolist()) > 32000000:
                raise ValueError("Expanded document is too large.")
        pages = ["\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs)]
    else:
        raise ValueError("Unsupported document type.")
    if sum(map(len, pages)) > 250000:
        raise ValueError("Split this document into smaller notes.")
    return pages
