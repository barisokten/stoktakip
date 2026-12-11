import { decode } from 'base64-arraybuffer';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * Kuyruktaki kayıtların imzaları telefonun kalıcı belgeler klasöründe PNG olarak durur
 * (AsyncStorage'a büyük base64 metinleri yazmamak için). Referans = dosya URI'si.
 */
const dir = () => new Directory(Paths.document, 'outbox-signatures');

export function saveSignature(id: string, pngBase64: string): string {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  const f = new File(d, `${id}.png`);
  f.write(new Uint8Array(decode(pngBase64)));
  return f.uri;
}

export async function loadSignature(ref: string): Promise<ArrayBuffer> {
  const bytes = await new File(ref).bytes();
  return bytes.buffer as ArrayBuffer;
}

export function deleteSignature(ref: string) {
  try {
    const f = new File(ref);
    if (f.exists) f.delete();
  } catch {
    // dosya zaten yoksa sorun değil
  }
}

/** expo-image ile gösterilebilir adres. */
export const signatureDisplayUri = (ref: string) => ref;
