"""Mobile-width browser checks for the production build mounted at /NoteSense/."""
import contextlib
import functools
import http.server
import os
import shutil
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def exercise(token, note_id):
    root = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory() as directory:
        shutil.copytree(root/"client/dist", Path(directory)/"NoteSense")
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=directory)
        with http.server.ThreadingHTTPServer(("127.0.0.1", 5180), handler) as server, sync_playwright() as p:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox"])
            page = browser.new_page(viewport={"width":390,"height":844})
            page.goto("http://127.0.0.1:5180/NoteSense/", wait_until="domcontentloaded")
            page.evaluate("(t) => localStorage.setItem('notesense_token',t)",token)
            page.reload(wait_until="domcontentloaded")
            expect(page.get_by_role("link",name="Dome manual",exact=False)).to_be_visible()
            page.get_by_label("Search passages").fill("When is the observatory calibration lamp checked?")
            page.get_by_role("button",name="Search",exact=True).click()
            page.get_by_role("link",name="Dome manual · page 2").first.click()
            page.reload(wait_until="domcontentloaded")
            expect(page.locator("mark")).to_contain_text("twenty")
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.get_by_role("link",name="Practice",exact=True).click()
            expect(page.get_by_role("button",name="Reveal answer")).to_be_visible()
            page.get_by_role("button",name="Reveal answer").click()
            expect(page.get_by_role("link",name="Open source")).to_be_visible()
            browser.close()
            server.shutdown()
            print("PASS: phone-width dashboard, semantic search, citation refresh and flashcard reveal")
