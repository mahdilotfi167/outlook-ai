import html
import unicodedata

from bs4 import BeautifulSoup
from markdown_it import MarkdownIt


def draft_html(body: str, body_format: str) -> str:
    if body_format == "markdown":
        rendered = MarkdownIt("commonmark", {"html": False}).render(body)
    else:
        rendered = "".join(f"<p>{html.escape(part).replace(chr(10), '<br>')}</p>" for part in body.split("\n\n"))
    soup = BeautifulSoup(rendered, "lxml")
    for paragraph in soup.find_all(["p", "li", "h1", "h2", "h3", "h4", "h5", "h6"]):
        letters = [letter for letter in paragraph.get_text() if letter.isalpha()]
        if sum(unicodedata.bidirectional(letter) == "AL" for letter in letters) > len(letters) / 2:
            paragraph["dir"] = "rtl"
            paragraph["style"] = "text-align: right"
    return soup.body.decode_contents() if soup.body else ""
