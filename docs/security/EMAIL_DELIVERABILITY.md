# OTP email deliverability

## Application changes

OTP messages now use a consistent VisitMI sender name, purpose-specific subjects, and both plain-text and HTML bodies. The plain-text body improves compatibility with mail clients and spam filters. The sender address is configured through `SMTP_FROM` (or `EMAIL_FROM`), with the authenticated SMTP username as a fallback. The invalid `.local` fallback has been removed, and `SMTP_REPLY_TO` is optional.

Set `SMTP_FROM` to an address or domain that the configured SMTP provider has authorized. A display name does not authenticate the sender domain.

## Provider and DNS requirements

These application changes cannot guarantee inbox placement. Verify the following with the SMTP provider and the DNS administrator for the exact sending domain:

1. The provider has verified the sending domain/address and permits the configured `From` address.
2. Publish the provider's exact SPF record. There should be a single SPF policy for the domain; merge authorized senders according to the DNS administrator/provider instructions rather than adding competing SPF records.
3. Enable DKIM in the provider and publish its exact selector records.
4. Publish a DMARC policy for the visible `From` domain. Start with a monitored policy if the domain's other senders have not been inventoried, then tighten it after reviewing reports.
5. Check SPF or DKIM alignment with the visible `From` domain and review provider bounce, complaint, and delivery logs.
6. Send a controlled test to multiple mailbox providers and inspect authentication results (`SPF`, `DKIM`, and `DMARC`) in the received message headers.

Do not copy example DNS values from this document. SPF, DKIM selectors, and verification tokens must come from the chosen mail provider. No DNS or mail-provider configuration was changed as part of this code change.

## Verification

`server/tests/mailer.test.js` checks message construction only. It does not send email or prove inbox placement. Real delivery verification requires an authorized sender domain and SMTP provider test account; production credentials must not be used in local tests.
