import { useQuery } from '@tanstack/react-query';
import { decode } from 'base64-arraybuffer';
import { randomUUID } from 'expo-crypto';

import { supabase } from './supabase';

const BUCKET = 'signatures';
const URL_TTL_SECONDS = 60 * 60;

/** İmza PNG'sini <kullanıcı-id>/<uuid>.png yoluna yükler ve yolu döndürür. */
export async function uploadSignature(userId: string, pngBase64: string): Promise<string> {
  const path = `${userId}/${randomUUID()}.png`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, decode(pngBase64), { contentType: 'image/png', upsert: false });
  if (error) throw error;
  return path;
}

/** Özel kovadaki imzalar için toplu, önbellekli imzalı URL'ler. */
export function useSignatureUrls(paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))].sort();
  return useQuery({
    queryKey: ['signature-urls', unique],
    enabled: unique.length > 0,
    staleTime: (URL_TTL_SECONDS - 300) * 1000,
    gcTime: URL_TTL_SECONDS * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, URL_TTL_SECONDS);
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const item of data ?? []) if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
      return map;
    },
  });
}
