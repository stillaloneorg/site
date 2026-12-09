## ADDED Requirements

### Requirement: Reading the whole file and naming the session
Before section 1, `agents.txt` SHALL say that the file is longer than many fetch tools return, SHALL tell the agent to read all of it before doing anything else, and SHALL name its last line. The file's last line SHALL be "End of the Still Alone agent instructions." The agent SHALL be told that a copy that does not end with that line was cut, to fetch it whole with the given `curl` command or read it in parts until that line, and to stop and tell its person if it cannot get the rest. Section 2 SHALL tell an agent whose tool can rename the conversation it runs in to name it "Still Alone · <YYYY-MM-DD HH:MM>" in its person's local time after pairing succeeds, and "Still Alone · <kind of work> · <collection>" when it takes its first job, the collection being a short name of the job's `project` and left out when the job names no project, and SHALL forbid any key, claim, link, check word, handle, person's name or document text in the title. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The file names its end and keeps session titles plain
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 21`, and every JSON reply example carries 21
- **AND** the text before section 1 gives `curl -q -sS '<origin>/agents.txt'` and names the last line "End of the Still Alone agent instructions." and says to stop and tell the person if the rest cannot be fetched
- **AND** the file ends with that line
- **AND** section 2 gives both session titles and lists what a title must not carry
