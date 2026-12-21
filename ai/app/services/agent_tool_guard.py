"""Agent tool allow-list & argument guard (Phase 10 — Part 7).

Defense-in-depth layer before Node.js executes a tool.
Does NOT replace Node.js authentication or claim-ownership authorization.
"""

from __future__ import annotations

from dataclasses import dataclass

ALLOWED_TOOLS = {
    "get_claim_status",
    "get_missing_documents",
    "get_photo_result",
    "search_policy",
    "create_escalation",
}

REQUIRED_ARGUMENTS = {
    "get_claim_status": {"claim_id"},
    "get_missing_documents": {"claim_id"},
    "get_photo_result": {"claim_id"},
    "search_policy": {"query"},
    "create_escalation": {"claim_id", "reason"},
}


@dataclass
class ToolValidation:
    allowed: bool
    tool_name: str
    arguments: dict
    reason: str


def validate_tool_call(
    tool_name: str,
    arguments: dict,
    authenticated_claim_id: str | None = None,
) -> ToolValidation:
    if tool_name not in ALLOWED_TOOLS:
        return ToolValidation(False, tool_name, {}, f"Tool '{tool_name}' is not permitted.")

    if not isinstance(arguments, dict):
        return ToolValidation(False, tool_name, {}, "Tool arguments must be a dictionary.")

    required = REQUIRED_ARGUMENTS.get(tool_name, set())
    missing = [k for k in required if not arguments.get(k)]
    if missing:
        return ToolValidation(False, tool_name, arguments, f"Missing required arguments: {', '.join(sorted(missing))}.")

    if authenticated_claim_id and "claim_id" in arguments:
        if str(arguments["claim_id"]) != str(authenticated_claim_id):
            return ToolValidation(
                False,
                tool_name,
                {},
                "Requested claim_id does not match the authenticated claim context.",
            )

    return ToolValidation(True, tool_name, dict(arguments), "OK")
