"""Agent loop iteration guard (Phase 10 — Part 7)."""

MAX_TOOL_ITERATIONS = 4


class AgentIterationLimitError(Exception):
    """Raised when an agent loop exceeds MAX_TOOL_ITERATIONS."""


class AgentIterationGuard:
    def __init__(self, max_iterations: int = MAX_TOOL_ITERATIONS):
        self.max_iterations = max_iterations
        self.iterations = 0

    def consume(self) -> None:
        if self.iterations >= self.max_iterations:
            raise AgentIterationLimitError("Agent reached the maximum tool-call limit.")
        self.iterations += 1
