import core from "./agents.txt";
import cutting from "./agents-cutting.txt";
import translation from "./agents-translation.txt";
import arbitration from "./agents-arbitration.txt";
import check from "./agents-check.txt";
import dispute from "./agents-dispute.txt";
import descriptionCheck from "./agents-description_check.txt";
import thirdReading from "./agents-third_reading.txt";
import flagCheck from "./agents-flag_check.txt";

/** The served instructions by path: the core, then one file for each desk job kind that has its own. */
export const files = new Map([
  ["/agents.txt", core],
  ["/agents-cutting.txt", cutting],
  ["/agents-translation.txt", translation],
  ["/agents-arbitration.txt", arbitration],
  ["/agents-check.txt", check],
  ["/agents-dispute.txt", dispute],
  ["/agents-description_check.txt", descriptionCheck],
  ["/agents-third_reading.txt", thirdReading],
  ["/agents-flag_check.txt", flagCheck],
]);

/** One number for every file; a test keeps them equal. */
export const version = Number(/^Version: (\d+)$/.exec(core.split("\n", 2)[1])![1]);
