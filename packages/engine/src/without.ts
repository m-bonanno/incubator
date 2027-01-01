/** The same with none of these fields. */
export const without = <T extends object, K extends keyof T>(
  one: T,
  ...names: readonly K[]
): Omit<T, K> =>
  Object.fromEntries(
    Object.entries(one).filter(([name]) => !(names as readonly PropertyKey[]).includes(name)),
  ) as unknown as Omit<T, K>;
