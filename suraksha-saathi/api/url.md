# URL checks

POST /api/scam/url accepts JSON with a single url string of up to 4,096 characters. The Link tab uses this route. The message endpoint extracts up to three distinct HTTP(S) links using linkify-it, including common defanged spellings. QR results use the same checks on decoded messages and up to three additional embedded destinations. The SMS model and contextual rules check accompanying text. No spam probability is interpreted as URL reputation.

## External data and boundaries

- [CERT Polska Warning List](https://cert.pl/en/warning-list/) provides [active domains](https://hole.cert.pl/domains/v2/domains.txt). The backend downloads the list without submitting user input. It caches the set in memory, refreshes on demand after 30 minutes and stops using a failed refresh's prior data after two hours. A match means the exact ASCII hostname was on that snapshot. The list focuses on threats reported in Poland and is not comprehensive for India. A miss does not validate a site.
- [IANA RDAP bootstrap](https://data.iana.org/rdap/dns.json) informed the fixed HTTPS registry table in url-sources.cjs. Supported suffixes are com, net, org, in, xyz, app, dev, uk, info, online, site, top and click. The local public suffix library selects the registrable domain under ICANN rules. Only that domain is sent to the corresponding registry. Registry redirects, rate limits, invalid responses, absent dates or failed connections yield an unavailable result. Unsupported suffixes have a separate status. Registration within 30 days is highlighted without changing the verdict. Cached successful results expire after six hours.
- [Google Safe Browsing](https://developers.google.com/safe-browsing/v4/get-started), [VirusTotal](https://docs.virustotal.com/reference/intro/getting-started) and [URLhaus](https://urlhaus.abuse.ch/api/) were evaluated. No authorized keys were configured. These services are not queried.
- The backend does not resolve or fetch user destinations, follow redirects, preview pages or submit URL parameters to providers. Its outbound HTTPS helper uses only fixed hosts and ports, normal certificate validation, checked public IPv4 addresses pinned to the socket, and response/time limits. It ignores URLs in registry responses. IP literals bypass both lookups. The interface renders returned hosts as inert text. [OWASP SSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

## Interpretation

High warnings include listed hosts, deceptive userinfo or subdomains, brand lookalikes and combinations of brand resemblance with sensitive actions. Other patterns prompt review. The finite brand and confusable lists, edit-distance checks and encoding rules can miss scams or flag legitimate spellings. No destination or redirect chain is inspected, including shortened links. Partial results are possible during outages.

Run node test-url.cjs with the preview and API running. Provider hit, outage, age and outbound-boundary fixtures are synthetic. The browser exercises the local endpoint with the configured real providers. Run node test-qr.cjs and node test-sms.cjs for related regression checks.
