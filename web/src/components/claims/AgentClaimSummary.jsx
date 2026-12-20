import React from "react";
import "./claim-experience.css";

const PRIORITY_LABELS = {
  HUMAN_REVIEW: "Requires human review",
  DOCUMENT_PENDING: "Documents pending",
  VERIFICATION: "Verification",
  SURVEY: "Survey",
  SUBMITTED: "New submission",
  UNDER_REVIEW: "Under review",
  CLOSED: "Closed",
};

export default function AgentClaimSummary({
  claims = [],
  loading = false,
  error = null,
  onOpenClaim,
  onRetry,
}) {
  if (loading) return <p role="status">Loading claims...</p>;

  if (error) {
    return (
      <div role="alert">
        <p className="error-text">{error}</p>
        {onRetry && (
          <button type="button" className="secondary-btn" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!claims.length) return <p className="muted">No claims currently assigned.</p>;

  return (
    <section className="claim-panel">
      <h2 style={{ marginTop: 0 }}>Claims requiring attention</h2>
      <div className="agent-claim-list">
        {claims.map((claim) => {
          const ref = claim.claim_number || claim.claim_id || claim.id;
          return (
            <article className="agent-claim-row" key={claim.id || ref}>
              <div>
                <strong className="mono">{ref}</strong>
                <p>{PRIORITY_LABELS[claim.status] || "Status unavailable"}</p>
                {claim.updated_at && (
                  <small>
                    Updated: {new Date(claim.updated_at).toLocaleString()}
                  </small>
                )}
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => onOpenClaim?.(claim.id || ref)}
                disabled={!onOpenClaim}
              >
                Review
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
