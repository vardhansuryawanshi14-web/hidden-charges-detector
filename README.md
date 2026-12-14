# Hidden Charges Detector

Indian loan agreements and credit card terms often hide fees and the real interest cost in long fine print. This B.Sc. Computer Science research project extracts 12 fee fields from such documents using three methods (rule-based regex, plain LLM prompting and Retrieval-Augmented Generation) and compares their accuracy and hallucination rate. A website will let users upload a PDF and see every charge, its source page and a plain-language summary of what they will really pay.

**Status:** project skeleton. The pipeline, backend and frontend are not implemented yet, and there are no results yet.

## Folders

| Folder | Contents |
|---|---|
| `data/` | Source list, extracted text, synthetic documents and ground-truth labels. The bank PDFs are not committed; see `sources.csv` for their URLs. |
| `src/` | Research pipeline, shared with the backend |
| `results/` | Predictions, metrics and charts produced by running the code |
| `notebooks/` | Exploration only |
| `backend/` | FastAPI server |
| `frontend/` | React + Vite website |
| `paper/` | IEEE paper drafts and figures |

`cache/` holds saved LLM responses locally and is not committed.

## Author

Vardhan Suryawanshi
