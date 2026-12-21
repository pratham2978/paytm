import React from "react";
import "./claim-experience.css";

export function LoadingState({ message = "Loading..." }) {
  return (
    <div className="experience-state" role="status">
      <span className="experience-spinner" />
      <p>{message}</p>
    </div>
  );
}

export function ErrorState({ message = "Something went wrong.", onRetry }) {
  return (
    <div className="experience-state experience-error" role="alert">
      <h3>Unable to load information</h3>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="experience-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title = "No claims found",
  message = "Your claims will appear here.",
}) {
  return (
    <div className="experience-state">
      <h3>{title}</h3>
      <p>{message}</p>
    </div>
  );
}

export function SuccessState({
  title = "Completed",
  message = "Your action was completed successfully.",
}) {
  return (
    <div className="experience-state experience-success" role="status">
      <h3>{title}</h3>
      <p>{message}</p>
    </div>
  );
}

export function VoiceStatus({ state = "idle", language = "en" }) {
  const messages = {
    idle: { en: "Voice assistant ready", hi: "वॉइस असिस्टेंट तैयार है" },
    recording: { en: "Listening...", hi: "सुन रहा है..." },
    processing: {
      en: "Processing your speech...",
      hi: "आपकी आवाज़ समझी जा रही है...",
    },
    speaking: { en: "Assistant is speaking...", hi: "असिस्टेंट बोल रहा है..." },
    error: { en: "Voice service unavailable", hi: "वॉइस सेवा उपलब्ध नहीं है" },
  };
  const current = messages[state] || messages.idle;

  return (
    <div
      className={`voice-status voice-${state}`}
      role="status"
      aria-live="polite"
    >
      <span className="voice-status-indicator" />
      <span>{current[language] || current.en}</span>
    </div>
  );
}
