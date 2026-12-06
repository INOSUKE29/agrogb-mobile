import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';
import { formatTimelineDate, getFieldTimeline } from './FieldTimelineService';

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Monta payload canônico alinhado a dataModel.Agrifood (AgriParcel / AgriParcelOperation)
 * e calcula o Selo de Integridade SHA-256 localmente (100% offline).
 */
export async function buildTraceabilityPayload({ field, events }) {
    const generatedAt = new Date().toISOString();
    const canonical = {
        schema: 'AgroGB.TraceabilityDossier.v1',
        standard: 'FIWARE.dataModel.Agrifood',
        generatedAt,
        parcel: {
            id: field?.uuid || '',
            name: field?.nome || 'Talhão',
            areaHa: Number(field?.area) || 0,
            plantCount: Number(field?.plant_count) || 0,
        },
        operations: (events || []).map((ev) => ({
            id: ev.id,
            type: ev.type,
            date: ev.date,
            title: ev.title,
            subtitle: ev.subtitle,
            quantity: ev.quantity,
            unit: ev.unit,
            status: ev.statusLabel,
        })),
    };

    const digest = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        JSON.stringify(canonical)
    );

    return {
        ...canonical,
        integritySeal: {
            algorithm: 'SHA-256',
            hash: digest,
            shortCode: digest.slice(0, 16).toUpperCase(),
        },
    };
}

export function renderDossierHtml(dossier) {
    const rowsHtml =
        dossier.operations.length > 0
            ? dossier.operations
                  .map(
                      (op) => `
                <tr>
                    <td>${escapeHtml(formatTimelineDate(op.date))}</td>
                    <td><strong>${escapeHtml(op.type)}</strong></td>
                    <td>
                        <div><strong>${escapeHtml(op.title)}</strong></div>
                        <div class="sub">${escapeHtml(op.subtitle)}</div>
                    </td>
                    <td>${op.quantity !== null ? `${escapeHtml(op.quantity)} ${escapeHtml(op.unit || '')}` : '—'}</td>
                    <td>${escapeHtml(op.status || '—')}</td>
                </tr>`
                  )
                  .join('')
            : `<tr><td colspan="5" style="text-align:center;color:#475569;padding:18px;">Nenhum evento registrado para este talhão até o momento.</td></tr>`;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; margin: 24px; }
  .header { background: #14532D; color: #FFFFFF; padding: 18px 20px; border-radius: 12px; }
  .header h1 { margin: 0 0 4px 0; font-size: 20px; }
  .header p { margin: 0; font-size: 13px; color: #DCFCE7; }
  .meta { display: flex; gap: 16px; margin: 16px 0; flex-wrap: wrap; }
  .meta-box { flex: 1; min-width: 140px; border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px 12px; background: #F8FAFC; }
  .meta-label { font-size: 11px; color: #475569; text-transform: uppercase; font-weight: 700; }
  .meta-val { font-size: 15px; font-weight: 700; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th { background: #ECFDF5; color: #065F46; text-align: left; padding: 10px 8px; border-bottom: 2px solid #A7F3D0; }
  td { padding: 9px 8px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
  .sub { font-size: 12px; color: #475569; margin-top: 2px; }
  .seal { margin-top: 20px; padding: 12px 14px; border: 1px solid #A7F3D0; background: #ECFDF5; border-radius: 10px; font-size: 12px; color: #065F46; }
  .hash { font-family: monospace; word-break: break-all; font-size: 11px; margin-top: 4px; color: #0F172A; }
</style>
</head>
<body>
  <div class="header">
    <h1>AgroGB — Dossiê de Rastreabilidade</h1>
    <p>Talhão: ${escapeHtml(dossier.parcel.name)} • Emitido em ${escapeHtml(formatTimelineDate(dossier.generatedAt))}</p>
  </div>

  <div class="meta">
    <div class="meta-box">
      <div class="meta-label">Área</div>
      <div class="meta-val">${escapeHtml(dossier.parcel.areaHa)} ha</div>
    </div>
    <div class="meta-box">
      <div class="meta-label">Plantas</div>
      <div class="meta-val">${escapeHtml(dossier.parcel.plantCount || '—')}</div>
    </div>
    <div class="meta-box">
      <div class="meta-label">Eventos Rastreados</div>
      <div class="meta-val">${escapeHtml(dossier.operations.length)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Tipo</th>
        <th>Operação / Detalhes</th>
        <th>Quantidade</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="seal">
    <strong>Selo de Integridade (${escapeHtml(dossier.integritySeal.algorithm)}) — Código ${escapeHtml(dossier.integritySeal.shortCode)}</strong>
    <div class="hash">${escapeHtml(dossier.integritySeal.hash)}</div>
  </div>
</body>
</html>`;
}

/**
 * Gera o PDF do Dossiê de Rastreabilidade do talhão e abre o compartilhamento nativo.
 */
export async function exportFieldTraceabilityPdf({ field, events = null }) {
    if (!field?.uuid) {
        return { ok: false, error: 'Talhão inválido para exportação.' };
    }

    const timelineEvents = Array.isArray(events)
        ? events
        : await getFieldTimeline({ fieldUuid: field.uuid, fieldName: field.nome || '' });

    const dossier = await buildTraceabilityPayload({ field, events: timelineEvents });
    const html = renderDossierHtml(dossier);

    const { uri } = await Print.printToFileAsync({ html });
    if (!uri) {
        return { ok: false, error: 'Não foi possível gerar o arquivo PDF no aparelho.' };
    }

    let shared = false;
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
        await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Dossiê de Rastreabilidade — ${field.nome || 'Talhão'}`,
            UTI: 'com.adobe.pdf',
        });
        shared = true;
    }

    return {
        ok: true,
        uri,
        shared,
        sealCode: dossier.integritySeal.shortCode,
    };
}

/**
 * Gera planilha Excel (.xlsx) com duas abas (Resumo_Talhao + Operacoes)
 * incluindo o Selo de Integridade SHA-256 e abre o compartilhamento nativo.
 */
export async function exportFieldTraceabilityXlsx({ field, events = null }) {
    if (!field?.uuid) {
        return { ok: false, error: 'Talhão inválido para exportação.' };
    }

    const timelineEvents = Array.isArray(events)
        ? events
        : await getFieldTimeline({ fieldUuid: field.uuid, fieldName: field.nome || '' });

    const dossier = await buildTraceabilityPayload({ field, events: timelineEvents });

    const summaryRows = [
        { Campo: 'Talhão', Valor: dossier.parcel.name },
        { Campo: 'ID da Parcela', Valor: dossier.parcel.id },
        { Campo: 'Área (ha)', Valor: dossier.parcel.areaHa },
        { Campo: 'Plantas', Valor: dossier.parcel.plantCount || 0 },
        { Campo: 'Eventos Rastreados', Valor: dossier.operations.length },
        { Campo: 'Emitido em', Valor: formatTimelineDate(dossier.generatedAt) },
        { Campo: 'Padrão', Valor: dossier.standard },
        { Campo: 'Selo SHA-256 (Curto)', Valor: dossier.integritySeal.shortCode },
        { Campo: 'Hash Completo', Valor: dossier.integritySeal.hash },
    ];

    const operationRows = dossier.operations.map((op) => ({
        Data: formatTimelineDate(op.date),
        Tipo: op.type,
        Operacao: op.title,
        Detalhes: op.subtitle,
        Quantidade: op.quantity !== null ? op.quantity : '',
        Unidade: op.unit || '',
        Status: op.status || '',
    }));

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    const wsOps = XLSX.utils.json_to_sheet(
        operationRows.length > 0
            ? operationRows
            : [{ Data: '', Tipo: '', Operacao: 'Sem eventos registrados', Detalhes: '', Quantidade: '', Unidade: '', Status: '' }]
    );

    XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumo_Talhao');
    XLSX.utils.book_append_sheet(wb, wsOps, 'Operacoes');

    const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
    const safeName = String(field.nome || 'talhao')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'talhao';
    const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
    const uri = `${baseDir}dossie_${safeName}_${dossier.integritySeal.shortCode.toLowerCase()}.xlsx`;

    await FileSystem.writeAsStringAsync(uri, base64, {
        encoding: FileSystem.EncodingType.Base64,
    });

    let shared = false;
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
        await Sharing.shareAsync(uri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: `Planilha de Rastreabilidade — ${field.nome || 'Talhão'}`,
            UTI: 'org.openxmlformats.spreadsheetml.sheet',
        });
        shared = true;
    }

    return {
        ok: true,
        uri,
        shared,
        sealCode: dossier.integritySeal.shortCode,
    };
}
