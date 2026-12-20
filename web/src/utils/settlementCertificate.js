export function downloadSettlementCertificate(claim) {
  if (!claim) return;
  const approvedAmount = Number(claim.estimated_amount || 15000).toLocaleString("en-IN");
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Paytm Saathi Settlement Certificate - ${claim.claim_number}</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f3f8ff; color: #0b2249; padding: 32px; }
    .cert { max-width: 680px; margin: 0 auto; background: #fff; border: 2px solid #00baf2; border-radius: 20px; padding: 32px; }
    .hdr { background: linear-gradient(125deg, #002970, #00baf2); color: #fff; padding: 20px 24px; border-radius: 14px; margin-bottom: 24px; }
    .row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e6f0ff; font-size: 14px; }
    .amt { font-size: 24px; font-weight: 800; color: #0077d4; }
    .note { margin-top: 20px; font-size: 12px; color: #526b94; background: #f5f9ff; padding: 12px; border-radius: 10px; }
  </style>
</head>
<body>
  <div class="cert">
    <div class="hdr">
      <div style="font-size:12px;letter-spacing:1px;opacity:.9;">PAYTM SAATHI CLAIMS · DEMO SETTLEMENT CERTIFICATE</div>
      <h1 style="margin:6px 0 0;font-size:24px;">Claim Approved &amp; Settled (Demo)</h1>
    </div>
    <div class="row"><span>Claim Number</span><strong>${claim.claim_number}</strong></div>
    <div class="row"><span>Vehicle Registration</span><strong>${claim.vehicle_number}</strong></div>
    <div class="row"><span>Policy Number</span><strong>${claim.policy_number || "MOTOR-COMP-2026"}</strong></div>
    <div class="row"><span>Final Status</span><strong>${claim.status} (Human Approved)</strong></div>
    <div class="row"><span>Paytm UPI Destination</span><strong>aarav.sharma@paytm (Verified Demo)</strong></div>
    <div class="row"><span>Approved Settlement Amount (Demo)</span><span class="amt">₹${approvedAmount}</span></div>
    <div class="note">
      <strong>Trust &amp; Audit Note:</strong> Approved by a human claims specialist and recorded in the tamper-evident SHA-256 audit chain. This certificate is a hackathon demo simulation (no real-money bank transfer is executed).
    </div>
  </div>
</body>
</html>`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Paytm-Saathi-Certificate-${claim.claim_number}.html`;
  a.click();
  URL.revokeObjectURL(url);
}
