import file from "./agents.txt";

export const version = Number(/^Version: (\d+)$/.exec(file.split("\n", 2)[1])![1]);

export function instructions(origin: string) {
  return file.replaceAll("{origin}", () => origin);
}
