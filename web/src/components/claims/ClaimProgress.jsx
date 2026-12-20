import React from "react";
import "./claim-experience.css";

const STEPS = [
  {
    id: "SUBMITTED",
    en: "Claim submitted",
    hi: "क्लेम जमा हुआ",
    description: "Your claim has been received.",
    descriptionHi: "आपका क्लेम प्राप्त हो गया है।",
  },
  {
    id: "DOCUMENT_PENDING",
    en: "Documents pending",
    hi: "दस्तावेज़ बाकी हैं",
    description: "Additional documents may be required.",
    descriptionHi: "कुछ अतिरिक्त दस्तावेज़ों की आवश्यकता हो सकती है।",
  },
  {
    id: "SURVEY",
    en: "Vehicle survey",
    hi: "वाहन सर्वेक्षण",
    description: "Your vehicle details are being assessed.",
    descriptionHi: "आपके वाहन का आकलन किया जा रहा है।",
  },
  {
    id: "VERIFICATION",
    en: "Verification",
    hi: "सत्यापन",
    description: "Your submitted information is being verified.",
    descriptionHi: "आपकी जानकारी का सत्यापन हो रहा है।",
  },
  {
    id: "HUMAN_REVIEW",
    en: "Human review",
    hi: "मानवीय समीक्षा",
    description: "A claims specialist is reviewing your case.",
    descriptionHi: "एक क्लेम विशेषज्ञ आपके मामले की समीक्षा कर रहे हैं।",
  },
  {
    id: "UNDER_REVIEW",
    en: "Under review",
    hi: "समीक्षाधीन",
    description: "Your claim is under assessment.",
    descriptionHi: "आपके क्लेम का आकलन चल रहा है।",
  },
  {
    id: "CLOSED",
    en: "Claim closed",
    hi: "क्लेम बंद",
    description: "The claim workflow has been closed.",
    descriptionHi: "क्लेम प्रक्रिया बंद कर दी गई है।",
  },
];

const TERMINAL_OR_SPECIAL = {
  DOCUMENT_PENDING: "warning",
  HUMAN_REVIEW: "review",
  CLOSED: "complete",
};

export default function ClaimProgress({ claim, language = "en" }) {
  if (!claim) {
    return (
      <section className="claim-panel">
        <p className="muted">Claim information is unavailable.</p>
      </section>
    );
  }

  const currentIndex = STEPS.findIndex((step) => step.id === claim.status);
  const isHindi = language === "hi";
  const isKnownStatus = currentIndex !== -1;
  const currentStep = isKnownStatus ? STEPS[currentIndex] : null;
  const refLabel = claim.claim_number || claim.claim_id || "Claim";

  return (
    <section className="claim-panel">
      <div className="claim-panel-header">
        <div>
          <p className="claim-eyebrow">
            {isHindi ? "क्लेम की स्थिति" : "CLAIM STATUS"}
          </p>
          <h2>{isHindi ? "आपके क्लेम की प्रगति" : "Your claim progress"}</h2>
        </div>
        <span className="claim-reference">{refLabel}</span>
      </div>

      {!isKnownStatus ? (
        <div className="claim-alert claim-alert-warning">
          {isHindi
            ? "क्लेम की स्थिति अभी उपलब्ध नहीं है। सहायता के लिए संपर्क करें।"
            : "The current claim status is unavailable. Please contact support."}
        </div>
      ) : (
        <>
          <div className="claim-current-status">
            <span
              className={`claim-status-dot ${TERMINAL_OR_SPECIAL[claim.status] || ""}`}
            />
            <div>
              <strong>{isHindi ? currentStep.hi : currentStep.en}</strong>
              <p>
                {isHindi ? currentStep.descriptionHi : currentStep.description}
              </p>
            </div>
          </div>

          <ol className="claim-timeline">
            {STEPS.map((step, index) => {
              const completed =
                index < currentIndex || claim.status === "CLOSED";
              const active = index === currentIndex;

              return (
                <li
                  key={step.id}
                  className={[
                    "claim-timeline-item",
                    completed ? "is-complete" : "",
                    active ? "is-active" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className="claim-timeline-marker">
                    {completed ? "✓" : index + 1}
                  </span>
                  <div className="claim-timeline-content">
                    <strong>{isHindi ? step.hi : step.en}</strong>
                    <p>{isHindi ? step.descriptionHi : step.description}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {claim.updated_at && (
        <p className="claim-last-updated">
          {isHindi ? "अंतिम अपडेट: " : "Last updated: "}
          {new Date(claim.updated_at).toLocaleString(
            isHindi ? "hi-IN" : "en-IN"
          )}
        </p>
      )}
    </section>
  );
}
