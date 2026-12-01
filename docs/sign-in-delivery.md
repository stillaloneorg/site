# Sign-in delivery, project mark and cost

## Delivery test

Request a staging sign-in link for one inbox at Gmail and one at Outlook (P37). The test passes if every tested provider delivers the link to the inbox within two minutes of the request.

| Provider | Inbox or spam | Seconds to arrive |
| --- | --- | --- |
| Gmail | owed | owed |
| Outlook | owed | owed |

Result: owed. Until it passes, production launches without the `EMAIL` binding.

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
