import os
from pathlib import Path

from cryptography.fernet import Fernet


def load_cipher(directory: Path, key: str | None) -> Fernet:
    if key is not None:
        return Fernet(key.encode())
    path = directory / "secret.key"
    try:
        descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        return Fernet(path.read_bytes().strip())
    value = Fernet.generate_key()
    with os.fdopen(descriptor, "wb") as stream:
        stream.write(value)
    return Fernet(value)
