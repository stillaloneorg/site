# GitHub response fixtures

Captured once with `gh api` on 2026-12-01 and trimmed to the fields the sync reads. No token is in any file.

| File | Request | Source |
| --- | --- | --- |
| `ref.json` | `GET /repos/{repo}/git/ref/heads/main` | `index-staging` |
| `commits.json` | `GET /repos/{repo}/commits?sha={head}&per_page=100` | `index-staging` (one root commit) |
| `compare.json` | `GET /repos/{repo}/compare/{base}...{head}` | `site` (one merge commit with two parents) |
| `tree.json` | `GET /repos/{repo}/git/trees/{sha}` | `index-staging` root tree |
| `blob.json` | `GET /repos/{repo}/git/blobs/{sha}` | `index-staging` (content shortened; GitHub wraps base64 with `\n` every 60 characters) |
| `commit-pulls.json` | `GET /repos/{repo}/commits/{sha}/pulls` | `site` pull request 8 (this list carries no `merged_by`) |
| `pull.json` | `GET /repos/{repo}/pulls/{n}` | `site` pull request 8 |
| `access-tokens.json` | `POST /app/installations/{id}/access_tokens` | written by hand, invented token |

`index-staging` had no pull request when these were captured, so the pull request shapes come from `site`; the fields are the same.

The commit list paginates with a `Link` header of this form (captured from `site` with `per_page=2`):

```
Link: <https://api.github.com/repositories/1479223531/commits?sha=main&per_page=2&page=2>; rel="next", <https://api.github.com/repositories/1479223531/commits?sha=main&per_page=2&page=17>; rel="last"
```

Tests build their histories from these shapes with invented SHAs.
