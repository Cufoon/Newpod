import { useCallback, useEffect, useRef, useState } from 'react';

interface Params<T> {
  data?: T[] | [T];
  default?: number;
  delay?: number;
}

const useDelayChange = <T = boolean>(
  params?: Params<T>
): [
  T,
  (value?: number | boolean) => void,
  (value?: number | boolean) => void
] => {
  const [dataList] = useState<T[]>(
    params?.data ?? ([false, true] as unknown as T[])
  );
  const [defaultIndex] = useState<number>(params?.default ?? 0);
  const [delay] = useState<number>(params?.delay ?? 200);
  const [value, setValue] = useState<T>(dataList[defaultIndex] as T);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const delaySet = useCallback(
    (next: T) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setValue(next), delay);
    },
    [delay]
  );

  const setDelay = useCallback(
    (index?: number | boolean) => {
      const idx =
        index === undefined || index === null || index === true
          ? 1
          : index === false
            ? 0
            : index;
      if (idx >= 0 && dataList[idx] !== undefined) {
        delaySet(dataList[idx] as T);
      }
    },
    [dataList, delaySet]
  );

  const set = useCallback(
    (index?: number | boolean) => {
      const idx =
        index === undefined || index === null || index === false
          ? 0
          : index === true
            ? 1
            : index;
      if (timer.current) clearTimeout(timer.current);
      if (idx >= 0 && dataList[idx] !== undefined) {
        setValue(dataList[idx] as T);
      }
    },
    [dataList]
  );

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return [value, setDelay, set];
};

export default useDelayChange;
