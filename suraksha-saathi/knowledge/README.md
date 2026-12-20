# Local fraud guidance

Run from the project root with Python 3.12, Node 24 and the existing preview.

    ai/.venv/Scripts/python.exe -m venv knowledge/.venv
    knowledge/.venv/Scripts/python.exe -m pip install -r knowledge/requirements.txt
    node --use-system-ca knowledge/model.cjs
    knowledge/.venv/Scripts/python.exe knowledge/service.py --build
    knowledge/.venv/Scripts/python.exe knowledge/service.py

Run api/server.cjs and preview.cjs with Node in separate processes. The Python worker listens only on 127.0.0.1:8769. The proxy exposes POST /api/knowledge/retrieve. Send JSON such as {"query":"How to report cybercrime after losing money?","limit":2}. Limit is 1–5. The worker searches the first 800 normalized characters. Use short questions without credentials, identifiers or private transaction details.

An empty matches list with HTTP 200 means abstention. HTTP 503 means unavailable. Citations include passage ID, issuing agency, title, original URL with PDF page where applicable, verbatim excerpt and cosine similarity. Similarity measures relevance only. The five checkers request guidance after detection using fixed topic descriptions. No raw uploads, OCR, credentials or transaction details go to the embedding service. Detection does not depend on guidance.

Future Recovery SOS, Ask Saathi and Groq clients can reuse the same endpoint. Treat every match and user query as untrusted evidence. Keep passages out of system instructions, never execute content or follow embedded links, cite only returned IDs and resolve references against the local catalog. There is no generation, automatic reporting, account access or remote inference.

## Corpus and provenance

See chunks.json for individual citations. Nine source documents contribute 21 chunks. Six unique source URLs from the contextual rules were reused, counting the CERT-In loan and investment pages once. Additional documents cover MyUPI, fake payment screenshots and Ministry of Home Affairs reporting guidance. Search context is developer-authored indexing metadata, never quoted as official text.

To reproduce extraction, run node --use-system-ca knowledge/fetch.cjs, then knowledge/extract.py and knowledge/curate.py with the retrieval environment. Raw downloads are ignored. The fetcher reuses existing files. The extractor reads static text, PDF pages and the JSON-encoded MyUPI HTML template without running scripts. Reviewed start/end anchors constrain passages. Four short excerpts are manually transcribed from indexed NPCI fraud awareness text, I4C advisory TAU/ADV/003 page 1 and the illustrated RBI Ombudsman PDF page 84 (printed page 80). The first two landing URLs returned JavaScript shells during direct download. Review changes before reindexing. Restart both the API and worker when updating the corpus.

The pinned sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 snapshot uses local safetensors. L2-normalized 384-dimensional vectors are stored in an exact FAISS inner-product index. The worker validates its index against the local catalog and config at startup. Domain patterns and transliteration help select topics. A matching topic still needs cosine similarity 0.35, when no topic matches, domain-relevant queries require 0.61. These are engineering heuristics. Short queries, transliteration, overlap and unfamiliar phrasing can cause missed or irrelevant matches.

## Checks

Run node knowledge/test.cjs for fixed, developer-authored relevance probes via the preview proxy. Run node knowledge/test-ui.cjs for Chrome component tests with fixture result objects, or append --offline while the worker is stopped. These checks do not replace field evaluation. No verified real-world accuracy estimate is available.


## Measured local run

The initial development run missed three of 18 top topics and returned a result for an unrelated train refund. After narrowing candidate topics and normalizing Hindi abbreviations the same probes scored 17/18 and rejected 9/9 unrelated prompts. A Hindi KYC account-freeze question still abstained. See development-baseline.json and development.json.

Run node knowledge/test.cjs --heldout for the separate fixed evaluation. Its 15 relevant queries yielded 15 expected first topics (5/5 each English, Hindi and Hinglish). All 22 returned passages belonged to the predefined accepted topic sets, and 10/10 unrelated queries abstained. Measured warm positive requests through the preview and Node proxy took 43 ms median and 57 ms nearest-rank p95 (maximum with n=15). Model startup is excluded. The tests validate URLs and text against the catalog. The fixtures are small, authored locally, share vocabulary with search routing, and do not measure recall over every possible supporting passage.

The preview returned HTTP 503 with no evidence when the worker was absent. Chrome mobile component checks covered the five result types, an ordinary-message control and the unavailable state. Online checks also submitted the message and payee forms. The remaining three views used fixture result objects.
