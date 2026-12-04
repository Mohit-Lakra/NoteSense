"""Exercise the static GitHub Pages build using real browser storage and document workers."""
import os
import re
import functools
import threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import fitz
from playwright.sync_api import sync_playwright, expect

def main():
    root=Path(os.environ['PAGES_ROOT'])
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=root))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page(viewport={'width':390,'height':844})
        page.on('pageerror',lambda e: print('browser error:',e,flush=True))
        page.goto(f'http://127.0.0.1:{server.server_port}/NoteSense/')
        page.get_by_role('button',name='Open on-device workspace').click()
        page.get_by_role('link',name='Upload Note').click()
        page.get_by_role('button',name='Upload File').click()
        with fitz.open() as doc:
            doc.new_page().insert_text((40,60),'Computer Networks study material.')
            doc.new_page().insert_text((40,60),'The amber lamp is tested every seventeen nights.')
            source=doc.tobytes()
        page.get_by_label('Note title').fill('Laboratory manual')
        page.get_by_label('Subject').fill('Networks')
        page.locator('input[type=file]').set_input_files({'name':'manual.pdf','mimeType':'application/pdf','buffer':source})
        page.get_by_role('button',name='Save Note').click()
        note=page.get_by_role('link',name=re.compile('Laboratory manual'))
        expect(note).to_contain_text('ready',timeout=30000)
        page.get_by_label('Search passages').fill('amber lamp seventeen')
        page.get_by_role('button',name='Search',exact=True).click()
        page.get_by_role('link',name='Laboratory manual · page 2').click()
        page.reload()
        expect(page.locator('mark')).to_contain_text('seventeen')
        page.get_by_role('button',name='Edit transcript').click()
        page.get_by_label('Page transcript').fill('The amber lamp is tested every twenty nights.')
        page.get_by_role('button',name='Save and reindex').click()
        expect(page.get_by_text('This citation refers',exact=False)).to_be_visible()
        page.get_by_role('link',name='Ask Doubts').click()
        page.get_by_label('Question topic').select_option('Networks')
        page.get_by_role('textbox',name='Question').fill('When is the amber lamp tested?')
        page.get_by_role('button',name='Send question').click()
        expect(page.get_by_text('Closest passage from your notes:',exact=False)).to_contain_text('twenty')
        page.get_by_role('link',name='Practice',exact=True).click()
        page.get_by_label('Practice topic').select_option('Networks')
        page.get_by_role('button',name='Start topic quiz').click()
        page.get_by_label('Missing word').fill('unsure')
        page.get_by_role('button',name='Check answer').click()
        expect(page.get_by_text('Added to your revision queue.',exact=False)).to_be_visible()
        page.get_by_role('button',name='Due flashcards').click()
        page.get_by_role('button',name='Reveal answer').click()
        expect(page.get_by_role('link',name='Open source')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.get_by_role('link',name='Upload Note').click()
        page.get_by_role('button',name='Upload File').click()
        with fitz.open() as scan:
            sheet=scan.new_page(width=450,height=100)
            sheet.insert_text((20,50),'The copper telescope uses two lenses.',fontsize=18)
            png=sheet.get_pixmap(matrix=fitz.Matrix(2,2)).tobytes('png')
        page.get_by_label('Note title').fill('Printed scan')
        page.locator('input[type=file]').set_input_files({'name':'scan.png','mimeType':'image/png','buffer':png})
        page.get_by_role('button',name='Save Note').click()
        scanned=page.get_by_role('link',name=re.compile('Printed scan'))
        expect(scanned).to_contain_text('ready',timeout=60000)
        scanned.click()
        expect(page.locator('.transcript')).to_contain_text('telescope')
        if os.getenv('SCREENSHOT_DIR'):
            dest=Path(os.environ['SCREENSHOT_DIR'])
            dest.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=dest/'source-reader.png',full_page=True)
        browser.close()
    server.shutdown()
    print('PASS: Pages mobile workflow, PDF page links, correction, cited doubt, quiz grading and image OCR')

if __name__=='__main__':
    main()
