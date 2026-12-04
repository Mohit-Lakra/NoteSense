"""Run against an isolated, empty test database. The Express process is restarted mid-test."""
import os
import subprocess
import sys
import time
import uuid
from pathlib import Path
import fitz
import httpx

ROOT = Path(__file__).resolve().parents[1]
client = httpx.Client(base_url="http://127.0.0.1:5010/api/", timeout=150, trust_env=False)


def wait(url):
    for _ in range(180):
        try:
            if client.get(url).is_success:
                return
        except httpx.TransportError:
            pass
        time.sleep(1)
    raise RuntimeError("Service did not start: " + url)


def request(method, path, token=None, status=200, **kwargs):
    headers = kwargs.pop("headers", {})
    if token:
        headers["Authorization"] = "Bearer " + token
    r = client.request(method, path, headers=headers, **kwargs)
    assert r.status_code == status, (method, path, r.status_code, r.text[:300])
    return r


def account():
    fields = dict(email=f"{uuid.uuid4()}@example.test", name="Student", password="test-password-123")
    request("POST", "auth/signup", json=fields)
    return request("POST", "auth/login", json=fields).json()["token"]


def ready(note, token):
    for _ in range(180):
        data = request("GET", "notes/" + note, token).json()
        if data["status"] == "ready":
            return data
        assert data["status"] != "failed", data.get("error")
        time.sleep(1)
    raise AssertionError("Note did not become ready")


def main():
    env = dict(os.environ, PORT="5010", AI_SERVICE_URL="http://127.0.0.1:7810",
               JWT_SECRET=uuid.uuid4().hex, INTERNAL_API_KEY=uuid.uuid4().hex, HANDWRITING_OCR="0",
               ALLOWED_ORIGINS="http://127.0.0.1:5180", NO_PROXY="localhost,127.0.0.1", no_proxy="localhost,127.0.0.1")
    assert env.get("MONGO_URI"), "Set MONGO_URI to an isolated test database"
    env.pop("LLM_API_KEY", None)
    ai = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", "7810"], cwd=ROOT/"ai-service", env=env)
    def start():
        return subprocess.Popen(["node", "index.js"], cwd=ROOT/"server", env=env)
    api = start()
    try:
        wait("http://127.0.0.1:7810/health")
        wait("health")
        owner, other = account(), account()
        with fitz.open() as doc:
            doc.new_page().insert_text((50, 80), "Field procedures for the observatory.")
            doc.new_page().insert_textbox(fitz.Rect(50,50,500,300),(ROOT/"tests/fixtures/orbit.txt").read_text())
            source = doc.tobytes()
        key = str(uuid.uuid4())
        def upload():
            return request("POST","notes",owner,status=202,data={"title":"Dome manual","subject":"Astronomy"},
                           files={"file":("manual.pdf",source,"application/pdf")},headers={"Idempotency-Key":key}).json()["noteId"]
        note = upload()
        assert upload() == note
        record = ready(note,owner)
        path = "notes/" + note
        assert len(record["pages"]) == 2
        assert request("GET",path+"/original",owner).content == source
        request("GET",path,other,status=404)
        request("GET",path+"/original",other,status=404)
        question = "How often is the observatory calibration lamp checked?"
        def hits(token):
            return request("GET","notes/search",token,params={"q":question}).json()
        assert hits(owner)[0]["page"] == 2 and hits(other) == []
        def ask(token, q):
            return request("POST","doubts",token,json={"question":q}).json()
        answer = ask(owner,question)
        assert answer["citations"][0]["noteId"] == note
        assert not ask(other,question)["grounded"]
        assert not ask(owner,"How do penguins metabolize omega fatty acids?")["grounded"]
        updated = record["pages"][1].replace("seventeen","twenty")
        change = dict(revision=record["revision"],text=updated)
        request("PATCH",path+"/pages/2",owner,status=202,json=change)
        request("PATCH",path+"/pages/2",owner,status=409,json=change)
        record = ready(note,owner)
        assert "twenty" in hits(owner)[0]["snippet"] and "seventeen" not in hits(owner)[0]["snippet"]
        topic = record["topicLabel"]
        assert request("POST","flashcards/generate",owner,json={"topic":topic}).json()["count"] > 0
        card = request("GET","flashcards/quiz",owner,params={"topic":topic}).json()[0]
        attempt = dict(response="unsure",version=card["version"])
        action = "flashcards/"+card["_id"]+"/answer"
        result = request("POST",action,owner,json=attempt).json()
        assert not result["correct"] and result["explanation"]
        request("POST",action,owner,status=409,json=attempt)
        assert any(c["_id"] == card["_id"] for c in request("GET","flashcards/due",owner).json())
        api.terminate()
        api.wait(15)
        api = start()
        wait("health")
        assert "twenty" in hits(owner)[0]["snippet"]
        history = request("GET","doubts",owner).json()
        assert any(c["revision"] < record["revision"] for d in history for c in d["citations"])
        assert request("GET",path+"/original",owner).content == source
        print("PASS: two accounts, PDF upload, replay, ownership, page citations, edit, quiz, SM-2 queue and restart")
        if os.getenv("BROWSER_SMOKE"):
            from browser_smoke import exercise
            exercise(owner, note)
    finally:
        for proc in (api, ai):
            proc.terminate()
            proc.wait(20)


if __name__ == "__main__":
    main()
