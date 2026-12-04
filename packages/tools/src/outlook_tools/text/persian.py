_VARIANTS = str.maketrans("يك١٢٣٤٥٦٧٨٩٠۱۲۳۴۵۶۷۸۹۰", "یک12345678901234567890")


def normalize(text: str) -> str:
    return text.translate(_VARIANTS)


def variants(query: str) -> tuple[str, ...]:
    return tuple(dict.fromkeys((query.strip(), normalize(query).strip())))
