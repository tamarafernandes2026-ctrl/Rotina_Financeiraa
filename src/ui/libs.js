import JSZip from 'jszip';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import * as PDFLib from 'pdf-lib';
globalThis.pdfjsWorker = pdfWorker; // leitura de PDF sem carregar arquivos externos
export const libs = { JSZip, pdfjs, PDFLib };
