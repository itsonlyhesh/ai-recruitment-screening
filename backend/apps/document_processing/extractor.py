import csv
import io
import logging
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from bs4 import BeautifulSoup
import docx
import fitz  # PyMuPDF
import openpyxl
from PIL import Image
from pptx import Presentation
import pytesseract
from striprtf.striprtf import rtf_to_text

from .validators import clean_extracted_text, sanitize_untrusted_text

logger = logging.getLogger(__name__)


@dataclass
class ExtractionResult:
    text: str
    used_ocr: bool
    prompt_injection_flagged: bool
    warnings: list[str]


def _run_ocr_on_pil_image(img: Image.Image) -> tuple[str, list[str]]:
    warnings = []
    try:
        text = pytesseract.image_to_string(img)
        return text, warnings
    except pytesseract.TesseractNotFoundError:
        warnings.append(
            'Tesseract OCR binary is not installed on the host; scanned/image OCR skipped.'
        )
        return '', warnings
    except Exception as exc:
        warnings.append(f'OCR processing warning: {exc}')
        return '', warnings


def _extract_pdf(content: bytes) -> tuple[str, bool, list[str]]:
    warnings: list[str] = []
    used_ocr = False
    text_parts: list[str] = []

    with fitz.open(stream=content, filetype='pdf') as pdf_doc:
        for page in pdf_doc:
            text_parts.append(page.get_text('text') or '')

        joined = '\n'.join(text_parts).strip()
        if len(joined) < 40 and len(pdf_doc) > 0:
            # Likely a scanned PDF: render pages and run OCR
            ocr_parts = []
            for page in pdf_doc:
                pix = page.get_pixmap(dpi=200)
                img = Image.open(io.BytesIO(pix.tobytes('png')))
                ocr_text, ocr_warns = _run_ocr_on_pil_image(img)
                warnings.extend(ocr_warns)
                if ocr_text.strip():
                    ocr_parts.append(ocr_text)
            if ocr_parts:
                used_ocr = True
                joined = '\n'.join(ocr_parts)
            else:
                used_ocr = True
                warnings.append('Scanned PDF detected with low embedded text.')

    return joined, used_ocr, list(dict.fromkeys(warnings))


def _extract_docx(content: bytes) -> str:
    doc = docx.Document(io.BytesIO(content))
    chunks = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            row_text = ' | '.join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                chunks.append(row_text)
    return '\n'.join(chunks)


def _extract_legacy_via_libreoffice(content: bytes, ext: str) -> tuple[str, list[str]]:
    warnings = []
    soffice = shutil.which('soffice') or shutil.which('libreoffice')
    if soffice:
        with tempfile.TemporaryDirectory() as tmpdir:
            src = Path(tmpdir) / f'input{ext}'
            src.write_bytes(content)
            try:
                subprocess.run(
                    [soffice, '--headless', '--convert-to', 'txt:Text', str(src), '--outdir', tmpdir],
                    check=True,
                    capture_output=True,
                    timeout=30,
                )
                out_txt = Path(tmpdir) / 'input.txt'
                if out_txt.exists():
                    return out_txt.read_text(encoding='utf-8', errors='ignore'), warnings
            except Exception as exc:
                warnings.append(f'LibreOffice conversion failed: {exc}')
    else:
        warnings.append(f'LibreOffice not installed; used printable-text fallback for {ext}.')

    # Fallback: extract ASCII/UTF-8 printable runs
    decoded = content.decode('utf-8', errors='ignore')
    printable = re.findall(r'[A-Za-z0-9@.,:;()/\-\s]{4,}', decoded)
    return '\n'.join(printable), warnings


def _extract_xlsx(content: bytes) -> str:
    wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    lines = []
    for sheet in wb.worksheets:
        for row in sheet.iter_rows(values_only=True):
            cells = [str(c).strip() for c in row if c is not None and str(c).strip()]
            if cells:
                lines.append(' | '.join(cells))
    return '\n'.join(lines)


def _extract_csv(content: bytes) -> str:
    decoded = content.decode('utf-8', errors='ignore')
    reader = csv.reader(io.StringIO(decoded))
    return '\n'.join(' | '.join(cell.strip() for cell in row if cell.strip()) for row in reader)


def _extract_pptx(content: bytes) -> str:
    prs = Presentation(io.BytesIO(content))
    lines = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if hasattr(shape, 'text') and shape.text.strip():
                lines.append(shape.text.strip())
    return '\n'.join(lines)


def _extract_html(content: bytes) -> str:
    soup = BeautifulSoup(content.decode('utf-8', errors='ignore'), 'html.parser')
    for tag in soup(['script', 'style', 'noscript']):
        tag.decompose()
    return soup.get_text(separator='\n')


def _extract_image(content: bytes) -> tuple[str, bool, list[str]]:
    img = Image.open(io.BytesIO(content))
    text, warnings = _run_ocr_on_pil_image(img)
    return text, True, warnings


def extract_text_from_document(filename: str, extension: str, content: bytes) -> ExtractionResult:
    ext = extension.lower()
    used_ocr = False
    warnings: list[str] = []
    raw_text = ''

    if ext == '.pdf':
        raw_text, used_ocr, warnings = _extract_pdf(content)
    elif ext == '.docx':
        raw_text = _extract_docx(content)
    elif ext in ('.doc', '.xls', '.ppt'):
        raw_text, warnings = _extract_legacy_via_libreoffice(content, ext)
    elif ext == '.txt':
        raw_text = content.decode('utf-8', errors='ignore')
    elif ext == '.rtf':
        raw_text = rtf_to_text(content.decode('utf-8', errors='ignore'))
    elif ext == '.xlsx':
        raw_text = _extract_xlsx(content)
    elif ext == '.csv':
        raw_text = _extract_csv(content)
    elif ext == '.pptx':
        raw_text = _extract_pptx(content)
    elif ext in ('.html', '.htm'):
        raw_text = _extract_html(content)
    elif ext in ('.jpg', '.jpeg', '.png'):
        raw_text, used_ocr, warnings = _extract_image(content)
    else:
        raise ValueError(f'Unsupported extension for extraction: {ext}')

    cleaned = clean_extracted_text(raw_text)
    sanitized, flagged = sanitize_untrusted_text(cleaned)
    return ExtractionResult(
        text=sanitized,
        used_ocr=used_ocr,
        prompt_injection_flagged=flagged,
        warnings=warnings,
    )
