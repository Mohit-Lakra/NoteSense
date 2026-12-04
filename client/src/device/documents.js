import {android} from '../nativeShare';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';

async function makeReader() {
  const {createWorker} = await import('tesseract.js');
  // Passing the bundled language data keeps private documents on the device.
  const langPath=new URL('.',new URL(english,document.baseURI)).href;
  return createWorker('eng',1,{workerPath,corePath,langPath,gzip:!android});
}

export async function extract(file) {
  if (file.type==='text/plain' || /\.txt$/i.test(file.name)) return [await file.text()];
  if (/\.docx$/i.test(file.name)) {
    const {default:mammoth} = await import('mammoth/mammoth.browser');
    return [(await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value];
  }
  let reader;
  async function recognize(image) {
    reader ||= await makeReader();
    return (await reader.recognize(image)).data.text.trim();
  }
  try {
    if (/^image\/(jpeg|png)$/.test(file.type)) return [await recognize(file)];
    if (file.type!=='application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error('Choose PDF, DOCX, TXT, PNG or JPEG.');
    const [pdfjs, {default:worker}] = await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker;
    const pdf = await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise;
    try {
      if (pdf.numPages>50) throw new Error('Split documents longer than 50 pages.');
      const pages=[];
      for (let i=1;i<=pdf.numPages;i++) {
        const page=await pdf.getPage(i);
        const content=await page.getTextContent();
        let text=content.items.map(item=>item.str||'').join(' ').trim();
        if (!text) {
          const base=page.getViewport({scale:1});
          const viewport=page.getViewport({scale:Math.min(2,2200/Math.max(base.width,base.height))});
          const canvas=document.createElement('canvas');
          canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
          await page.render({canvas,viewport}).promise;
          text=await recognize(canvas);
        }
        pages.push(text);
      }
      return pages;
    } finally {await pdf.destroy();}
  } finally {if(reader)await reader.terminate();}
}
