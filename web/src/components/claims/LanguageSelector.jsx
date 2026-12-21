import React from "react";
import "./claim-experience.css";

export default function LanguageSelector({ value = "en", onChange }) {
  return (
    <div className="language-selector">
      <button
        type="button"
        className={value === "en" ? "selected" : ""}
        onClick={() => onChange?.("en")}
        aria-pressed={value === "en"}
      >
        English
      </button>
      <button
        type="button"
        className={value === "hi" ? "selected" : ""}
        onClick={() => onChange?.("hi")}
        aria-pressed={value === "hi"}
      >
        हिंदी
      </button>
      <button
        type="button"
        className={value === "mr" ? "selected" : ""}
        onClick={() => onChange?.("mr")}
        aria-pressed={value === "mr"}
      >
        मराठी
      </button>
    </div>
  );
}
