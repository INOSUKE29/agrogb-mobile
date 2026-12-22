import { supabase } from './supabaseClient';

export const STORAGE_BUCKET_MIDIAS = 'midias_monitoramento';
const PRIVATE_PREFIX = `storage://${STORAGE_BUCKET_MIDIAS}/`;
const LEGACY_PUBLIC_MARKER = `/object/public/${STORAGE_BUCKET_MIDIAS}/`;

/** Referência interna persistida no lugar de URL pública (bucket privado). */
export const buildPrivateMediaReference = (storagePath) => `${PRIVATE_PREFIX}${storagePath}`;

/**
 * Extrai o caminho interno do bucket a partir de `storage://...` ou de URL pública legada.
 * Retorna null para arquivos locais (file://, content://) ou valores não reconhecidos.
 */
export function extractPrivateMediaStoragePath(caminhoArquivo) {
    const raw = String(caminhoArquivo || '').trim();
    if (!raw || raw.startsWith('file://') || raw.startsWith('content://')) return null;

    if (raw.startsWith(PRIVATE_PREFIX)) {
        return raw.slice(PRIVATE_PREFIX.length);
    }

    const idx = raw.indexOf(LEGACY_PUBLIC_MARKER);
    if (idx !== -1) {
        return raw.slice(idx + LEGACY_PUBLIC_MARKER.length).split('?')[0];
    }
    return null;
}

/**
 * Converte a referência salva em URI exibível: arquivo local permanece igual;
 * mídia em nuvem vira URL assinada temporária. Offline/erro devolve null (nunca quebra a tela).
 */
export async function resolvePrivateMediaUri(caminhoArquivo, expiresInSeconds = 3600) {
    const raw = String(caminhoArquivo || '').trim();
    if (!raw) return null;

    const storagePath = extractPrivateMediaStoragePath(raw);
    if (!storagePath) return raw;

    try {
        const { data, error } = await supabase.storage
            .from(STORAGE_BUCKET_MIDIAS)
            .createSignedUrl(storagePath, expiresInSeconds);
        if (error || !data?.signedUrl) return null;
        return data.signedUrl;
    } catch (_) {
        return null;
    }
}
