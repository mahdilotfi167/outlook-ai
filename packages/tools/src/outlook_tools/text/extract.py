from email import policy
from email.parser import BytesParser
from io import BytesIO
from pathlib import PurePath
from zipfile import ZipFile

from docx import Document
from openpyxl import load_workbook
from pypdf import PdfReader

from ..backend.base import AttachmentText
from .html import clean_html

MAX_BYTES = 10 * 1024 * 1024
MAX_CHARS = 8000


def unsupported(reason: str) -> AttachmentText:
    return AttachmentText(status="unsupported", reason=reason)


def extract(name: str, data: bytes, rows_per_sheet: int) -> AttachmentText:
    if len(data) > MAX_BYTES:
        return unsupported("Attachment exceeds 10 MB.")
    suffix = PurePath(name).suffix.lower()
    stream = BytesIO(data)
    try:
        if suffix in (".docx", ".xlsx"):
            with ZipFile(stream) as archive:
                if sum(member.file_size for member in archive.infolist()) > 50 * 1024 * 1024:
                    return unsupported("Expanded document exceeds the extraction limit.")
            stream.seek(0)
        if suffix == ".pdf":
            parts = []
            size = 0
            for page in PdfReader(stream).pages:
                text = page.extract_text()
                parts.append(text)
                size += len(text) + 1
                if size > MAX_CHARS:
                    break
            text = "\n".join(parts)
        elif suffix == ".docx":
            doc = Document(stream)
            parts = [paragraph.text for paragraph in doc.paragraphs]
            parts.extend("\t".join(cell.text for cell in row.cells) for table in doc.tables for row in table.rows)
            text = "\n".join(parts)
        elif suffix == ".xlsx":
            book = load_workbook(stream, read_only=True, data_only=True)
            try:
                parts = []
                for sheet in book.worksheets:
                    parts.append(f"[{sheet.title}]")
                    for row in sheet.iter_rows(max_row=rows_per_sheet, values_only=True):
                        parts.append("\t".join("" if cell is None else str(cell) for cell in row).rstrip("\t"))
                text = "\n".join(parts)
            finally:
                book.close()
        elif suffix in (".txt", ".csv"):
            encoding = "utf-16" if data.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
            text = data.decode(encoding, errors="replace")
        elif suffix == ".eml":
            message = BytesParser(policy=policy.default).parsebytes(data)
            part = message.get_body(preferencelist=("plain", "html"))
            text = "\n".join(f"{key}: {message[key]}" for key in ("From", "To", "Subject", "Date") if message[key])
            if part:
                content = part.get_content()
                text += "\n\n" + (clean_html(content) if part.get_content_type() == "text/html" else content)
        else:
            return unsupported("This file type has no text extractor.")
    except Exception:  # noqa: BLE001 - the format parsers can raise different errors for malformed files
        return unsupported("The document is damaged, encrypted, or cannot be decoded.")
    text = text.strip()
    if not text:
        return unsupported("No text layer was found; OCR is not available.")
    return AttachmentText(status="ok", text=text[:MAX_CHARS], truncated=len(text) > MAX_CHARS)
