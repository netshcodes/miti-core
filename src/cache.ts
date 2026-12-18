export function memoizeByLoaderYear<TLoader extends object, T>(
  cache: WeakMap<TLoader, Map<number, T>>,
  loader: TLoader,
  bsYear: number,
  compute: () => T,
): T {
  let years = cache.get(loader);
  if (years === undefined) {
    years = new Map();
    cache.set(loader, years);
  }

  const cached = years.get(bsYear);
  if (cached !== undefined) {
    return cached;
  }

  const value = compute();
  years.set(bsYear, value);
  return value;
}
