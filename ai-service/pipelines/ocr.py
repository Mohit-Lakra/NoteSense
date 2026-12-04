from functools import lru_cache
import os
import pytesseract
from PIL import ImageOps


@lru_cache(maxsize=1)
def handwriting_model():
    from transformers import TrOCRProcessor, VisionEncoderDecoderModel
    name = "microsoft/trocr-small-handwritten"
    return TrOCRProcessor.from_pretrained(name), VisionEncoderDecoderModel.from_pretrained(name).eval()


def recognize(image):
    image = ImageOps.exif_transpose(image)
    data = pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT, timeout=30)
    lines = {}
    for i, word in enumerate(data["text"]):
        if word.strip():
            key = tuple(data[k][i] for k in ("block_num", "par_num", "line_num"))
            lines.setdefault(key, []).append(i)
    output = []
    for ids in lines.values():
        line = " ".join(data["text"][i] for i in ids)
        if os.getenv("HANDWRITING_OCR", "1") == "1" and min(float(data["conf"][i]) for i in ids) < 55:
            bounds = (min(data["left"][i] for i in ids), min(data["top"][i] for i in ids),
                      max(data["left"][i]+data["width"][i] for i in ids),
                      max(data["top"][i]+data["height"][i] for i in ids))
            line = read_line(image.crop(bounds)) or line
        output.append(line)
    if not output and os.getenv("HANDWRITING_OCR", "1") == "1":
        return read_line(image)
    return "\n".join(output)


def read_line(image):
    processor, model = handwriting_model()
    pixels = processor(images=image, return_tensors="pt").pixel_values
    return processor.batch_decode(model.generate(pixels, max_new_tokens=96), skip_special_tokens=True)[0].strip()
