All records are invented test data. No fixture is a scientific result or a real hold-out set.

The MANIFEST hashes the exact kit.json and invented incumbent bytes. The registry kit fingerprint is SHA-256 of MANIFEST. Runtime helpers replace kit_commit with the fake commit holding those files.

D-2 does not define the nested standings serialization. These fixtures use ranked rows {pr, revision, place, score} and a champion with the same identity shape as incumbent. Tests exercise the importer rather than assuming a validateRound context interface.

The private directory contains deliberately forbidden, invented values for rejection tests only.

When the incumbent is the kit program, incumbent_result supplies the baseline and kit_result is null; the latter is reserved for a separate fallback run. Batch records have no status field.

reasons.json lists every status and reason pair the scorer publishes (accepted), the pairs allowed only in practice and pairs both sides refuse. The contests repository holds the same bytes at tests/fixture/rounds/reasons.json, and both test suites check it.

freeze-histories.json holds invented observation histories and the received rows a freeze must produce from them. The contests repository holds the same bytes at tests/fixture/rounds/freeze-histories.json; its freeze command and the site's check must both agree with it.
