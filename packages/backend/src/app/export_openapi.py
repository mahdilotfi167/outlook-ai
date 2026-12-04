import argparse
import json
from pathlib import Path

from app.main import create_app


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "output", nargs="?", type=Path, default=Path(__file__).resolve().parents[4] / "docs/contracts/openapi.json"
    )
    output = parser.parse_args().output
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(create_app().openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
