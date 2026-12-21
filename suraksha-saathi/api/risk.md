# Unified risk assessment

POST /api/risk/analyze with application/json on the local preview or Node API. Node callers can reuse assess from risk.cjs. Keep the knowledge worker on loopback. The browser builds the summary in guidance.js after the underlying check completes. The route accepts previously computed detector results, not raw screenshots, files or URLs for scanning.

    {"kind":"intercept","language":"hg","text":"Share your bank OTP now","signals":[]}

Kinds are text, url, qr, payee, screenshot, intercept and recovery. Languages are en, hi and hg. Text is bounded to 4096 characters. Up to 80 signals have source (ml, rules, url, qr, payee, ocr, proof, engine), uppercase id and level (high, review, info, unknown). These client observations are advisory and cannot be used as trusted attestation, authorization or verification. Reuse the original checker outputs for detailed evidence. Only the message rule check is rerun on the server. Recovery and intercept are API entry points only.

## Policy and boundaries

The response carries risk, signals, rule evidence offsets, localized explanation and actions, uncertainty codes, reviewed citations and semantic status. High-severity findings, listed URLs and correlated edit flags take precedence. Review signals, likely spam alone or a validated semantic concern warrant review. Otherwise the outcome is inconclusive. High means pause to verify, never confirmed fraud. No numeric fraud probability. An unavailable check cannot establish safety. The standalone checker verdicts remain visible and unchanged.

Up to two local retrieval requests run concurrently with an 1800 ms deadline. The worker response is checked against the reviewed catalog. An outage skips AI. Empty retrieval may still allow a semantic assessment without citations. The external adapter reads GROQ_API_KEY from process environment or ignored api/.env or ai/.env on Node startup. No credentials are read from setup notes or forwarded to the UI. Restart the API after provisioning. Only enable external processing for data authorized to leave the device. Message and OCR text are truncated and common identifiers masked, but redaction cannot ensure anonymity. No image bytes, decoded payment addresses as dedicated fields, or raw link-check payloads are required. No application-level storage of prompts or responses.

The adapter uses the fixed Groq chat completions endpoint with openai/gpt-oss-20b, strict JSON schema, 600 maximum completion tokens, a 5500 ms timeout, three concurrent requests and no retries. See https://console.groq.com/docs/structured-outputs. Input passages are untrusted JSON. No tools or generated markup. An injection screen is best effort. The model selects an intent, possible role, exact evidence quote and optional retrieved ID. Validation checks the quote, ID membership and topic compatibility. The API supplies official URLs exclusively from the catalog. The app renders text nodes and predefined localized explanations, never unrestricted model prose. Quotes remain untrusted. Neither prompt filtering nor a matching quote proves semantic correctness.

## Verification

Run node test-risk.cjs for policy and simulated Groq cases. Run node test-risk.cjs --live for the local endpoint with synthetic prompts. With a configured provider this can consume API tokens. Run node knowledge/test-ui.cjs for component checks and message/payee form submissions. See risk-results.json for the earlier fallback-only run. Latency covers the orchestration request including retrieval, excluding prior detector execution. Use node api/test-live.cjs for four synthetic live probes. The adapter resolves E evidence references and C citation references separately before checking quotes and source topics. The final live run validated English, Hindi and Hinglish credential requests plus voucher payment pressure. The voucher case had no matching advisory. Live results can vary.


## Reliability and diagnostics

The server writes one JSON event to stdout per request. SAATHI_AUDIT=1 also appends events to the ignored api/requests.log file. Disable this option outside the local audit or manage log retention separately. The event contains a random request identifier, timestamp, allowlisted route, response code and elapsed milliseconds. Risk assessments include controlled status codes, failure categories, model attempts and reported tokens. No request bodies, query parameters, response content, headers or provider error messages are recorded. Timestamps and risk labels remain sensitive operational metadata.

Output is restricted to enumerated evidence IDs and validated against exact sanitized input spans. Citation IDs must exist and match the selected intent. One correction attempt is permitted for malformed JSON, shape, enum, incompatible intent/topic, recovery request and ordinary-output consistency failures. Both attempts share the 5.5 second deadline. Corrections do not echo rejected output. Unknown evidence and fabricated citation indexes, blocked instructions, provider errors and timeouts fail closed to local assessment. A provider rate limit does not trigger a production retry.

Run node test-reliability-local.cjs for the injected list and retry tests. The list uses 120 reserved .test names per https://www.iana.org/domains/root/db/test and exercises the production parser and exact-host comparison. No fixture is published or queried over the network. It does not demonstrate live feed coverage.

Run node test-reliability.cjs for 30 synthetic live assessment requests. The --resume option reruns only cases without a token-bearing result. Run node report-reliability.cjs to summarize the results and check the local audit log. Acceptance measures schema and evidence validation, not classification accuracy. The prior audit used different cases and did not retain rejected payloads.
