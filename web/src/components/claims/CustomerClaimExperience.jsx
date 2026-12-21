import React, { useState } from "react";
import ClaimProgress from "./ClaimProgress";
import LanguageSelector from "./LanguageSelector";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  VoiceStatus,
} from "./ClaimExperienceStates";

export default function CustomerClaimExperience({
  claim,
  loading = false,
  error = null,
  onRetry,
  voiceState = "idle",
}) {
  const [language, setLanguage] = useState("en");

  if (loading) {
    return (
      <LoadingState
        message={
          language === "hi"
            ? "आपके क्लेम की जानकारी लोड हो रही है..."
            : "Loading your claim..."
        }
      />
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  if (!claim) {
    return (
      <EmptyState
        title={language === "hi" ? "कोई क्लेम उपलब्ध नहीं है" : "No claim available"}
        message={
          language === "hi"
            ? "आपके क्लेम की जानकारी यहाँ दिखाई देगी।"
            : "Your claim information will appear here."
        }
      />
    );
  }

  return (
    <div className="customer-claim-experience">
      <div className="customer-claim-toolbar">
        <LanguageSelector value={language} onChange={setLanguage} />
        <VoiceStatus state={voiceState} language={language} />
      </div>
      <ClaimProgress claim={claim} language={language} />
    </div>
  );
}
