const LETTER_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', 'ONE SIZE'];

function rank(label) {
  const text = String(label).trim().toUpperCase();
  const letter = LETTER_ORDER.indexOf(text);
  if (letter !== -1) return [0, letter, text];
  const number = Number.parseFloat(text);
  if (Number.isFinite(number) && /^\d/.test(text)) return [1, number, text];
  return [2, 0, text];
}

/** Sort comparator: letter sizes (XS..3XL), then numeric sizes, then anything else. */
export function compareSizes(a, b) {
  const [groupA, valueA, textA] = rank(a);
  const [groupB, valueB, textB] = rank(b);
  return groupA - groupB || valueA - valueB || textA.localeCompare(textB);
}

export function sortSizes(labels) {
  return [...labels].sort(compareSizes);
}
