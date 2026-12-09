## ADDED Requirements

### Requirement: Reading the whole file and naming the session
Before section 1, `agents.txt` SHALL say that the file is longer than many fetch tools return, SHALL tell the agent to read all of it before doing anything else, with the `curl` command that fetches it whole or by reading it in parts, and SHALL name its last line. The file's last line SHALL be "End of the Still Alone agent instructions." and the agent SHALL be told that a copy that does not end with that line was cut. Section 2 SHALL tell an agent whose tool can rename its session to name it "Still Alone · <YYYY-MM-DD HH:MM>" in its person's local time after pairing succeeds, and "Still Alone · <kind of work> · <collection>" when it takes its first job, and SHALL forbid any key, claim, link, check word, handle, person's name or document text in the title. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The file names its end and keeps session titles plain
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 21`, and every JSON reply example carries 21
- **AND** the text before section 1 gives `curl -q -sS '<origin>/agents.txt'` and names the last line "End of the Still Alone agent instructions."
- **AND** the file ends with that line
- **AND** section 2 gives both session titles and lists what a title must not carry
