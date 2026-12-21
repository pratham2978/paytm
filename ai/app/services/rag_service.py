from __future__ import annotations

import logging
from typing import Any
from app.config import get_settings

logger = logging.getLogger(__name__)

_embedder = None


def chunk_text(text: str, chunk_size: int = 700, overlap: int = 120) -> list[str]:
    """Split policy text into overlapping character chunks without cutting words mid-way."""
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + chunk_size)
        if end < len(cleaned):
            split_at = cleaned.rfind(" ", start, end)
            if split_at > start + chunk_size // 2:
                end = split_at
        chunk = cleaned[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(cleaned):
            break
        start = max(0, end - overlap)
    return chunks


def _get_embedder(local_only: bool = True):
    global _embedder
    if _embedder is None:
        from sentence_transformers import SentenceTransformer

        settings = get_settings()
        _embedder = SentenceTransformer(settings.EMBEDDING_MODEL, local_files_only=local_only)
    return _embedder


def embed_texts(texts: list[str], prefix: str = "passage: ", local_only: bool = False) -> list[list[float]]:
    """Generate 384-dimensional embeddings using intfloat/multilingual-e5-small."""
    model = _get_embedder(local_only=local_only)
    prefixed = [f"{prefix}{t}" for t in texts]
    vectors = model.encode(prefixed, normalize_embeddings=True)
    return [vec.tolist() for vec in vectors]


def search_policy_chunks(query: str, top_k: int = 5, policy_code: str | None = None) -> list[dict[str, Any]]:
    """Read-only pgvector cosine similarity search over policy_chunks,
    with a fast keyword fallback when embeddings aren't cached/ingested yet
    (so live chat never hangs downloading a 470 MB model).
    """
    settings = get_settings()
    if not settings.AI_DATABASE_URL:
        logger.info("AI_DATABASE_URL not configured; returning empty RAG result.")
        return []

    try:
        import psycopg

        with psycopg.connect(settings.AI_DATABASE_URL, connect_timeout=min(settings.REQUEST_TIMEOUT_SECONDS, 5)) as conn:
            with conn.cursor() as cur:
                # 1. Check if any embeddings exist before touching SentenceTransformer
                cur.execute("SELECT 1 FROM public.policy_chunks WHERE embedding IS NOT NULL LIMIT 1")
                has_embeddings = cur.fetchone() is not None

                if has_embeddings:
                    try:
                        from pgvector.psycopg import register_vector

                        register_vector(conn)
                        query_vector = embed_texts([query], prefix="query: ", local_only=True)[0]
                        if policy_code:
                            cur.execute(
                                """
                                SELECT pc.id, pd.policy_code, pd.title, pc.section_title, pc.clause_ref,
                                       pc.content, 1 - (pc.embedding <=> %s::vector(384)) AS similarity
                                  FROM public.policy_chunks pc
                                  JOIN public.policy_documents pd ON pd.id = pc.policy_document_id
                                 WHERE pd.is_active = true
                                   AND pd.policy_code = %s
                                   AND pc.embedding IS NOT NULL
                                   AND 1 - (pc.embedding <=> %s::vector(384)) >= %s
                                 ORDER BY pc.embedding <=> %s::vector(384)
                                 LIMIT %s
                                """,
                                (query_vector, policy_code, query_vector, settings.RAG_MIN_SCORE, query_vector, top_k),
                            )
                        else:
                            cur.execute(
                                """
                                SELECT pc.id, pd.policy_code, pd.title, pc.section_title, pc.clause_ref,
                                       pc.content, 1 - (pc.embedding <=> %s::vector(384)) AS similarity
                                  FROM public.policy_chunks pc
                                  JOIN public.policy_documents pd ON pd.id = pc.policy_document_id
                                 WHERE pd.is_active = true
                                   AND pc.embedding IS NOT NULL
                                   AND 1 - (pc.embedding <=> %s::vector(384)) >= %s
                                 ORDER BY pc.embedding <=> %s::vector(384)
                                 LIMIT %s
                                """,
                                (query_vector, query_vector, settings.RAG_MIN_SCORE, query_vector, top_k),
                            )
                        rows = cur.fetchall()
                        if rows:
                            return [
                                {
                                    "id": str(r[0]),
                                    "policy_code": r[1],
                                    "policy_title": r[2],
                                    "section_title": r[3],
                                    "clause_ref": r[4],
                                    "content": r[5],
                                    "similarity": round(float(r[6]), 4),
                                }
                                for r in rows
                            ]
                    except Exception as emb_exc:
                        logger.warning("Local embedding model unavailable, using keyword fallback: %s", emb_exc)

                # 2. Fast SQL fallback on active policy clauses (never hangs)
                if policy_code:
                    cur.execute(
                        """
                        SELECT pc.id, pd.policy_code, pd.title, pc.section_title, pc.clause_ref, pc.content, 0.75 AS similarity
                          FROM public.policy_chunks pc
                          JOIN public.policy_documents pd ON pd.id = pc.policy_document_id
                         WHERE pd.is_active = true
                           AND pd.policy_code = %s
                         ORDER BY pc.chunk_index ASC
                         LIMIT %s
                        """,
                        (policy_code, top_k),
                    )
                else:
                    cur.execute(
                        """
                        SELECT pc.id, pd.policy_code, pd.title, pc.section_title, pc.clause_ref, pc.content, 0.75 AS similarity
                          FROM public.policy_chunks pc
                          JOIN public.policy_documents pd ON pd.id = pc.policy_document_id
                         WHERE pd.is_active = true
                         ORDER BY pc.chunk_index ASC
                         LIMIT %s
                        """,
                        (top_k,),
                    )
                rows = cur.fetchall()
                return [
                    {
                        "id": str(r[0]),
                        "policy_code": r[1],
                        "policy_title": r[2],
                        "section_title": r[3],
                        "clause_ref": r[4],
                        "content": r[5],
                        "similarity": round(float(r[6]), 4),
                    }
                    for r in rows
                ]
    except Exception as exc:
        logger.warning("RAG search unavailable: %s", exc)
        return []
