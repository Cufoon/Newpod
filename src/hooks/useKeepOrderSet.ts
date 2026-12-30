import { useCallback, useState } from 'react';

const useKeepOrderSet = <T>(): [
  T[],
  boolean,
  {
    exist: (v: T) => boolean;
    insert: (v: T) => void;
    delete: (v: T) => void;
    clear: () => void;
  }
] => {
  const [arr, setArr] = useState<T[]>([]);

  const exist = useCallback((v: T) => arr.includes(v), [arr]);

  const insert = useCallback((v: T) => {
    setArr((prev) => (prev.includes(v) ? prev : [...prev, v]));
  }, []);

  const deleteOne = useCallback((v: T) => {
    setArr((prev) => prev.filter((item) => item !== v));
  }, []);

  const clear = useCallback(() => setArr([]), []);

  return [arr, arr.length > 0, { exist, insert, delete: deleteOne, clear }];
};

export default useKeepOrderSet;
