import { useCallback, useState } from 'react';

/**
 * Sistem saatini otomatik kullanan, gerektiğinde elle düzenlenen tarih-saat değeri.
 * Kullanıcı dokunmadıysa kayıt anındaki saat yazılır (form uzun süre açık kalsa bile).
 */
export function useEventTime() {
  const [value, setValue] = useState(() => new Date());
  const [edited, setEdited] = useState(false);
  const set = useCallback((d: Date) => {
    setValue(d);
    setEdited(true);
  }, []);
  const reset = useCallback(() => {
    setValue(new Date());
    setEdited(false);
  }, []);
  const resolve = useCallback(() => (edited ? value : new Date()).toISOString(), [edited, value]);
  return { value, edited, set, reset, resolve };
}

export type EventTime = ReturnType<typeof useEventTime>;
