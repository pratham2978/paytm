"""Policy document ingestion script for Paytm Saathi RAG.

Loads .txt and .pdf files from ../data/policy, chunks content, computes
384-dimensional embeddings via intfloat/multilingual-e5-small, and stores
them in public.policy_documents / public.policy_chunks.

Usage (requires DATABASE_URL or ADMIN_DATABASE_URL, NOT the read-only AI_DATABASE_URL):
    python scripts/ingest_policies.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.rag_service import chunk_text, embed_texts


def extract_text_from_file(path: Path) -> str:
    if path.suffix.lower() == ".txt":
        return path.read_text(encoding="utf-8", errors="ignore")
    if path.suffix.lower() == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        return "\n".join((page.extract_text() or "") for page in reader.pages)
    return ""


def main() -> None:
    db_url = os.getenv("DATABASE_URL") or os.getenv("ADMIN_DATABASE_URL")
    policy_dir = Path(__file__).resolve().parent.parent.parent / "data" / "policy"

    if not db_url:
        print("Error: DATABASE_URL is required to ingest policy chunks.")
        sys.exit(1)

    files = sorted(p for p in policy_dir.glob("*") if p.suffix.lower() in {".txt", ".pdf"})
    if not files:
        print(f"No .txt or .pdf policy files found in {policy_dir}")
        return

    import psycopg
    from pgvector.psycopg import register_vector

    with psycopg.connect(db_url) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            for file_path in files:
                text = extract_text_from_file(file_path)
                chunks = chunk_text(text)
                if not chunks:
                    print(f"Skipping empty file: {file_path.name}")
                    continue

                policy_code = file_path.stem.upper().replace(" ", "-")
                cur.execute(
                    """
                    INSERT INTO public.policy_documents (policy_code, title, language)
                    VALUES (%s, %s, 'en')
                    ON CONFLICT (policy_code) DO UPDATE SET title = EXCLUDED.title
                    RETURNING id
                    """,
                    (policy_code, file_path.stem.replace("_", " ").title()),
                )
                policy_doc_id = cur.fetchone()[0]

                vectors = embed_texts(chunks, prefix="passage: ")
                for idx, (content, vec) in enumerate(zip(chunks, vectors)):
                    cur.execute(
                        """
                        INSERT INTO public.policy_chunks (policy_document_id, chunk_index, content, token_count, embedding)
                        VALUES (%s, %s, %s, %s, %s::vector(384))
                        ON CONFLICT (policy_document_id, chunk_index) DO UPDATE
                           SET content = EXCLUDED.content,
                               token_count = EXCLUDED.token_count,
                               embedding = EXCLUDED.embedding
                        """,
                        (policy_doc_id, idx, content, len(content.split()), vec),
                    )
                print(f"Ingested {len(chunks)} chunks from {file_path.name} ({policy_code})")
        conn.commit()


if __name__ == "__main__":
    main()
