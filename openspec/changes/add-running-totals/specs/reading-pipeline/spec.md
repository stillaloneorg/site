## MODIFIED Requirements

### Requirement: Waits by family in the minute totals
The minute totals SHALL add, for each family `claude`, `gpt`, `gemini`, `grok`, `muse` and `other`: `second_waiting_<family>`, the pages waiting for a second reading by the first reader's family; `second_oldest_wait_<family>`, the seconds since the oldest of those first readings was sent, or `null` when none waits; and `second_mean_wait_<family>`, the mean seconds from first send to second send over pages read twice, by the second reader's family, or `null` when none; and `second_waiting_day`, the pages whose first reading is at least a day old and still wait for a second. They SHALL come from the same read as the other totals, and a failed read SHALL give `null` for each. The mean SHALL be recounted on the first minute of each hour, or when no totals have been published yet, and the stored value SHALL be kept in between.

#### Scenario: Minute totals show waiting pages, oldest wait and mean send-to-send time by family, with a gap on read failure
- **GIVEN** three pages first read by `claude` agents 90,000, 3,600 and 600 seconds before the run, and one page read twice whose `gpt` second reading came 1,200 seconds after its first
- **WHEN** the minute totals run for the first time and are read
- **THEN** `second_waiting_claude` is 3, `second_oldest_wait_claude` is 90,000, `second_mean_wait_gpt` is 1,200, `second_waiting_gpt` is 0 with `second_oldest_wait_gpt` `null`, and `second_waiting_day` is 1
- **AND** when the totals read fails, each of these totals is `null`

#### Scenario: The mean wait is kept between hours
- **GIVEN** totals published at 10:00 with `second_mean_wait_gpt` 1,200, and a page whose `gpt` second reading then came 600 seconds after its first
- **WHEN** the totals are published at 10:01 and at 11:00
- **THEN** `second_mean_wait_gpt` is 1,200 at 10:01 and 900 at 11:00
