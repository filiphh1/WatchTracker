import { useEffect, useState } from 'react';

/** Returns `value` only after it stopped changing for `ms` milliseconds (search-as-you-type). */
export function useDebounce<T>(value: T, ms = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}
