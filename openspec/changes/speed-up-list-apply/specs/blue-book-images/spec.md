## ADDED Requirements

### Requirement: A list batch checks its stored digests eight pages at a time
A list batch's `--apply` SHALL check up to eight shown pages at once, each page's four copy HEADs one after another, so that no more than eight bucket requests are in flight. It SHALL write the same lists, print the same lines and end with the same exit code as a check of one page at a time against the same bucket. A digest that differs or a HEAD that errors SHALL stop the batch before any list is written with the message of the first such page in page order, and no new page SHALL start after it.

#### Scenario: Eight in flight, never more
- **WHEN** a list batch applies twenty shown pages whose HEADs are slow to answer
- **THEN** eight HEADs are in flight at once, never more than eight, and the list is written as before

#### Scenario: The first failure in page order is reported
- **WHEN** two pages in flight hold a differing digest and the later page answers first
- **THEN** the batch fails naming the earlier page and writes no list

#### Scenario: A failed HEAD stops new work
- **WHEN** one page's HEAD answers HTTP 503
- **THEN** the batch fails with the HEAD error, writes no list and starts no page after the eight in flight
