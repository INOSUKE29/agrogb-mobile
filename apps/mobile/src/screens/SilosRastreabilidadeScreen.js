import React, { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as Crypto from 'expo-crypto';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getSupabase } from '../services/supabase';
import { showToast } from '../components/ui/Toast';

const SILO_TIPOS = [
    { value: 'CAMARA_FRIA', label: 'Câmara Fria' },
    { value: 'SILO', label: 'Silo' },
    { value: 'GALPAO', label: 'Galpão' },
    { value: 'CLIMATIZADO', label: 'Climatizado' },
];

const UNIDADES = ['cx', 'kg', 'sc', 't'];

const LOTE_STATUS_LIST = [
    'REFRIGERADO',
    'CLIMATIZADO',
    'ARMAZENADO',
    'EXPEDIDO',
    'ENTREGUE',
    'BLOQUEADO',
];

const LOTE_STATUS_META = {
    REFRIGERADO: { label: 'Refrigerado', bg: '#DCFCE7', fg: '#166534', darkBg: '#0F2E1E', darkFg: '#4ADE80' },
    CLIMATIZADO: { label: 'Climatizado', bg: '#CCFBF1', fg: '#115E59', darkBg: '#112A28', darkFg: '#2DD4BF' },
    ARMAZENADO: { label: 'Armazenado', bg: '#E2E8F0', fg: '#334155', darkBg: '#1E293B', darkFg: '#CBD5E1' },
    EXPEDIDO: { label: 'Expedido', bg: '#E0F2FE', fg: '#075985', darkBg: '#132644', darkFg: '#7DD3FC' },
    ENTREGUE: { label: 'Entregue', bg: '#D1FAE5', fg: '#065F46', darkBg: '#0A2E23', darkFg: '#34D399' },
    BLOQUEADO: { label: 'Bloqueado', bg: '#FEE2E2', fg: '#991B1B', darkBg: '#3B1518', darkFg: '#FCA5A5' },
};

const ACTIVE_STOCK_STATUSES = ['REFRIGERADO', 'CLIMATIZADO', 'ARMAZENADO'];

function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateBR(raw) {
    if (!raw) return '-';
    const parts = String(raw).split('T')[0].split('-');
    if (parts.length !== 3) return String(raw);
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function generateSuggestedCode(existingCount) {
    const year = new Date().getFullYear();
    const seq = String(existingCount + 1).padStart(3, '0');
    const suffix = String(Math.floor(10 + Math.random() * 89));
    return `AGB-${year}-${seq}${suffix}`;
}

function isMissingRelationError(err) {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
}

function getSiloTipoLabel(tipo) {
    return SILO_TIPOS.find((t) => t.value === tipo)?.label || tipo || 'Unidade';
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export default function SilosRastreabilidadeScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [activeTab, setActiveTab] = useState('lotes');
    const [silos, setSilos] = useState([]);
    const [lotes, setLotes] = useState([]);
    const [searchText, setSearchText] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal Novo Lote
    const [loteModalVisible, setLoteModalVisible] = useState(false);
    const [loteCodigo, setLoteCodigo] = useState('');
    const [loteCultura, setLoteCultura] = useState('');
    const [loteOrigem, setLoteOrigem] = useState('');
    const [loteData, setLoteData] = useState(getTodayISO());
    const [loteQtd, setLoteQtd] = useState('');
    const [loteUnidade, setLoteUnidade] = useState('cx');
    const [loteSiloUuid, setLoteSiloUuid] = useState('');
    const [loteStatus, setLoteStatus] = useState('REFRIGERADO');
    const [loteDestino, setLoteDestino] = useState('');
    const [loteObs, setLoteObs] = useState('');
    const [savingLote, setSavingLote] = useState(false);

    // Modal Novo Silo
    const [siloModalVisible, setSiloModalVisible] = useState(false);
    const [siloNome, setSiloNome] = useState('');
    const [siloTipo, setSiloTipo] = useState('CAMARA_FRIA');
    const [siloCap, setSiloCap] = useState('');
    const [siloUnidade, setSiloUnidade] = useState('cx');
    const [siloTemp, setSiloTemp] = useState('');
    const [siloUmidade, setSiloUmidade] = useState('');
    const [siloObs, setSiloObs] = useState('');
    const [savingSilo, setSavingSilo] = useState(false);

    const [exportingUuid, setExportingUuid] = useState(null);

    const loadData = useCallback(async () => {
        try {
            const supabase = getSupabase();
            if (!supabase || !user?.id) {
                setOfflineNotice('Sem conexão com a nuvem ou sessão ativa. Conecte-se para sincronizar silos e lotes.');
                setSilos([]);
                setLotes([]);
                return;
            }

            const [silosRes, lotesRes] = await Promise.all([
                supabase
                    .from('silos_armazenagem')
                    .select('*')
                    .eq('is_deleted', 0)
                    .order('nome', { ascending: true }),
                supabase
                    .from('lotes_rastreabilidade')
                    .select('*')
                    .eq('is_deleted', 0)
                    .order('data_colheita', { ascending: false })
                    .order('created_at', { ascending: false }),
            ]);

            if (isMissingRelationError(silosRes.error) || isMissingRelationError(lotesRes.error)) {
                setOfflineNotice(
                    'Aguardando aplicação da migration 20261227000004_silos_rastreabilidade.sql no Supabase.'
                );
                setSilos([]);
                setLotes([]);
                return;
            }

            if (silosRes.error || lotesRes.error) {
                setOfflineNotice('Não foi possível atualizar agora. Verifique sua conexão e puxe para recarregar.');
            } else {
                setOfflineNotice('');
            }

            setSilos(Array.isArray(silosRes.data) ? silosRes.data : []);
            setLotes(Array.isArray(lotesRes.data) ? lotesRes.data : []);
        } catch {
            setOfflineNotice('Modo offline: não foi possível consultar o servidor.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user?.id]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const siloByUuid = useMemo(() => {
        const map = {};
        silos.forEach((s) => {
            map[s.uuid] = s;
        });
        return map;
    }, [silos]);

    const occupancyBySilo = useMemo(() => {
        const map = {};
        lotes.forEach((l) => {
            if (!l.silo_uuid) return;
            if (!ACTIVE_STOCK_STATUSES.includes(l.status)) return;
            map[l.silo_uuid] = (map[l.silo_uuid] || 0) + Number(l.quantidade || 0);
        });
        return map;
    }, [lotes]);

    const kpis = useMemo(() => {
        const activeSilos = silos.filter((s) => s.status === 'ATIVO');
        const primarySilo =
            activeSilos.find((s) => s.temperatura_c !== null && s.temperatura_c !== undefined) ||
            activeSilos[0] ||
            silos[0];

        const totalCap = activeSilos.reduce((acc, s) => acc + Number(s.capacidade_maxima || 0), 0);
        const totalStored = lotes
            .filter((l) => ACTIVE_STOCK_STATUSES.includes(l.status))
            .reduce((acc, l) => acc + Number(l.quantidade || 0), 0);
        const occupancyPct = totalCap > 0 ? Math.min(100, Math.round((totalStored / totalCap) * 100)) : 0;

        return {
            primaryTemp:
                primarySilo && primarySilo.temperatura_c !== null && primarySilo.temperatura_c !== undefined
                    ? `${Number(primarySilo.temperatura_c).toLocaleString('pt-BR')}°C`
                    : '--',
            primaryUmidade:
                primarySilo && primarySilo.umidade_pct !== null && primarySilo.umidade_pct !== undefined
                    ? `${Number(primarySilo.umidade_pct).toLocaleString('pt-BR')}% UR`
                    : primarySilo
                        ? primarySilo.nome
                        : 'Sem unidade',
            occupancyPct,
            totalLotes: lotes.length,
            activeSilosCount: activeSilos.length,
        };
    }, [silos, lotes]);

    const filteredLotes = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        if (!q) return lotes;
        return lotes.filter((l) => {
            const siloName = l.silo_uuid ? siloByUuid[l.silo_uuid]?.nome || '' : '';
            const hay = `${l.codigo_lote} ${l.cultura} ${l.origem_talhao} ${l.destino_comprador || ''} ${siloName}`.toLowerCase();
            return hay.includes(q);
        });
    }, [lotes, searchText, siloByUuid]);

    const filteredSilos = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        if (!q) return silos;
        return silos.filter((s) => `${s.nome} ${s.tipo} ${s.observacao || ''}`.toLowerCase().includes(q));
    }, [silos, searchText]);

    const openNewLoteModal = () => {
        setLoteCodigo(generateSuggestedCode(lotes.length));
        setLoteCultura('');
        setLoteOrigem('');
        setLoteData(getTodayISO());
        setLoteQtd('');
        setLoteUnidade('cx');
        const defaultSilo = silos.find((s) => s.status === 'ATIVO');
        setLoteSiloUuid(defaultSilo ? defaultSilo.uuid : '');
        setLoteStatus('REFRIGERADO');
        setLoteDestino('');
        setLoteObs('');
        setLoteModalVisible(true);
    };

    const handleSaveLote = async () => {
        const cleanCode = loteCodigo.trim().toUpperCase();
        const cleanCultura = loteCultura.trim();
        const cleanOrigem = loteOrigem.trim();
        const qtdNum = Number(String(loteQtd || '0').replace(',', '.'));

        if (cleanCode.length < 3) {
            Alert.alert('Atenção', 'Informe um código de lote válido.');
            return;
        }
        if (cleanCultura.length < 2) {
            Alert.alert('Atenção', 'Informe a cultura/produto.');
            return;
        }
        if (cleanOrigem.length < 2) {
            Alert.alert('Atenção', 'Informe o talhão ou origem do lote.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(loteData.trim())) {
            Alert.alert('Atenção', 'Use a data no formato AAAA-MM-DD (ex.: 2026-12-27).');
            return;
        }
        if (!Number.isFinite(qtdNum) || qtdNum <= 0) {
            Alert.alert('Atenção', 'A quantidade deve ser maior que zero.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor para gravar lotes.');
            return;
        }

        setSavingLote(true);
        try {
            const canonicalPayload = JSON.stringify({
                codigo_lote: cleanCode,
                cultura: cleanCultura,
                origem_talhao: cleanOrigem,
                data_colheita: loteData.trim(),
                quantidade: qtdNum,
                unidade: loteUnidade,
                user_id: user.id,
            });
            const hashSha256 = await Crypto.digestStringAsync(
                Crypto.CryptoDigestAlgorithm.SHA256,
                canonicalPayload
            );

            const { error } = await supabase.from('lotes_rastreabilidade').insert({
                user_id: user.id,
                silo_uuid: loteSiloUuid || null,
                codigo_lote: cleanCode,
                cultura: cleanCultura,
                origem_talhao: cleanOrigem,
                data_colheita: loteData.trim(),
                quantidade: qtdNum,
                unidade: loteUnidade,
                status: loteStatus,
                destino_comprador: loteDestino.trim() || null,
                hash_sha256: hashSha256,
                observacao: loteObs.trim() || null,
                last_updated: new Date().toISOString(),
            });

            if (error) {
                Alert.alert('Erro ao salvar', error.message || 'Não foi possível criar o lote.');
                return;
            }

            setLoteModalVisible(false);
            showToast('Lote criado com selo SHA-256!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao gerar selo e salvar lote.');
        } finally {
            setSavingLote(false);
        }
    };

    const handleMarkShipped = (lote) => {
        Alert.alert(
            'Expedir Lote',
            `Confirmar expedição do lote ${lote.codigo_lote}?`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Expedir',
                    onPress: async () => {
                        const supabase = getSupabase();
                        if (!supabase) return;
                        const { error } = await supabase
                            .from('lotes_rastreabilidade')
                            .update({ status: 'EXPEDIDO', last_updated: new Date().toISOString() })
                            .eq('uuid', lote.uuid);
                        if (error) {
                            Alert.alert('Erro', error.message || 'Falha ao atualizar lote.');
                            return;
                        }
                        showToast(`Lote ${lote.codigo_lote} expedido!`, 'success');
                        loadData();
                    },
                },
            ]
        );
    };

    const handleDeleteLote = (lote) => {
        Alert.alert(
            'Remover Lote',
            `Remover o lote "${lote.codigo_lote}" da lista ativa?`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Remover',
                    style: 'destructive',
                    onPress: async () => {
                        const supabase = getSupabase();
                        if (!supabase) return;
                        const { error } = await supabase
                            .from('lotes_rastreabilidade')
                            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                            .eq('uuid', lote.uuid);
                        if (error) {
                            Alert.alert('Erro', error.message || 'Falha ao remover lote.');
                            return;
                        }
                        showToast('Lote removido.', 'success');
                        loadData();
                    },
                },
            ]
        );
    };

    const handleExportPdf = async (lote) => {
        setExportingUuid(lote.uuid);
        try {
            const siloName = lote.silo_uuid ? siloByUuid[lote.silo_uuid]?.nome || 'Não vinculado' : 'Não vinculado';
            const statusLabel = LOTE_STATUS_META[lote.status]?.label || lote.status;
            const emittedAt = new Date().toLocaleString('pt-BR');

            const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: Arial, sans-serif; color: #0F172A; margin: 0; padding: 24px; }
  .header { background: #166534; color: #FFFFFF; padding: 20px 24px; border-radius: 12px; }
  .header h1 { margin: 0 0 6px 0; font-size: 20px; }
  .header p { margin: 0; font-size: 12px; opacity: 0.92; }
  .card { margin-top: 18px; border: 1px solid #CBD5E1; border-radius: 10px; padding: 16px 20px; }
  .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #E2E8F0; font-size: 13px; }
  .row:last-child { border-bottom: none; }
  .label { font-weight: bold; color: #475569; }
  .value { color: #0F172A; text-align: right; max-width: 60%; }
  .seal { margin-top: 18px; background: #F0FDF4; border: 1px solid #86EFAC; border-radius: 10px; padding: 14px 18px; }
  .seal h3 { margin: 0 0 8px 0; font-size: 13px; color: #166534; }
  .hash { font-family: monospace; font-size: 11px; word-break: break-all; color: #0F172A; }
  .footer { margin-top: 22px; font-size: 11px; color: #64748B; text-align: center; }
</style>
</head>
<body>
  <div class="header">
    <h1>AgroGB — Etiqueta e Dossiê de Rastreabilidade</h1>
    <p>Lote ${escapeHtml(lote.codigo_lote)} • Emitido em ${escapeHtml(emittedAt)}</p>
  </div>
  <div class="card">
    <div class="row"><span class="label">Código do Lote</span><span class="value">${escapeHtml(lote.codigo_lote)}</span></div>
    <div class="row"><span class="label">Cultura / Produto</span><span class="value">${escapeHtml(lote.cultura)}</span></div>
    <div class="row"><span class="label">Origem / Talhão</span><span class="value">${escapeHtml(lote.origem_talhao)}</span></div>
    <div class="row"><span class="label">Data da Colheita</span><span class="value">${escapeHtml(formatDateBR(lote.data_colheita))}</span></div>
    <div class="row"><span class="label">Quantidade</span><span class="value">${escapeHtml(Number(lote.quantidade || 0).toLocaleString('pt-BR'))} ${escapeHtml(lote.unidade)}</span></div>
    <div class="row"><span class="label">Unidade de Armazenagem</span><span class="value">${escapeHtml(siloName)}</span></div>
    <div class="row"><span class="label">Status</span><span class="value">${escapeHtml(statusLabel)}</span></div>
    <div class="row"><span class="label">Destino / Comprador</span><span class="value">${escapeHtml(lote.destino_comprador || '-')}</span></div>
    ${lote.observacao ? `<div class="row"><span class="label">Observação</span><span class="value">${escapeHtml(lote.observacao)}</span></div>` : ''}
  </div>
  <div class="seal">
    <h3>Selo de Integridade Criptográfica (SHA-256)</h3>
    <div class="hash">${escapeHtml(lote.hash_sha256 || 'Não calculado')}</div>
  </div>
  <div class="footer">Documento gerado localmente pelo aplicativo AgroGB Mobile.</div>
</body>
</html>`;

            const { uri } = await Print.printToFileAsync({ html });
            const canShare = await Sharing.isAvailableAsync();
            if (canShare) {
                await Sharing.shareAsync(uri, {
                    mimeType: 'application/pdf',
                    dialogTitle: `Etiqueta AgroGB — ${lote.codigo_lote}`,
                    UTI: 'com.adobe.pdf',
                });
            } else {
                Alert.alert('PDF Gerado', `Arquivo salvo em:\n${uri}`);
            }
        } catch (err) {
            Alert.alert('Erro ao gerar PDF', err?.message || 'Não foi possível exportar a etiqueta.');
        } finally {
            setExportingUuid(null);
        }
    };

    const openNewSiloModal = () => {
        setSiloNome('');
        setSiloTipo('CAMARA_FRIA');
        setSiloCap('');
        setSiloUnidade('cx');
        setSiloTemp('');
        setSiloUmidade('');
        setSiloObs('');
        setSiloModalVisible(true);
    };

    const handleSaveSilo = async () => {
        const cleanNome = siloNome.trim().toUpperCase();
        const capNum = Number(String(siloCap || '0').replace(',', '.'));
        const tempNum = siloTemp.trim() ? Number(siloTemp.replace(',', '.')) : null;
        const umiNum = siloUmidade.trim() ? Number(siloUmidade.replace(',', '.')) : null;

        if (cleanNome.length < 2) {
            Alert.alert('Atenção', 'Informe o nome da unidade (ex.: CÂMARA FRIA 01).');
            return;
        }
        if (!Number.isFinite(capNum) || capNum < 0) {
            Alert.alert('Atenção', 'Capacidade máxima inválida.');
            return;
        }
        if (tempNum !== null && !Number.isFinite(tempNum)) {
            Alert.alert('Atenção', 'Temperatura inválida.');
            return;
        }
        if (umiNum !== null && (!Number.isFinite(umiNum) || umiNum < 0 || umiNum > 100)) {
            Alert.alert('Atenção', 'Umidade deve ficar entre 0% e 100%.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'Conecte-se ao servidor para cadastrar unidades.');
            return;
        }

        setSavingSilo(true);
        try {
            const { error } = await supabase.from('silos_armazenagem').insert({
                user_id: user.id,
                nome: cleanNome,
                tipo: siloTipo,
                capacidade_maxima: capNum,
                unidade: siloUnidade,
                temperatura_c: tempNum,
                umidade_pct: umiNum,
                status: 'ATIVO',
                observacao: siloObs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao cadastrar unidade.');
                return;
            }
            setSiloModalVisible(false);
            showToast('Unidade de armazenagem cadastrada!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar unidade.');
        } finally {
            setSavingSilo(false);
        }
    };

    const handleDeleteSilo = (silo) => {
        Alert.alert(
            'Remover Unidade',
            `Remover "${silo.nome}"? Os lotes vinculados continuarão salvos.`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Remover',
                    style: 'destructive',
                    onPress: async () => {
                        const supabase = getSupabase();
                        if (!supabase) return;
                        const { error } = await supabase
                            .from('silos_armazenagem')
                            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                            .eq('uuid', silo.uuid);
                        if (error) {
                            Alert.alert('Erro', error.message || 'Falha ao remover unidade.');
                            return;
                        }
                        showToast('Unidade removida.', 'success');
                        loadData();
                    },
                },
            ]
        );
    };

    const renderLoteItem = ({ item }) => {
        const meta = LOTE_STATUS_META[item.status] || LOTE_STATUS_META.ARMAZENADO;
        const badgeBg = isDark ? meta.darkBg : meta.bg;
        const badgeFg = isDark ? meta.darkFg : meta.fg;
        const siloName = item.silo_uuid ? siloByUuid[item.silo_uuid]?.nome : null;
        const isShipped = item.status === 'EXPEDIDO' || item.status === 'ENTREGUE';

        return (
            <View
                style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                ]}
            >
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.codeText, { color: colors.primary }]}>
                            {item.codigo_lote}
                        </Text>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>
                            {item.cultura}
                        </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.statusText, { color: badgeFg }]}>{meta.label}</Text>
                    </View>
                </View>

                <View style={styles.metaGrid}>
                    <View style={styles.metaRow}>
                        <Ionicons name="leaf-outline" size={14} color={colors.textSecondary} />
                        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                            Origem: <Text style={{ color: colors.text, fontWeight: '700' }}>{item.origem_talhao}</Text>
                        </Text>
                    </View>
                    <View style={styles.metaRow}>
                        <Ionicons name="calendar-outline" size={14} color={colors.textSecondary} />
                        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                            Colheita: <Text style={{ color: colors.text, fontWeight: '700' }}>{formatDateBR(item.data_colheita)}</Text>
                        </Text>
                    </View>
                    <View style={styles.metaRow}>
                        <Ionicons name="cube-outline" size={14} color={colors.textSecondary} />
                        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                            Qtd: <Text style={{ color: colors.text, fontWeight: '700' }}>{Number(item.quantidade || 0).toLocaleString('pt-BR')} {item.unidade}</Text>
                            {siloName ? `  •  ${siloName}` : ''}
                        </Text>
                    </View>
                    {item.destino_comprador ? (
                        <View style={styles.metaRow}>
                            <Ionicons name="navigate-outline" size={14} color={colors.textSecondary} />
                            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                                Destino: <Text style={{ color: colors.text, fontWeight: '700' }}>{item.destino_comprador}</Text>
                            </Text>
                        </View>
                    ) : null}
                </View>

                <View
                    style={[
                        styles.hashBox,
                        {
                            backgroundColor: isDark ? '#0B1F15' : '#F0FDF4',
                            borderColor: isDark ? '#1E5631' : '#BBF7D0',
                        },
                    ]}
                >
                    <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
                    <Text numberOfLines={1} style={[styles.hashText, { color: isDark ? '#86EFAC' : '#166534' }]}>
                        SHA-256: {item.hash_sha256 ? `${item.hash_sha256.slice(0, 22)}...${item.hash_sha256.slice(-8)}` : 'Pendente'}
                    </Text>
                </View>

                <View style={styles.cardActions}>
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                        onPress={() => handleExportPdf(item)}
                        disabled={exportingUuid === item.uuid}
                    >
                        {exportingUuid === item.uuid ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                            <>
                                <Ionicons name="share-outline" size={16} color="#FFFFFF" />
                                <Text style={styles.actionBtnLightText}>PDF / Etiqueta</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    {!isShipped ? (
                        <TouchableOpacity
                            style={[
                                styles.actionBtnOutline,
                                { borderColor: colors.border, backgroundColor: colors.background },
                            ]}
                            onPress={() => handleMarkShipped(item)}
                        >
                            <Ionicons name="send-outline" size={15} color={colors.text} />
                            <Text style={[styles.actionBtnDarkText, { color: colors.text }]}>Expedir</Text>
                        </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                        style={[
                            styles.iconDeleteBtn,
                            { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' },
                        ]}
                        accessibilityLabel="Remover lote"
                        onPress={() => handleDeleteLote(item)}
                    >
                        <Ionicons name="trash-outline" size={18} color={isDark ? '#FCA5A5' : '#DC2626'} />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    const renderSiloItem = ({ item }) => {
        const cap = Number(item.capacidade_maxima || 0);
        const stored = occupancyBySilo[item.uuid] || 0;
        const pct = cap > 0 ? Math.min(100, Math.round((stored / cap) * 100)) : 0;
        const barColor = pct >= 90 ? '#DC2626' : pct >= 70 ? '#D97706' : colors.primary;

        return (
            <View
                style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border },
                ]}
            >
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>{item.nome}</Text>
                        <Text style={[styles.subText, { color: colors.textSecondary }]}>
                            {getSiloTipoLabel(item.tipo)} • {item.status}
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={[
                            styles.iconDeleteBtn,
                            { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' },
                        ]}
                        accessibilityLabel="Remover unidade"
                        onPress={() => handleDeleteSilo(item)}
                    >
                        <Ionicons name="trash-outline" size={18} color={isDark ? '#FCA5A5' : '#DC2626'} />
                    </TouchableOpacity>
                </View>

                <View style={styles.siloStatsRow}>
                    <View style={[styles.siloStatPill, { backgroundColor: colors.background }]}>
                        <Ionicons name="thermometer-outline" size={15} color={colors.primary} />
                        <Text style={[styles.siloStatText, { color: colors.text }]}>
                            {item.temperatura_c !== null && item.temperatura_c !== undefined
                                ? `${Number(item.temperatura_c).toLocaleString('pt-BR')}°C`
                                : '--'}
                        </Text>
                    </View>
                    <View style={[styles.siloStatPill, { backgroundColor: colors.background }]}>
                        <Ionicons name="water-outline" size={15} color={colors.primary} />
                        <Text style={[styles.siloStatText, { color: colors.text }]}>
                            {item.umidade_pct !== null && item.umidade_pct !== undefined
                                ? `${Number(item.umidade_pct).toLocaleString('pt-BR')}% UR`
                                : '--'}
                        </Text>
                    </View>
                </View>

                <View style={styles.occWrap}>
                    <View style={styles.occLabelRow}>
                        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                            Ocupação: {stored.toLocaleString('pt-BR')} / {cap.toLocaleString('pt-BR')} {item.unidade}
                        </Text>
                        <Text style={[styles.occPct, { color: barColor }]}>{pct}%</Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0' }]}>
                        <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: barColor }]} />
                    </View>
                </View>

                {item.observacao ? (
                    <Text style={[styles.obsText, { color: colors.textSecondary }]}>{item.observacao}</Text>
                ) : null}
            </View>
        );
    };

    const listHeader = (
        <View style={styles.headerContent}>
            {offlineNotice ? (
                <View
                    style={[
                        styles.noticeBanner,
                        {
                            backgroundColor: isDark ? '#2E230F' : '#FEF3C7',
                            borderColor: isDark ? '#78350F' : '#FCD34D',
                        },
                    ]}
                >
                    <Ionicons
                        name="warning-outline"
                        size={18}
                        color={isDark ? '#FBBF24' : '#92400E'}
                    />
                    <Text
                        style={[
                            styles.noticeText,
                            { color: isDark ? '#FDE68A' : '#92400E' },
                        ]}
                    >
                        {offlineNotice}
                    </Text>
                </View>
            ) : null}

            {/* KPIs Reais */}
            <View style={styles.kpiRow}>
                <View
                    style={[
                        styles.kpiCard,
                        { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                >
                    <Ionicons name="thermometer-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiValue, { color: colors.text }]}>{kpis.primaryTemp}</Text>
                    <Text numberOfLines={1} style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                        {kpis.primaryUmidade}
                    </Text>
                </View>
                <View
                    style={[
                        styles.kpiCard,
                        { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                >
                    <Ionicons name="pie-chart-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiValue, { color: colors.text }]}>{kpis.occupancyPct}%</Text>
                    <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                        Ocupação ({kpis.totalLotes} lotes)
                    </Text>
                </View>
            </View>

            {/* Abas */}
            <View
                style={[
                    styles.tabsWrap,
                    { backgroundColor: colors.card, borderColor: colors.border },
                ]}
            >
                <TouchableOpacity
                    style={[
                        styles.tabBtn,
                        activeTab === 'lotes' && { backgroundColor: colors.primary },
                    ]}
                    onPress={() => setActiveTab('lotes')}
                >
                    <Ionicons
                        name="qr-code-outline"
                        size={16}
                        color={activeTab === 'lotes' ? '#FFFFFF' : colors.textSecondary}
                    />
                    <Text
                        style={[
                            styles.tabText,
                            { color: activeTab === 'lotes' ? '#FFFFFF' : colors.textSecondary },
                        ]}
                    >
                        Lotes & Selo ({lotes.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[
                        styles.tabBtn,
                        activeTab === 'silos' && { backgroundColor: colors.primary },
                    ]}
                    onPress={() => setActiveTab('silos')}
                >
                    <Ionicons
                        name="business-outline"
                        size={16}
                        color={activeTab === 'silos' ? '#FFFFFF' : colors.textSecondary}
                    />
                    <Text
                        style={[
                            styles.tabText,
                            { color: activeTab === 'silos' ? '#FFFFFF' : colors.textSecondary },
                        ]}
                    >
                        Silos ({silos.length})
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Busca (INPUT_HIGH_CONTRAST_LOCK) */}
            <View style={styles.searchWrap}>
                <Ionicons name="search-outline" size={18} color="#64748B" style={styles.searchIcon} />
                <TextInput
                    style={styles.searchInput}
                    value={searchText}
                    onChangeText={setSearchText}
                    placeholder={activeTab === 'lotes' ? 'Buscar lote, cultura ou origem...' : 'Buscar silo ou câmara...'}
                    placeholderTextColor="#64748B"
                />
            </View>
        </View>
    );

    const activeData = activeTab === 'lotes' ? filteredLotes : filteredSilos;

    return (
        <View style={[styles.root, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" />

            {/* Hero Gradiente + Onda */}
            <LinearGradient
                colors={colors.heroGradient}
                style={[styles.hero, { paddingTop: Math.max(insets.top, 12) + 8 }]}
            >
                <View style={styles.heroRow}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => navigation.goBack()}
                        accessibilityLabel="Voltar"
                    >
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>Silos e Rastreabilidade</Text>
                        <Text style={styles.heroSubtitle}>
                            Armazenagem, lotes e selo SHA-256
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={activeTab === 'lotes' ? openNewLoteModal : openNewSiloModal}
                        accessibilityLabel={activeTab === 'lotes' ? 'Novo lote' : 'Novo silo'}
                    >
                        <Ionicons name="add" size={24} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>

                <Svg width="100%" height={24} viewBox="0 0 1440 48" preserveAspectRatio="none" style={styles.wave}>
                    <Path
                        d="M0,24 C360,52 1080,-4 1440,24 L1440,48 L0,48 Z"
                        fill={colors.background}
                    />
                </Svg>
            </LinearGradient>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                        Carregando armazenagem...
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={activeData}
                    keyExtractor={(item) => item.uuid}
                    renderItem={activeTab === 'lotes' ? renderLoteItem : renderSiloItem}
                    ListHeaderComponent={listHeader}
                    contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 84 }]}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => {
                                setRefreshing(true);
                                loadData();
                            }}
                            tintColor={colors.primary}
                        />
                    }
                    ListEmptyComponent={
                        <View
                            style={[
                                styles.emptyBox,
                                { backgroundColor: colors.card, borderColor: colors.border },
                            ]}
                        >
                            <Ionicons
                                name={activeTab === 'lotes' ? 'qr-code-outline' : 'business-outline'}
                                size={36}
                                color={colors.textSecondary}
                            />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>
                                {activeTab === 'lotes'
                                    ? 'Nenhum lote encontrado'
                                    : 'Nenhuma unidade cadastrada'}
                            </Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                {activeTab === 'lotes'
                                    ? 'Toque no botão + para gerar um lote com selo SHA-256.'
                                    : 'Toque no botão + para cadastrar um silo ou câmara fria.'}
                            </Text>
                        </View>
                    }
                />
            )}

            {/* FAB */}
            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={activeTab === 'lotes' ? openNewLoteModal : openNewSiloModal}
                accessibilityLabel={activeTab === 'lotes' ? 'Novo Lote Rastreável' : 'Novo Silo ou Câmara'}
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Modal Novo Lote */}
            <Modal visible={loteModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>
                                Novo Lote Rastreável
                            </Text>
                            <TouchableOpacity onPress={() => setLoteModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <Text style={[styles.label, { color: colors.text }]}>Código do Lote *</Text>
                            <TextInput
                                style={styles.input}
                                value={loteCodigo}
                                onChangeText={setLoteCodigo}
                                placeholder="AGB-2026-001"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Cultura / Produto *</Text>
                            <TextInput
                                style={styles.input}
                                value={loteCultura}
                                onChangeText={setLoteCultura}
                                placeholder="Ex.: Morango Camarosa"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Origem / Talhão *</Text>
                            <TextInput
                                style={styles.input}
                                value={loteOrigem}
                                onChangeText={setLoteOrigem}
                                placeholder="Ex.: Estufa 02 - Setor Sul"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Data da Colheita (AAAA-MM-DD) *</Text>
                            <TextInput
                                style={styles.input}
                                value={loteData}
                                onChangeText={setLoteData}
                                placeholder="2026-12-27"
                                placeholderTextColor="#64748B"
                            />

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Quantidade *</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={loteQtd}
                                        onChangeText={setLoteQtd}
                                        keyboardType="decimal-pad"
                                        placeholder="0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Unidade</Text>
                                    <View style={styles.chipsRow}>
                                        {UNIDADES.map((u) => (
                                            <TouchableOpacity
                                                key={u}
                                                style={[
                                                    styles.chip,
                                                    {
                                                        borderColor: loteUnidade === u ? colors.primary : colors.border,
                                                        backgroundColor: loteUnidade === u ? colors.primary : colors.background,
                                                    },
                                                ]}
                                                onPress={() => setLoteUnidade(u)}
                                            >
                                                <Text style={{ color: loteUnidade === u ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                                    {u}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            </View>

                            {silos.length > 0 ? (
                                <>
                                    <Text style={[styles.label, { color: colors.text }]}>Silo / Câmara</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                        <TouchableOpacity
                                            style={[
                                                styles.chipWide,
                                                {
                                                    borderColor: !loteSiloUuid ? colors.primary : colors.border,
                                                    backgroundColor: !loteSiloUuid ? colors.primary : colors.background,
                                                },
                                            ]}
                                            onPress={() => setLoteSiloUuid('')}
                                        >
                                            <Text style={{ color: !loteSiloUuid ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                                Sem vínculo
                                            </Text>
                                        </TouchableOpacity>
                                        {silos.map((s) => (
                                            <TouchableOpacity
                                                key={s.uuid}
                                                style={[
                                                    styles.chipWide,
                                                    {
                                                        borderColor: loteSiloUuid === s.uuid ? colors.primary : colors.border,
                                                        backgroundColor: loteSiloUuid === s.uuid ? colors.primary : colors.background,
                                                    },
                                                ]}
                                                onPress={() => setLoteSiloUuid(s.uuid)}
                                            >
                                                <Text style={{ color: loteSiloUuid === s.uuid ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                                    {s.nome}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>
                                </>
                            ) : null}

                            <Text style={[styles.label, { color: colors.text }]}>Status</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                {LOTE_STATUS_LIST.map((st) => (
                                    <TouchableOpacity
                                        key={st}
                                        style={[
                                            styles.chipWide,
                                            {
                                                borderColor: loteStatus === st ? colors.primary : colors.border,
                                                backgroundColor: loteStatus === st ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setLoteStatus(st)}
                                    >
                                        <Text style={{ color: loteStatus === st ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {LOTE_STATUS_META[st].label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <Text style={[styles.label, { color: colors.text }]}>Destino / Comprador</Text>
                            <TextInput
                                style={styles.input}
                                value={loteDestino}
                                onChangeText={setLoteDestino}
                                placeholder="Ex.: CEAGESP Box 14"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                                value={loteObs}
                                onChangeText={setLoteObs}
                                placeholder="Notas de qualidade ou logística..."
                                placeholderTextColor="#64748B"
                                multiline
                            />

                            <TouchableOpacity
                                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                                onPress={handleSaveLote}
                                disabled={savingLote}
                            >
                                {savingLote ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitBtnText}>Gerar Selo SHA-256 e Salvar</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Modal Novo Silo */}
            <Modal visible={siloModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>
                                Novo Silo / Câmara
                            </Text>
                            <TouchableOpacity onPress={() => setSiloModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <Text style={[styles.label, { color: colors.text }]}>Nome da Unidade *</Text>
                            <TextInput
                                style={styles.input}
                                value={siloNome}
                                onChangeText={setSiloNome}
                                placeholder="Ex.: CÂMARA FRIA 01"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Tipo</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                {SILO_TIPOS.map((t) => (
                                    <TouchableOpacity
                                        key={t.value}
                                        style={[
                                            styles.chipWide,
                                            {
                                                borderColor: siloTipo === t.value ? colors.primary : colors.border,
                                                backgroundColor: siloTipo === t.value ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setSiloTipo(t.value)}
                                    >
                                        <Text style={{ color: siloTipo === t.value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {t.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Capacidade Máx.</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={siloCap}
                                        onChangeText={setSiloCap}
                                        keyboardType="decimal-pad"
                                        placeholder="1000"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Unidade</Text>
                                    <View style={styles.chipsRow}>
                                        {UNIDADES.map((u) => (
                                            <TouchableOpacity
                                                key={u}
                                                style={[
                                                    styles.chip,
                                                    {
                                                        borderColor: siloUnidade === u ? colors.primary : colors.border,
                                                        backgroundColor: siloUnidade === u ? colors.primary : colors.background,
                                                    },
                                                ]}
                                                onPress={() => setSiloUnidade(u)}
                                            >
                                                <Text style={{ color: siloUnidade === u ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                                    {u}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            </View>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Temperatura (°C)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={siloTemp}
                                        onChangeText={setSiloTemp}
                                        keyboardType="numbers-and-punctuation"
                                        placeholder="Ex.: 2.5"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Umidade (% UR)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={siloUmidade}
                                        onChangeText={setSiloUmidade}
                                        keyboardType="decimal-pad"
                                        placeholder="Ex.: 88"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                                value={siloObs}
                                onChangeText={setSiloObs}
                                placeholder="Sensor, setor, observações..."
                                placeholderTextColor="#64748B"
                                multiline
                            />

                            <TouchableOpacity
                                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                                onPress={handleSaveSilo}
                                disabled={savingSilo}
                            >
                                {savingSilo ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitBtnText}>Salvar Unidade</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    hero: { paddingHorizontal: 16, paddingBottom: 24, position: 'relative' },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    backBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    heroSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
    wave: { position: 'absolute', bottom: -1, left: 0, right: 0 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    loadingText: { fontSize: 14, fontWeight: '600' },
    listContent: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    headerContent: { gap: 12, marginBottom: 4 },
    noticeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    noticeText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: {
        flex: 1,
        borderRadius: 14,
        borderWidth: 1,
        paddingVertical: 14,
        paddingHorizontal: 12,
        alignItems: 'center',
        gap: 4,
    },
    kpiValue: { fontSize: 22, fontWeight: '800' },
    kpiLabel: { fontSize: 12, fontWeight: '600' },
    tabsWrap: {
        flexDirection: 'row',
        padding: 4,
        borderRadius: 14,
        borderWidth: 1,
        gap: 4,
    },
    tabBtn: {
        flex: 1,
        minHeight: 44,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    tabText: { fontSize: 13, fontWeight: '800' },
    searchWrap: { position: 'relative', justifyContent: 'center' },
    searchIcon: { position: 'absolute', left: 14, zIndex: 1 },
    searchInput: {
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingLeft: 42,
        paddingRight: 14,
        fontSize: 16,
    },
    card: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 14,
        gap: 10,
    },
    cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    codeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
    cardTitle: { fontSize: 16, fontWeight: '800', marginTop: 2 },
    subText: { fontSize: 13, fontWeight: '600', marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    statusText: { fontSize: 11, fontWeight: '800' },
    metaGrid: { gap: 5 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    metaText: { fontSize: 13, flex: 1 },
    hashBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
    },
    hashText: { flex: 1, fontSize: 12, fontWeight: '700' },
    cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    actionBtn: {
        flex: 1,
        minHeight: 48,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    actionBtnLightText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    actionBtnOutline: {
        minHeight: 48,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    actionBtnDarkText: { fontSize: 14, fontWeight: '800' },
    iconDeleteBtn: {
        width: 48,
        height: 48,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    siloStatsRow: { flexDirection: 'row', gap: 10 },
    siloStatPill: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 10,
    },
    siloStatText: { fontSize: 14, fontWeight: '800' },
    occWrap: { gap: 6 },
    occLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    occPct: { fontSize: 14, fontWeight: '800' },
    progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 4 },
    obsText: { fontSize: 13, fontStyle: 'italic' },
    emptyBox: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 28,
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800' },
    emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
    fab: {
        position: 'absolute',
        right: 18,
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 5,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'flex-end',
    },
    modalSheet: {
        maxHeight: '90%',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingTop: 16,
        paddingHorizontal: 18,
        paddingBottom: 24,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: '800' },
    modalClose: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    formBody: { gap: 10, paddingBottom: 16 },
    label: { fontSize: 13, fontWeight: '700', marginTop: 4 },
    input: {
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 16,
    },
    rowTwo: { flexDirection: 'row', gap: 10 },
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chipsScroll: { gap: 8, paddingVertical: 2 },
    chip: {
        minWidth: 44,
        minHeight: 48,
        borderRadius: 10,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
    },
    chipWide: {
        minHeight: 44,
        borderRadius: 10,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
    },
    submitBtn: {
        minHeight: 52,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 12,
    },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
