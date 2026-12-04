import re

from bs4 import BeautifulSoup


def clean_html(html: str, *, include_quoted: bool = False) -> str:
    soup = BeautifulSoup(html, "lxml")
    selectors = "script, style, head, img, [hidden], [aria-hidden=true]"
    if not include_quoted:
        selectors += ", blockquote, .gmail_quote, .gmail_signature, #divRplyFwdMsg ~ *, #divRplyFwdMsg"
    for element in soup.select(selectors):
        element.decompose()
    for element in soup.select("[style]"):
        if re.search(r"display:\s*none|visibility:\s*hidden", str(element.get("style")), re.IGNORECASE):
            element.decompose()
    for link in soup.find_all("a", href=True):
        target = str(link["href"])
        if target.startswith(("https://", "http://", "mailto:")):
            link.replace_with(f"{link.get_text()} ({target})")
    for block in soup.find_all(["br", "p", "div", "li", "tr", "blockquote"]):
        block.append("\n")
    return clean_plain(soup.get_text(), include_quoted=include_quoted)


def clean_plain(text: str, *, include_quoted: bool = False) -> str:
    if not include_quoted:
        text = re.split(
            r"^\s*(?:On .+ wrote:|[- ]{2,}Original Message[- ]*|-- ?$|>.*)",
            text,
            maxsplit=1,
            flags=re.MULTILINE | re.IGNORECASE,
        )[0]
    lines = [" ".join(line.split()) for line in text.splitlines()]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
