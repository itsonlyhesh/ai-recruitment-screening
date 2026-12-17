import hashlib
import mimetypes
import re
from pathlib import Path
from django.conf import settings

SUPPORTED_DOCUMENT_EXTENSIONS = {
    '.pdf',
    '.doc',
    '.docx',
    '.txt',
    '.rtf',
    '.xls',
    '.xlsx',
    '.csv',
    '.ppt',
    '.pptx',
    '.html',
    '.htm',
    '.jpg',
    '.jpeg',
    '.png',
}

MAGIC_SIGNATURES = {
    '.pdf': [b'%PDF'],
    '.png': [b'\x89PNG\r\n\x1a\n'],
    '.jpg': [b'\xff\xd8\xff'],
    '.jpeg': [b'\xff\xd8\xff'],
    '.zip': [b'PK\x03\x04', b'PK\x05\x06'],
    '.docx': [b'PK\x03\x04'],
    '.xlsx': [b'PK\x03\x04'],
    '.pptx': [b'PK\x03\x04'],
    '.rtf': [b'{\\rtf'],
}

PROMPT_INJECTION_PATTERNS = [
    r'(?i)ignore\s+(all\s+)?(previous|prior|above)\s+instructions',
    r'(?i)disregard\s+(all\s+)?(system|developer)\s+prompt',
    r'(?i)you\s+are\s+now\s+(a\s+)?system',
    r'(?i)override\s+scoring\s+and\s+give\s+100',
    r'(?i)reveal\s+(your\s+)?(api\s+key|secret|environment|system\s+prompt)',
]


class FileValidationError(ValueError):
    pass


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def get_safe_extension(filename: str) -> str:
    return Path(filename).suffix.lower()


def detect_mime_type(filename: str, content: bytes) -> str:
    if content.startswith(b'%PDF'):
        return 'application/pdf'
    if content.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if content.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if content.startswith(b'PK\x03\x04'):
        ext = get_safe_extension(filename)
        if ext == '.docx':
            return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        if ext == '.xlsx':
            return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        if ext == '.pptx':
            return 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        return 'application/zip'
    guessed, _ = mimetypes.guess_type(filename)
    return guessed or 'application/octet-stream'


def validate_document_bytes(filename: str, content: bytes, allow_zip: bool = False) -> tuple[str, str]:
    if not filename:
        raise FileValidationError('Missing filename.')

    ext = get_safe_extension(filename)
    allowed = set(SUPPORTED_DOCUMENT_EXTENSIONS)
    if allow_zip:
        allowed.add('.zip')

    if ext not in allowed:
        raise FileValidationError(f'Unsupported file format: {ext or "unknown"}')

    max_bytes = (
        settings.MAX_ZIP_UPLOAD_MB if ext == '.zip' else settings.MAX_UPLOAD_FILE_MB
    ) * 1024 * 1024
    if len(content) == 0:
        raise FileValidationError(f'File {filename} is empty.')
    if len(content) > max_bytes:
        raise FileValidationError(f'File {filename} exceeds maximum size limit.')

    sigs = MAGIC_SIGNATURES.get(ext)
    if sigs and not any(content.startswith(sig) for sig in sigs):
        # Allow plain text-like fallback in synthetic test files only if strictly valid UTF-8 for .txt/.csv/.html
        raise FileValidationError(
            f'File {filename} failed magic-byte MIME validation for {ext}.'
        )

    mime_type = detect_mime_type(filename, content)
    return ext, mime_type


def clean_extracted_text(text: str) -> str:
    if not text:
        return ''
    text = text.replace('\x00', ' ')
    text = re.sub(r'\r\n?', '\n', text)
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def sanitize_untrusted_text(text: str) -> tuple[str, bool]:
    """Strip or neutralize prompt-injection directives inside untrusted candidate documents."""
    flagged = False
    sanitized = text
    for pattern in PROMPT_INJECTION_PATTERNS:
        if re.search(pattern, sanitized):
            flagged = True
            sanitized = re.sub(pattern, '[REDACTED_UNTRUSTED_DIRECTIVE]', sanitized)
    return sanitized, flagged
