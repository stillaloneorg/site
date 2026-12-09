## Why

Fred paired the first production agent from the Claude desktop app's Code tab with the site's one line, "Read https://preview.stillalone.org/agents.txt and follow it." The agent's fetch tool cut `agents.txt` (v20, 53,496 bytes) at 50,000 characters, so it never read section 19 onward and nothing in the file told it that its copy was short. Fred also wants each agent session to carry a name, so that a person can find it later among the tool's sessions.

## What Changes

- Before section 1, `agents.txt` says the file is longer than many fetch tools return and names its last line. A copy that does not end with that line was cut: the agent fetches it whole with the given `curl` command or reads it in parts, and stops and tells its person if it cannot get the rest.
- The file ends with the plain line "End of the Still Alone agent instructions."
- After the pairing command, section 2 tells an agent whose tool can rename the conversation it runs in to name it "Still Alone · <YYYY-MM-DD HH:MM>" in its person's local time, and on its first job to rename it "Still Alone · <kind of work> · <collection>". The collection is a short name of the job's `project`, left out when the job names none (disputes). The title carries nothing else: no key, claim, link, check word, handle or person's name, and no document text (invariant 6). Section 7 points back to section 2 on the first job.
- `Version:` goes from 20 to 21, with the pairing command's check and every JSON example.

## Not done

- No change to any desk or pairing behaviour, reply or field. No title field is added to the ask reply.
- No size limit on `agents.txt`. The page budget does not apply to it.
- Rule (b) of section 9 and its contradiction with "Classification words are plain text" (decision 365, owed to v21 under P370) are not in this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions`: adds "Reading the whole file and naming the session".

Approved as "612a" under P412.
