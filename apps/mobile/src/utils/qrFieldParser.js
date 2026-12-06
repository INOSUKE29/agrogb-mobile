/**
 * Parser seguro para códigos QR e códigos de barras lidos em campo.
 * Aceita JSON estruturado, pares chave=valor separados por ';' ou '|' e texto livre.
 */
export function parseFieldQrData(rawData) {
    const raw = String(rawData || '').trim();
    if (!raw) {
        return {
            raw: '',
            cultura: '',
            produto: '',
            lote: '',
            quantidade: '',
            code: '',
        };
    }

    // 1. Tenta JSON estruturado
    if (raw.startsWith('{') && raw.endsWith('}')) {
        try {
            const obj = JSON.parse(raw);
            if (obj && typeof obj === 'object') {
                return {
                    raw,
                    cultura: String(obj.cultura || obj.crop || '').trim().toUpperCase(),
                    produto: String(obj.produto || obj.product || obj.nome || '').trim().toUpperCase(),
                    lote: String(obj.lote || obj.batch || obj.codigo || obj.id || '').trim().toUpperCase(),
                    quantidade:
                        obj.quantidade !== undefined && obj.quantidade !== null
                            ? String(obj.quantidade).trim()
                            : '',
                    code: String(obj.produto || obj.lote || obj.codigo || obj.id || raw).trim(),
                };
            }
        } catch (_) {
            // Segue para outros formatos
        }
    }

    // 2. Tenta formato chave=valor (ex.: CULTURA=MORANGO;PRODUTO=CAIXA;LOTE=L01)
    if (raw.includes('=')) {
        const parts = raw.split(/[;|\n]+/);
        const map = {};
        for (const part of parts) {
            const idx = part.indexOf('=');
            if (idx > 0) {
                const k = part.slice(0, idx).trim().toLowerCase();
                const v = part.slice(idx + 1).trim();
                if (k && v) map[k] = v;
            }
        }
        if (Object.keys(map).length > 0) {
            const cultura = String(map.cultura || map.crop || '').toUpperCase();
            const produto = String(map.produto || map.product || map.nome || '').toUpperCase();
            const lote = String(map.lote || map.batch || map.codigo || map.id || '').toUpperCase();
            const quantidade = String(map.quantidade || map.qtd || map.qty || '');
            return {
                raw,
                cultura,
                produto,
                lote,
                quantidade,
                code: produto || lote || raw,
            };
        }
    }

    // 3. Texto simples / código de barras / etiqueta de lote
    return {
        raw,
        cultura: '',
        produto: '',
        lote: raw.toUpperCase(),
        quantidade: '',
        code: raw,
    };
}
