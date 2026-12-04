from datetime import datetime, timedelta
from io import BytesIO
from random import Random
from zoneinfo import ZoneInfo

from docx import Document
from openpyxl import Workbook
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

EPOCH = datetime(2026, 12, 1, 9, tzinfo=ZoneInfo("Asia/Tehran"))
OWNER = "demo@example.test"
PEOPLE = [
    ("مینا رضایی", "mina@example.test"),
    ("Alex Chen", "alex@example.test"),
    ("Sam Rivera", "sam@example.test"),
    ("سارا احمدی", "sara@example.test"),
]
FOLDERS = {
    "inbox": "/Inbox",
    "sent": "/Sent Items",
    "drafts": "/Drafts",
    "deleted": "/Deleted Items",
    "junk": "/Junk Email",
    "archive": "/Archive",
    "projects": "/Projects",
    "reports": "/Projects/Reports",
}


def attachments():
    doc = Document()
    doc.add_paragraph("Synthetic project notes — گزارش پروژه")
    doc_data = BytesIO()
    doc.save(doc_data)
    book = Workbook()
    sheet = book.active
    assert sheet is not None
    sheet.append(["Project", "Budget"])
    sheet.append(["Demo", 250])
    sheet_data = BytesIO()
    book.save(sheet_data)
    pdf = PdfWriter()
    page = pdf.add_blank_page(612, 792)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
    )
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 14 Tf 50 700 Td (Synthetic project report) Tj ET")
    page[NameObject("/Contents")] = pdf._add_object(stream)
    pdf_data = BytesIO()
    pdf.write(pdf_data)
    return {
        "report.pdf": ("application/pdf", pdf_data.getvalue()),
        "notes.docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", doc_data.getvalue()),
        "budget.xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", sheet_data.getvalue()),
        "readme.txt": ("text/plain", "گزارش نمونه\nSynthetic project notes".encode()),
        "budget.csv": ("text/csv", b"Project,Budget\nDemo,250\n"),
        "sample.eml": ("message/rfc822", b"From: alex@example.test\nSubject: Demo\n\nSynthetic message.\n"),
    }


def messages(seed: int):
    rng = Random(seed)
    for index in range(300):
        thread = index % 40
        name, email = PEOPLE[thread % len(PEOPLE)]
        subject = f"بودجه ۱۴۰۵ — پروژه {thread}" if thread % 2 == 0 else f"Project update {thread}"
        body = "<p>سلام، گزارش بودجه آماده است.</p>" if thread % 2 == 0 else "<p>The synthetic report is ready.</p>"
        if index >= 40:
            subject = f"Re: {subject}"
            body += "<blockquote><p>Earlier synthetic message.</p></blockquote>"
        yield {
            "id": str(index),
            "folder": rng.choice(["inbox"] * 6 + ["sent", "drafts", "projects", "reports"]),
            "subject": subject,
            "body": body,
            "sender": {"name": name, "email": email},
            "received_at": EPOCH - timedelta(hours=index),
            "conversation": str(thread),
            "is_read": index % 3 != 0,
            "categories": ["Project"] if index % 3 else ["Follow-up"],
            "flag": "flag" if index % 11 == 0 else "clear",
            "to": [OWNER],
            "cc": [],
            "bcc": [],
            "rev": 1,
            "attachments": [f"{filename}" for filename in ATTACHMENTS] if index % 17 == 0 else [],
        }


ATTACHMENTS = attachments()
