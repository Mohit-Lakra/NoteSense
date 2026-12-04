from .flashcards import practice_items
import os
import re
from collections import Counter
from functools import lru_cache
import numpy as np
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, HashingVectorizer

MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")


@lru_cache(maxsize=1)
def encoder():
    if MODEL == "lexical":
        return HashingVectorizer(n_features=384, stop_words="english", alternate_sign=False)
    from sentence_transformers import SentenceTransformer
    return SentenceTransformer(MODEL)


def encode(texts):
    if MODEL == "lexical":
        return encoder().transform(texts).toarray()
    return encoder().encode(texts, normalize_embeddings=True, show_progress_bar=False)


def index_pages(pages):
    spans = []
    for page, text in enumerate(pages, 1):
        tokens = list(re.finditer(r"\S+", text))
        for start in range(0, len(tokens), 90):
            end = min(len(tokens), start + 110)
            begin, finish = tokens[start].start(), tokens[end-1].end()
            spans.append({"page": page, "start": begin, "end": finish, "text": text[begin:finish]})
            if end == len(tokens):
                break
    if not spans:
        raise ValueError("No readable text. Edit the transcript and retry.")
    if len(spans) > 550:
        raise ValueError("Split this note into smaller documents.")
    vectors = encode([s["text"] for s in spans])
    center = vectors.mean(axis=0)
    sample = spans[int(np.argmax(vectors @ center))]["text"].lower()
    terms = Counter(w for w in re.findall(r"[a-z]{3,}", sample) if w not in ENGLISH_STOP_WORDS)
    topic = " ".join(w.title() for w, _ in terms.most_common(3)) or "General"
    for span, vector in zip(spans, vectors):
        span["vector"] = vector.tolist()
    return {"centroid": (center / max(float(np.linalg.norm(center)), 1e-12)).tolist(),
            "practice": practice_items(pages), "passages": spans, "topic": topic, "model": MODEL}
