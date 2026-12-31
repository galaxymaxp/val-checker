import { useCallback, useEffect, useState } from 'react';

export interface AsyncState<T> {
  readonly data: T | undefined;
  readonly error: string | null;
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly reload: () => void;
}

type Key = string | number | boolean | null | undefined;

interface Result<T> {
  readonly attempt: number;
  readonly data: T | undefined;
  readonly error: string | null;
  readonly inputs: string;
}

/**
 * Runs a loader whenever its inputs (plain values) change. A reload keeps the
 * last good data on screen; new inputs start from nothing, so one skin never
 * flashes the previous skin's data.
 */
export function useAsync<T>(load: () => Promise<T>, inputs: readonly Key[]): AsyncState<T> {
  const inputsKey = JSON.stringify(inputs);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);

  useEffect(() => {
    let active = true;

    load()
      .then((data) => {
        if (active) setResult({ attempt, data, error: null, inputs: inputsKey });
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setResult((previous) => ({
          attempt,
          data: previous?.inputs === inputsKey ? previous.data : undefined,
          error: reason instanceof Error ? reason.message : 'Something went wrong.',
          inputs: inputsKey,
        }));
      });

    return () => {
      active = false;
    };
    // The loader closes over the inputs, which inputsKey already tracks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputsKey, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const current = result?.inputs === inputsKey ? result : null;
  const settled = current !== null && current.attempt === attempt;

  return {
    data: current?.data,
    error: settled ? current.error : null,
    loading: !settled && current?.data === undefined,
    refreshing: !settled && current !== null,
    reload,
  };
}
