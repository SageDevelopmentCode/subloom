/** Splits a list into rows that are as even as they can be, so none ends with one thing left over: 4 is 2 and 2. */
export function evenRows<T>(list: readonly T[], most: number): T[][] {
  const count = Math.ceil(list.length / most);
  const rows: T[][] = [];
  let from = 0;
  for (let row = 0; row < count; row++) {
    const to = from + Math.ceil((list.length - from) / (count - row));
    rows.push(list.slice(from, to));
    from = to;
  }
  return rows;
}
