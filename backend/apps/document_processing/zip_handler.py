import io
import zipfile
from dataclasses import dataclass
from pathlib import PurePosixPath
from django.conf import settings
from .validators import FileValidationError, SUPPORTED_DOCUMENT_EXTENSIONS, validate_document_bytes


@dataclass
class ExtractedZipItem:
    filename: str
    extension: str
    mime_type: str
    content: bytes


def _is_unsafe_zip_path(member_name: str) -> bool:
    if not member_name or member_name.startswith(('/', '\\')):
        return True
    if ':' in member_name.split('/')[0]:
        return True
    parts = PurePosixPath(member_name.replace('\\', '/')).parts
    return '..' in parts


def safe_extract_zip(zip_bytes: bytes, archive_name: str = 'archive.zip') -> tuple[list[ExtractedZipItem], list[dict]]:
    """
    Extract supported resume files from a ZIP archive with ZIP-bomb and path-traversal protection.
    Returns (valid_items, skipped_entries).
    """
    validate_document_bytes(archive_name, zip_bytes, allow_zip=True)

    max_uncompressed_bytes = settings.MAX_ZIP_UNCOMPRESSED_MB * 1024 * 1024
    max_files = settings.MAX_ZIP_FILES

    valid_items: list[ExtractedZipItem] = []
    skipped_entries: list[dict] = []
    cumulative_uncompressed = 0

    try:
        with zipfile.ZipFile(io.BytesIO(zip_bytes), 'r') as zf:
            infos = zf.infolist()
            if len(infos) > max_files:
                raise FileValidationError(
                    f'ZIP archive contains too many entries ({len(infos)} > {max_files}).'
                )

            for info in infos:
                if info.is_dir():
                    continue
                if info.filename.startswith('__MACOSX/'):
                    continue
                if _is_unsafe_zip_path(info.filename):
                    raise FileValidationError(
                        f'Blocked unsafe ZIP path traversal entry: {info.filename}'
                    )

                leaf_name = PurePosixPath(info.filename.replace('\\', '/')).name
                if not leaf_name or leaf_name.startswith('.'):
                    continue

                if info.compress_size > 0 and info.file_size > 10 * 1024 * 1024:
                    ratio = info.file_size / max(1, info.compress_size)
                    if ratio > 100:
                        raise FileValidationError(
                            f'Blocked suspicious compression ratio in ZIP entry: {leaf_name}'
                        )

                cumulative_uncompressed += info.file_size
                if cumulative_uncompressed > max_uncompressed_bytes:
                    raise FileValidationError(
                        'ZIP archive exceeds maximum uncompressed size limit (ZIP bomb protection).'
                    )

                ext = f'.{leaf_name.rsplit(".", 1)[-1].lower()}' if '.' in leaf_name else ''
                if ext not in SUPPORTED_DOCUMENT_EXTENSIONS:
                    skipped_entries.append({'filename': leaf_name, 'reason': f'Unsupported extension {ext or "none"}'})
                    continue

                data = zf.read(info.filename)
                if len(data) > max_uncompressed_bytes:
                    raise FileValidationError(f'Entry {leaf_name} exceeds memory safety threshold.')

                try:
                    valid_ext, mime_type = validate_document_bytes(leaf_name, data, allow_zip=False)
                except FileValidationError as exc:
                    skipped_entries.append({'filename': leaf_name, 'reason': str(exc)})
                    continue

                valid_items.append(
                    ExtractedZipItem(
                        filename=leaf_name,
                        extension=valid_ext,
                        mime_type=mime_type,
                        content=data,
                    )
                )
    except zipfile.BadZipFile as exc:
        raise FileValidationError('Invalid or corrupted ZIP archive.') from exc

    return valid_items, skipped_entries
