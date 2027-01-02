/** Numbers and times as one language writes them. */
export function formatsOf(locale: string, day: Intl.DateTimeFormatOptions) {
  return {
    number: (many: number) => many.toLocaleString(locale, { useGrouping: 'always' }),
    time: (at: number) =>
      new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    day: (at: number) => new Date(at).toLocaleDateString(locale, day),
    isToday: (at: number) => new Date(at).toDateString() === new Date().toDateString(),
  };
}

export const upperFirst = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
