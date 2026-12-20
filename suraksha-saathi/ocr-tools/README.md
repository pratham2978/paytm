# Screenshot checker

Run npm ci --prefix ocr-tools --ignore-scripts to restore dependencies. The local preview serves a fixed list of Tesseract.js assets, including English and Hindi trained data. Start the existing preview, API and Python service as described in ai/README.md. No additional service or credential is required.

The screenshot tab accepts PNG/JPEG files up to 8 MiB and 12 million pixels with no side longer than 8,192 pixels. It checks the file signature, dimensions and browser decode. It rescales, converts to grayscale, inverts dark backgrounds and increases contrast. jsQR reads at most one QR before preprocessing. Its bounding box is masked for OCR.

Tesseract runs in a browser worker. No screenshot is sent to the backend. The browser keeps a temporary preview URL until replacement, reset or leaving the checker. OCR text, detected payment IDs and decoded QR data are processed by the existing local services. URL checks may use RDAP for the registrable domain. The activity log receives only a generic description and verdict. Results, preview and OCR data are not written to local storage by this feature.

The OCR reading score is separate from spam and fraud assessments. The checker prompts review for weak text, uncertain payment claims, differing UPI addresses, failed checks and incomplete extraction. It uses a heuristic threshold of 65/100 and an edge-density check. Results below 20 without a QR are treated as unreadable. Receipt wording cannot authenticate payments, reconcile a bank statement or prove image tampering. The checker analyzes the first 4,096 characters and up to three UPI IDs. It may miss phone numbers outside common Indian mobile formats, stylized text or nonstandard layouts.

Run node test-screenshot.cjs for Chrome tests. These screenshots are generated in memory for testing and do not contain actual customer records. They are functional fixtures and do not establish OCR accuracy on real-world images.

## Payment proof forensics

When the OCR text suggests a payment, proof.js transcribes the available amount, recipient, status, date, time and references. These are unverified readings. Ambiguities, conflicting fields and QR discrepancies remain review prompts. The 12-digit check applies specifically to RRN and UPI reference labels, following [NPCI OC 107](https://www.npci.org.in/uploads/OC_107_Change_in_nomenclature_of_Retrieval_Reference_number_RRN_in_UPI_to_avoid_duplicates_7601a042b7.pdf). Generic transaction IDs have provider-dependent formats. Numeric dates use Indian day-first or ISO year-first conventions.

A local worker loads OpenCV and exifr only for payment claims. It measures contrast around rectangular contours and compares segmented text height and baseline within OCR lines. Numbered overlays map review regions back to the original image. A suspected manipulation prompt requires both a localized contrasting patch and an unusual text height or baseline in the same region. This is a heuristic. Legitimate highlighting, typography, compression, icons and OCR mistakes can trigger it, and subtle edits can escape detection. Missing fields and metadata do not establish manipulation. JPEG grid contrast is compared at eight-pixel intervals on native-resolution images only. No raw metadata or coordinates are retained outside the page.

A 512-comparison perceptual fingerprint uses horizontal and vertical brightness differences on a 17 by 17 grayscale reduction. The page remembers at most 50 fingerprints in memory, reports differences of at most five positions as possible repeats and clears history on reload. The same template can collide, and resizing, cropping or compression can defeat a match. A repeated proof is not a second confirmed transaction. No settlement lookup is performed.

[UniversalFakeDetect](https://github.com/WisconsinAIVision/UniversalFakeDetect) was reviewed but is not enabled. No calibrated evidence was available for this project's screenshots, language mix and messaging-app compression. [TextFake](https://arxiv.org/abs/2606.01050) studies the separate problem of text-rich image detection. The checker makes no AI attribution.

Run node test-proof.cjs for synthetic browser fixtures and parser checks. Fixtures are generated in memory, clearly labeled as tests, and do not represent bank-confirmed transactions. No genuine settlement ground truth was available.
