# Know Your Payee

POST /api/payee/check accepts JSON with id plus optional claimedName, message, qrPayload and expectReceive. The preview proxies only to the local Node API. No remote VPA lookup, payment, database operation or provider simulation occurs.

## Access decision

- [NPCI OC 101A](https://www.npci.org.in/uploads/UPI_OC_No_101_A_FY_2025_26_Strengthening_beneficiary_name_verification_and_display_during_UPI_transactions_eb7bd7ed72.pdf) describes banking names supplied through Validate Address for UPI members. It does not grant public access. QR and user-entered names serve only as comparison inputs.
- [Paytm Payouts](https://business.paytm.com/blog/paytm-payouts-quickest-bulk-payout-solution/) describes VPA validation. [Merchant API access](https://business.paytm.com/blog/how-to-generate-api-key-for-payment-gateway-integration-offline-merchants/) requires onboarding. Gateway keys alone would not establish permission to resolve names.
- [Decentro VerifyPay](https://docs.decentro.tech/docs/user-verification) validates VPAs with a verification payout. It is unsuitable as a silent lookup and no payout was attempted.
- Local project and runtime configuration contained no matching provider credential set. No provider calls were attempted. On supported input the response uses verification=unavailable and accountHolder=null. On unsupported input the verification and risk checks are skipped. A local API failure produces an error instead of a risk result.

## Format and handle coverage

[Paytm format guidance](https://paytm.com/support/upi/upi-id-format-rules-valid-structure) notes provider-dependent punctuation. The local subset accepts ASCII alphanumeric segments separated by single dots, underscores or hyphens, then @ and a 2–64 character alphanumeric suffix starting with a letter. The whole ID is capped at 255 characters. This is an input screen only.

- [Paytm terms](https://paytm.com/company/upi-terms-and-conditions) and [migration information](https://paytm.com/support/investor-relations/paytm-services-update-2026) cover ptyes, ptaxis, ptsbi, pthdfc and historical paytm.
- [Google Pay](https://support.google.com/pay/india/answer/10331134?hl=en-GB) lists oksbi, okaxis, okicici and okhdfcbank.
- [PhonePe](https://www.phonepe.com/press/phonepe-partners-with-icici-bank-on-upi-multi-bank/) identifies ibl and ybl.

The list is static and incomplete. Recognition does not identify a linked bank, prove registration or imply trust. Unknown handles alone do not raise risk.

## Policy and checks

Local heuristics flag selected brand lookalikes, support wording, missing or conflicting brand cues, and different expected and QR names for review. Legal and trading names can legitimately differ. A conflicting QR destination or request to pay to receive funds raises a high warning. QR flags and [contextual rules](rules.md) contribute their own severity. The highest severity wins. Only supplied payment text and QR transaction notes go to the local spam classifier. Spam cannot establish identity or fraud.

Run node test-payee.cjs with the preview, API and ML service running. All IDs and claims in the tests are example strings. No provider or account is queried.
