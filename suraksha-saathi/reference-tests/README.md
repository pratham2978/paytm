# Payment proof comparison

The left excerpts below contain only selected status words. Omitted words and spacing are redactions. The right excerpts show the controlled overlay. These are public instructional graphics and video frames, **not verified transactions**. No authorization to redistribute the original assets is assumed.

| Public source | Claim recognized (both) | Review regions before → after | Manipulation warning before → after |
|---|---|---|---|
| [Paytm SDK illustration](https://business.paytm.com/all-in-one-sdk) | Yes | 0 → 1 | No → No |
| [PhonePe UPI123Pay](https://www.phonepe.com/press/phonepe-launches-upi-payments-for-indias-feature-phone-users) | Yes | 0 → 1 | No → Yes |
| [PhonePe iPhone at 19.167 s](https://www.phonepe.com/how_to_pay/) | Yes | 1 → 2 | No → Yes |
| [PhonePe checkout at 38.726 s](https://www.phonepe.com/how_to_pay/) | Yes | 0 → 1 | No → No |
| [Google Pay developer response](https://developers.google.com/pay/india/api/web/getting-started) | Yes | 2 → 3 | No → No |

These five development examples include a developer response. All five are incomplete evidence.

![Paytm](pair-0.png)
![PhonePe feature phone](pair-1.png)
![PhonePe iPhone](pair-2.png)
![PhonePe checkout](pair-3.png)
![Google Pay developer test](pair-4.png)

## Development findings

The original 5/5 metric counted any intersection with the TEST box, even when the receipt panel did not run. The overlap test did not require corroborating evidence. The original parser recognized 2/5 formats and only the iPhone overlay had corroboration. The original severity was computed before visual analysis.

Updated recognition is 5/5 with no alerts on the public controls. The feature-phone and iPhone edits trigger warnings (2/5). Paytm and checkout show only a box. Google shows only a baseline shift. Two-word lines now require a box plus displaced top and bottom edges or a size and baseline mismatch. A correlated finding now raises Stop and verify. Metadata, missing fields, duplicates and single visual cues do not independently escalate. No settlement check is performed.

## Held-out synthetic test

The separate heldout.cjs suite ran after development. The subsequent public narrative regex adjustment does not apply to its Transfer completed layout. Each detection receives one encoded image. All edited images ran before any control. Only the scorer sees the target rectangle. The original image and hash history are never detector inputs.

- 12/12 claims recognized. Exact amounts 9/12. Three edited amounts were misread. One resized edit lost its reference.
- 4 true positives, 2 false negatives, 0 false positives, 6 true negatives. Precision 100%, recall 66.7%, control false-positive rate 0/6. One legitimate synthetic badge caused a review region without a warning.
- 4/6 edits localized at intersection-over-union ≥ 0.5 (0.96–0.98 rounded). Plain, JPEG, resized and dark edits were detected. Background and typography matched in the two missed replacements (badge and faded).
- Shared synthetic layout, few controls, zero verified genuine payments. Results cannot estimate real-world precision or false-positive rates. Public assets were used for development only.

    node reference-tests/heldout.cjs
    node reference-tests/metrics.cjs

## Reproduction

With the local preview running on 127.0.0.1 port 4173, Chrome and playwright-core installed, run from the project root:

    node --use-system-ca reference-tests/evaluate.cjs

See results.json for exact URLs, timestamps, SHA-256 pins, pixel rectangles [left, top, width, height], OCR confidence and paired counts. Changed source bytes stop evaluation. Only the fixed public media requests use the external network. Full images and OCR text are processed transiently. Only allowlisted excerpts and non-identifying metrics are written by the harness.

The harness exposes the existing preprocessing and OCR functions only inside the test browser. It processes full decoded frames as PNGs before excerpting, so original file metadata and JPEG container checks are outside this test. It runs the receipt parser and OpenCV independently even on missed claims. Alert counts apply the receipt gate and correlated-region condition from the UI. Network analysis, QR cross-checks and duplicate history are excluded. See baseline.json for the prior measurements.

