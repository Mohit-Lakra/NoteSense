import re
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS


def practice_items(pages):
    items = []
    for page, text in enumerate(pages, 1):
        for sentence in re.split(r"(?<=[.!?])\s+|\n+", text):
            words = re.findall(r"\b[\w-]+\b", sentence)
            if not 4 <= len(words) <= 80:
                continue
            terms = [w for w in words if w.lower() not in ENGLISH_STOP_WORDS]
            if not terms:
                continue
            answer = next((w for w in terms if any(c.isdigit() for c in w)), max(terms, key=len))
            question = re.sub(r"\b" + re.escape(answer) + r"\b", "____", sentence, flags=re.I)
            items.append(dict(page=page, question=question, answer=answer, explanation=sentence))
            if len(items) >= 12:
                return items
            break
    return items
