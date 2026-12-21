# Message risk policy

The English, Hindi and Hinglish patterns and thresholds are implementation choices. The cited agencies describe scam tactics and precautions. They have not validated these patterns or the model.

POST /api/scam/text accepts a JSON text field. Each finding includes its rule ID, severity, explanation, action, source URLs and raw evidence with zero-based UTF-16 offsets (end exclusive) relative to the trimmed text. Adjacent signals may be combined within 120 characters. Credential requests use a tighter 32-character window. The checker does not follow links or verify senders.

High findings take precedence and recommend pausing. Medium findings recommend independent verification. Without a matching fraud rule, likely spam prompts a separate spam review. Weak spam signals add no warning. Uncertain or unavailable ML stays inconclusive. No model score can suppress a rule or confirm fraud. The same module runs in the browser if the API is unreachable. Non-message demos retain their original simulation logic.

Rule | Severity | Rationale | Sources
--- | --- | --- | ---
SECRET_REQUEST | high | Someone is asking you to disclose a private code or password. | [RBI](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57244) · [NPCI](https://www.npci.org.in/fraud-awareness) · [CERT](https://www.cert-in.org.in/PDF/Sr_Citizen_Cyber_Security_booklet.pdf#page=6)
KYC_PRESSURE | high | KYC is paired with a threat, a link or a request for a secret. | [RBI](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57244)
TELECOM_IMPERSONATION | high | A telecom authority is invoked to threaten disconnection or allege misuse. | [DoT](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2016613&lang=2&reg=48)
IMPERSONATION | high | An apparent official or support agent is demanding money or private credentials. | [I4C](https://cybercrime.gov.in/pdf/Advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf) · [DoT](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2016613&lang=2&reg=48) · [RBI](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57244)
DIGITAL_ARREST | high | A criminal allegation or claimed arrest is paired with a demand or forced video contact. | [I4C](https://cybercrime.gov.in/pdf/Advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf)
CASHBACK_LURE | high | The offer of money is linked to a PIN or a request for a secret. | [NPCI](https://www.npci.org.in/fraud-awareness)
COLLECT_DECEPTION | high | A payment approval or scan is presented as a way to receive money. | [NPCI](https://www.npci.org.in/fraud-awareness)
ADVANCE_PAYMENT | high | A fee is requested before releasing promised funds. | [LOAN](https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf#page=16) · [TRADING](https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf#page=17)
COERCED_PAYMENT | high | A payment demand is tied to secrecy, a threat or a supposed safe account. | [NPCI](https://www.npci.org.in/fraud-awareness) · [I4C](https://cybercrime.gov.in/pdf/Advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf)
ACCOUNT_THREAT | high | An account restriction is used to push a verification demand. | [RBI](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57244) · [CERT](https://www.cert-in.org.in/PDF/Sr_Citizen_Cyber_Security_booklet.pdf#page=6)
PHISHING | high | A link is tied to private information or a threat. | [CERT](https://www.cert-in.org.in/PDF/Sr_Citizen_Cyber_Security_booklet.pdf#page=6) · [RBI](https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57244)
LINK_VERIFY | medium | A financial message directs you to a link whose destination cannot be verified from the wording. | [CERT](https://www.cert-in.org.in/PDF/Sr_Citizen_Cyber_Security_booklet.pdf#page=6)
INVESTMENT_PROMISE | high | An investment pitch promises unusually certain or multiplied returns. | [TRADING](https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf#page=17) · [NPCI](https://www.npci.org.in/fraud-awareness)
PAYMENT_PRESSURE | medium | An accelerated payment request adds a verification concern. | [NPCI](https://www.npci.org.in/fraud-awareness)
LINK_PRESSURE | medium | A pressured instruction directs you to a link. | [CERT](https://www.cert-in.org.in/PDF/Sr_Citizen_Cyber_Security_booklet.pdf#page=6)

Run `node test-rules.cjs` for authored regression cases and `node test-sms.cjs` with all three services running for integration checks. These examples are development tests, not a representative evaluation corpus. Quoted messages, unseen spellings, code switching, unrelated nearby sentences and genuine links can cause errors.
