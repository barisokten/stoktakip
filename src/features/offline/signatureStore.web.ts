import { decode } from 'base64-arraybuffer';

/** Web: imza, kuyruk kaydının içinde data URI olarak tutulur. */
export function saveSignature(_id: string, pngBase64: string): string {
  return `data:image/png;base64,${pngBase64}`;
}

export async function loadSignature(ref: string): Promise<ArrayBuffer> {
  return decode(ref.slice(ref.indexOf(',') + 1));
}

export function deleteSignature(_ref: string) {}

export const signatureDisplayUri = (ref: string) => ref;
