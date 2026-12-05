# Sign-in delivery, project mark and cost

## Delivery test

Request a staging sign-in link for one inbox at Gmail and one at Outlook (P37). Nobody opens the link: arrival is the test. The test passes when every tested provider delivers the mail within two minutes of the request, to the inbox or to the spam folder (P55). The "Check your email" page tells people to look in the spam or junk folder. For each provider, record inbox or spam, the seconds from request to arrival, and SPF, DKIM and DMARC as the provider reports them (Gmail: "Show original"; Outlook: `Authentication-Results` in the message source).

| Date | Mail | Provider | Inbox or spam | Seconds to arrive | SPF | DKIM | DMARC |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-01 | Plain text, before `improve-sign-in-email` | Gmail | Inbox | 7 | pass | pass | pass |
| 2026-12-01 | Plain text, before `improve-sign-in-email` | Outlook (Hotmail) | Spam | not recorded | not recorded | not recorded | not recorded |
| 2026-12-01 | Text and HTML | Gmail | Inbox | 7 | pass | pass | pass |
| 2026-12-01 | Text and HTML | Outlook (Hotmail) | Spam | within seconds (owner's report) | not recorded | not recorded | not recorded |

The 2026-12-01 run took place between 17:06 and 17:15 Brasília time, through a browser helper in Fred's Chrome. In the same run, the Continue button worked in a real browser, and three staging accounts were created: the project's, Fred's by GitHub and one test account.

Result before the deploy: not yet met. Gmail passes under P55. The Outlook result is unproven because its arrival time was not recorded. The run after the `improve-sign-in-email` deploy settles it. Until both providers pass, production launches without the `EMAIL` binding.

The text and HTML mail was requested at 19:08 Brasília time. The message reached the Gmail inbox 7 seconds after the click. Gmail showed "Delivered after 6 seconds". The body matched design D-2 line for line. The Sign in button had a border.

Gmail message structure: still owed. The 19:08 run did not check for `multipart/alternative` with a text part and an HTML part in Gmail's "Show original".

Result: PASS under P55 for the 19:08 run. Both providers delivered within two minutes. This meets decision 34's condition for the production `EMAIL` binding.

## Staging checks

After the 2026-12-01 deploy of `0a71520`, `/assets/v2/site.css` returned 200. Both `/assets/v1/site.css` and `/sign-in/link` returned 404. A request to `/l/` followed by a 22-character token returned 303 with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. At 18:56 Brasília time, Lighthouse mobile on `/sign-in` measured performance 97, LCP 2.2 s, CLS 0 and TBT 0 ms.

Still owed: Gmail message structure, Lighthouse mobile on "Check your email" and "Sign out everywhere" on two devices.

## Project mark

Set `PROJECT_ID` to the project account's opaque person id and `PROJECT_EMAIL` to its verified address. Run once per environment, selecting that environment with `--env`.

```sh
npx wrangler d1 execute DB --env staging --remote --command "INSERT INTO handles (handle) SELECT 'stillalone' FROM people WHERE id = '$PROJECT_ID' AND email = '$PROJECT_EMAIL' AND deleted_at IS NULL AND project = 0; UPDATE people SET handle = 'stillalone', project = 1 WHERE id = '$PROJECT_ID' AND email = '$PROJECT_EMAIL' AND deleted_at IS NULL AND project = 0"
```

The statements run as one D1 batch, and the operator checks that the output reports one row written for each statement. An unmatched person leaves both counts at 0, and an attempt to claim an already taken `stillalone` rolls the batch back.

```sh
npx wrangler d1 execute DB --env staging --remote --command "SELECT p.handle, p.project, json_extract(e.detail, '$.terms_version') AS terms FROM people p JOIN events e ON e.person = p.id AND e.kind = 'account' AND e.action = 'joined' WHERE p.deleted_at IS NULL"
```

Expect one row each for the project account, the test account and Fred's account, each with one `joined` event and its Terms version. Only `stillalone` has `project = 1`. The project account's first handle stays in `handles` and is never reused.

## Cost

Measured in a local Vitest app run on 2026-12-01. Each total sums `meta.rows_written` across all statements, including index entries.

| Flow | D1 rows written |
| --- | ---: |
| Email sign-up, from link request to account creation | 18 |
| Email sign-in, existing account | 8 |
| GitHub sign-in, linked account | 3 |

The delivery test email count is owed. It will be measured during the staging run.

The monthly estimate assumes two email sign-ins per active volunteer. Sessions last 30 days from last use, and GitHub sign-ins send no email.

| Active volunteers | Estimated emails per month |
| ---: | ---: |
| 100 | 200 |
| 1,000 | 2,000 |
| 5,000 | 10,000 |

At 10,000 emails, 7,000 exceed the 3,000 included. At $0.35 per 1,000, the estimated cost is $2.45 per month.
