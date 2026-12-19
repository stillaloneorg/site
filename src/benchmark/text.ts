// Advances in thousandths of an em, shaped from the self-hosted Inter and JetBrains Mono.
// Inter has no right arrow in its Latin subsets. It uses the widest advance for that glyph.
const characters = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~—–−·’→";
const advances = {
  400: [
    281, 288, 466, 633, 642, 982, 644, 300, 365, 365, 501, 662, 288, 460, 288, 360,
    631, 407, 610, 618, 646, 593, 620, 566, 619, 620, 288, 302, 662, 662, 662, 511,
    966, 690, 654, 730, 722, 601, 590, 746, 743, 269, 571, 672, 565, 903, 753, 765,
    639, 765, 644, 642, 646, 744, 690, 985, 682, 679, 629, 365, 360, 365, 471, 456,
    323, 562, 612, 571, 612, 583, 370, 613, 591, 242, 242, 549, 242, 876, 591, 600,
    612, 612, 376, 528, 327, 591, 562, 818, 546, 562, 552, 426, 333, 426, 662, 1000,
    500, 662, 288, 261, 1000,
  ],
  500: [
    267, 304, 494, 639, 646, 993, 653, 313, 369, 369, 521, 667, 303, 462, 303, 370,
    646, 415, 616, 627, 656, 603, 630, 571, 629, 630, 303, 315, 667, 667, 667, 527,
    982, 709, 657, 733, 722, 603, 589, 748, 745, 272, 575, 688, 565, 913, 756, 767,
    642, 769, 648, 646, 653, 740, 709, 1003, 701, 696, 641, 369, 370, 369, 477, 463,
    337, 568, 618, 577, 618, 587, 379, 620, 602, 252, 252, 559, 252, 888, 602, 604,
    618, 618, 387, 539, 340, 602, 575, 829, 557, 575, 559, 440, 346, 440, 667, 1000,
    500, 667, 303, 277, 1003,
  ],
  600: [
    251, 321, 523, 644, 650, 1004, 663, 326, 373, 373, 540, 673, 319, 465, 319, 379,
    660, 423, 623, 636, 666, 612, 640, 576, 640, 640, 319, 329, 673, 673, 673, 543,
    1000, 728, 659, 737, 722, 605, 588, 749, 746, 277, 580, 704, 565, 922, 759, 769,
    645, 773, 652, 650, 660, 736, 728, 1020, 720, 713, 652, 373, 379, 373, 481, 469,
    351, 574, 625, 583, 625, 591, 389, 625, 612, 261, 261, 570, 261, 900, 612, 609,
    625, 625, 397, 549, 353, 612, 587, 839, 569, 589, 566, 455, 358, 455, 673, 1000,
    500, 673, 319, 294, 1020,
  ],

};
const widest = { 400: Math.max(...advances[400]), 500: Math.max(...advances[500]), 600: Math.max(...advances[600]) };
const monoAdvance = 600;

export function textWidth(text: string, size: number, face: keyof typeof advances | "mono" = 400) {
  if (face === "mono") return Array.from(text).length * monoAdvance * size / 1000;
  return Array.from(text, char => advances[face][characters.indexOf(char)] ?? widest[face])
    .reduce((sum, advance) => sum + advance, 0) * size / 1000;
}

export const hasAdvance = (char: string) => characters.includes(char);

export function wrap(value: string, width: number, size: number, face: 400 | 600 | "mono") {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(" ")) {
    const next = line ? line + " " + word : word;
    if (line && textWidth(next, size, face) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}
