"""Extract page-wise text from every real bank PDF.

For each PDF in data/raw_real/ this writes data/raw_real_text/<name>.json:
    {"file_name": ..., "page_count": N, "low_text_pages": [...],
     "pages": [{"page": 1, "text": "...", "chars": 1234}, ...]}
Page numbers start at 1, matching what a reader sees in a PDF viewer.
A page with very little text is probably a scanned image (needs OCR), so it
is listed in low_text_pages and the whole document is flagged in the summary.

Run:  python -m src.extract_text
"""
import json
from pathlib import Path

import pymupdf

from src.config import LOW_TEXT_CHARS, RAW_REAL_DIR, RAW_REAL_TEXT_DIR


def extract_pdf(pdf_path: Path | None = None, data: bytes | None = None) -> dict:
    """Return one document's text, page by page, from a file path or from PDF bytes (website upload)."""
    with (pymupdf.open(pdf_path) if data is None else pymupdf.open(stream=data, filetype="pdf")) as doc:
        pages = []
        for number, page in enumerate(doc, start=1):
            text = page.get_text("text", sort=True)  # sort=True keeps reading order (top-left to bottom-right)
            pages.append({"page": number, "text": text, "chars": len(text.strip())})
    return {
        "file_name": pdf_path.name if pdf_path else "upload.pdf",
        "page_count": len(pages),
        "low_text_pages": [p["page"] for p in pages if p["chars"] < LOW_TEXT_CHARS],
        "pages": pages,
    }


def main() -> None:
    RAW_REAL_TEXT_DIR.mkdir(parents=True, exist_ok=True)
    pdfs = sorted(RAW_REAL_DIR.glob("*.pdf"))
    print(f"{'file':<40}{'pages':>6}{'chars':>9}  flag")
    total_chars = 0
    for pdf_path in pdfs:
        doc = extract_pdf(pdf_path)
        out = RAW_REAL_TEXT_DIR / f"{pdf_path.stem}.json"
        out.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")

        chars = sum(p["chars"] for p in doc["pages"])
        total_chars += chars
        low = doc["low_text_pages"]
        if low and len(low) == doc["page_count"]:
            flag = "SCANNED? no text on any page"
        elif low:
            flag = f"low-text pages: {low}"
        else:
            flag = ""
        print(f"{pdf_path.name:<40}{doc['page_count']:>6}{chars:>9}  {flag}")
    print(f"\n{len(pdfs)} PDFs, {total_chars} characters -> {RAW_REAL_TEXT_DIR}")


if __name__ == "__main__":
    main()
