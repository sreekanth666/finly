/** `1 row`, `2 rows`. The plural is spelled out, so nothing guesses at English. */
export const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;
