import React, { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Sprout,
  Clock,
  Check,
  CheckCheck,
  Filter,
  Send,
  Plus,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useNotifications } from '../../contexts/NotificationContext';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { formatReadReceiptDesktop } from '../../services/NotificationWriterService';

type FilterType = 'all' | 'unread' | 'alerts' | 'recommendations' | 'applications' | 'sent';

interface LinkedClientOption {
  id: string;
  nome: string;
}

export const NotificacoesFullScreen: React.FC = () => {
  const { user, role, activeMode } = useAuth();
  const {
    notifications,
    sentNotifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    sendNotification,
    refreshNotifications,
  } = useNotifications();

  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [clients, setClients] = useState<LinkedClientOption[]>([]);
  const [recipientId, setRecipientId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const isAgronomoOrAdmin =
    String(activeMode || '').toUpperCase() === 'AGRONOMO' ||
    String(role || '').toUpperCase() === 'AGRONOMO' ||
    String(role || '').toUpperCase() === 'ADMIN';

  const loadLinkedClients = useCallback(async () => {
    if (!isAgronomoOrAdmin || !user?.id) return;
    try {
      const { data: linkRows } = await supabase
        .from('agronomist_client_links')
        .select('client_id, status')
        .eq('agronomist_id', user.id);

      const ids = (linkRows || [])
        .filter((r: { client_id?: string; status?: string }) => String(r.status || '').toUpperCase() === 'ACTIVE' && r.client_id)
        .map((r: { client_id: string }) => String(r.client_id));

      if (ids.length === 0) {
        setClients([]);
        return;
      }

      const { data: profs } = await supabase
        .from('profiles')
        .select('id, nome_completo, full_name')
        .in('id', ids);

      const list = ((profs || []) as Array<{ id: string; nome_completo?: string; full_name?: string }>).map((p) => ({
        id: String(p.id),
        nome: p.nome_completo || p.full_name || 'Produtor vinculado',
      }));
      setClients(list);
      if (list.length > 0 && !recipientId) {
        setRecipientId(list[0].id);
      }
    } catch {
      setClients([]);
    }
  }, [isAgronomoOrAdmin, user?.id, recipientId]);

  useEffect(() => {
    refreshNotifications();
    loadLinkedClients();
  }, [refreshNotifications, loadLinkedClients]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !message.trim()) {
      toast.error('Selecione o produtor e escreva uma mensagem.');
      return;
    }
    setSending(true);
    try {
      const res = await sendNotification({
        recipientId,
        title: title.trim() || 'Recado do Agrônomo',
        message: message.trim(),
        type: 'info',
        category: 'MESSAGE',
        link: 'NotificacoesAlertas',
      });
      if (!res.success) {
        toast.error(res.error || 'Erro ao enviar recado.');
        return;
      }
      toast.success('Recado enviado!');
      setTitle('');
      setMessage('');
      setComposeOpen(false);
      setActiveFilter('sent');
    } finally {
      setSending(false);
    }
  };

  const formatTimestamp = (raw?: string | null) => {
    if (!raw) return 'Agora';
    try {
      return new Date(raw).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return String(raw).slice(0, 16);
    }
  };

  const filteredInbox = notifications.filter((n) => {
    const cat = String(n.category || '').toUpperCase();
    const tp = String(n.type || '').toLowerCase();
    if (activeFilter === 'unread') return !n.is_read;
    if (activeFilter === 'alerts') return tp === 'alert' || tp === 'warning' || tp === 'error';
    if (activeFilter === 'recommendations') return tp === 'recommendation' || cat.includes('RECOMMENDATION');
    if (activeFilter === 'applications') return tp === 'application' || cat.includes('APLICACAO');
    return true;
  });

  const getIcon = (type: string, category?: string) => {
    const cat = String(category || '').toUpperCase();
    if (type === 'recommendation' || cat.includes('RECOMMENDATION')) {
      return <CheckCircle2 className="w-5 h-5 text-[#10B981]" />;
    }
    if (type === 'application' || cat.includes('APLICACAO')) {
      return <Sprout className="w-5 h-5 text-emerald-400" />;
    }
    if (type === 'warning' || type === 'alert' || type === 'error') {
      return <AlertTriangle className="w-5 h-5 text-amber-400" />;
    }
    return <Bell className="w-5 h-5 text-blue-400" />;
  };

  const filterChips: Array<{ id: FilterType; label: string }> = [
    { id: 'all', label: 'Todas' },
    { id: 'unread', label: `Não Lidas${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
    { id: 'alerts', label: 'Alertas' },
    { id: 'recommendations', label: 'Recomendações' },
    { id: 'applications', label: 'Aplicações' },
    { id: 'sent', label: `Enviados (Recibo)${sentNotifications.length > 0 ? ` (${sentNotifications.length})` : ''}` },
  ];

  return (
    <div className="min-h-screen bg-[#0a192f] text-gray-100 p-8">
      {/* Header */}
      <div className="max-w-5xl mx-auto mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-[rgba(16,185,129,0.1)] rounded-xl border border-[rgba(16,185,129,0.2)]">
            <Bell className="w-8 h-8 text-[#10B981]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Central de Notificações</h1>
            <p className="text-sm text-gray-400 mt-1">
              Alertas reais, avisos de aplicação e recibos de leitura (v2_notifications).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isAgronomoOrAdmin && (
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-[#10B981] hover:bg-emerald-500 text-white rounded-lg text-sm font-bold transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo Recado
            </button>
          )}
          {activeFilter !== 'sent' && unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="flex items-center gap-2 px-4 py-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.1)] rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Marcar todas como lidas
            </button>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto">
        {/* Filters */}
        <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
          <Filter className="w-4 h-4 text-gray-400 mr-2 shrink-0" />
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveFilter(chip.id)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeFilter === chip.id
                  ? 'bg-[#10B981] text-white'
                  : 'bg-[rgba(255,255,255,0.05)] text-gray-400 hover:text-gray-200 hover:bg-[rgba(255,255,255,0.1)]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Sent with Read Receipt (KrishiVoice model) */}
        {activeFilter === 'sent' ? (
          <div className="flex flex-col gap-4">
            {sentNotifications.length === 0 ? (
              <div className="text-center py-16 bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] rounded-2xl">
                <Send className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-300">Nenhum recado enviado</h3>
                <p className="text-sm text-gray-500 mt-2">
                  Recados enviados no caderno, visitas ou recomendações aparecerão aqui com recibo de leitura.
                </p>
              </div>
            ) : (
              sentNotifications.map((sent) => {
                const receipt = formatReadReceiptDesktop(sent.is_read, sent.read_at);
                return (
                  <div
                    key={sent.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border ${
                      receipt.read
                        ? 'bg-[rgba(16,185,129,0.06)] border-[rgba(16,185,129,0.25)]'
                        : 'bg-[rgba(245,158,11,0.06)] border-[rgba(245,158,11,0.25)]'
                    }`}
                  >
                    <div className="flex items-start gap-4 flex-1">
                      <div className="p-3 rounded-full bg-[rgba(255,255,255,0.08)] shrink-0">
                        {receipt.read ? (
                          <CheckCheck className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <Send className="w-5 h-5 text-amber-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <h4 className="text-base font-semibold text-white">{sent.title}</h4>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-gray-300">
                            Para: {sent.recipient_name || 'Produtor vinculado'}
                          </span>
                        </div>
                        <p className="text-sm text-gray-300 leading-relaxed mb-2">{sent.message}</p>
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          <Clock className="w-3.5 h-3.5" />
                          Enviado em {formatTimestamp(sent.created_at)}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${
                        receipt.read
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {receipt.read ? <CheckCheck className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                      {receipt.label}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredInbox.length === 0 ? (
              <div className="text-center py-16 bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] rounded-2xl">
                <Bell className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-300">Nenhuma notificação encontrada</h3>
                <p className="text-sm text-gray-500 mt-2">Tudo em dia por aqui.</p>
              </div>
            ) : (
              filteredInbox.map((notification) => (
                <div
                  key={notification.id}
                  className={`group relative flex flex-col sm:flex-row gap-4 p-5 rounded-2xl transition-all duration-300 ${
                    notification.is_read
                      ? 'bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]'
                      : 'bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.2)] shadow-[0_0_15px_rgba(16,185,129,0.05)]'
                  } hover:bg-[rgba(255,255,255,0.06)]`}
                >
                  {!notification.is_read && (
                    <div className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-3 h-3 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]"></div>
                  )}

                  <div className="flex items-start gap-4 flex-1">
                    <div className={`p-3 rounded-full shrink-0 ${
                      notification.is_read ? 'bg-[rgba(255,255,255,0.05)]' : 'bg-[rgba(255,255,255,0.1)]'
                    }`}>
                      {getIcon(notification.type, notification.category)}
                    </div>

                    <div className="flex-1">
                      <h4 className={`text-base font-semibold mb-1 ${notification.is_read ? 'text-gray-300' : 'text-white'}`}>
                        {notification.title}
                      </h4>
                      <p className="text-sm text-gray-400 leading-relaxed mb-3">
                        {notification.message}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        {formatTimestamp(notification.created_at)}
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:justify-center gap-2 border-t border-[rgba(255,255,255,0.05)] sm:border-t-0 sm:border-l pt-4 sm:pt-0 sm:pl-4 mt-4 sm:mt-0">
                    {!notification.is_read ? (
                      <button
                        type="button"
                        onClick={() => markAsRead(notification.id)}
                        className="p-2 text-gray-400 hover:text-[#10B981] hover:bg-[rgba(16,185,129,0.1)] rounded-lg transition-colors cursor-pointer"
                        title="Marcar como lida"
                      >
                        <Check className="w-5 h-5" />
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-emerald-400/80">Lida</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Modal Novo Recado */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0f223d] border border-white/10 rounded-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Novo Recado ao Produtor</h2>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSend} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-gray-400 mb-1">
                  Produtor vinculado
                </label>
                <select
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="w-full bg-[#0a192f] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white"
                  required
                >
                  {clients.length === 0 && <option value="">Nenhum produtor vinculado</option>}
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-400 mb-1">
                  Título (opcional)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Ajuste na irrigação"
                  className="w-full bg-[#0a192f] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-400 mb-1">
                  Mensagem *
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Escreva a orientação técnica..."
                  className="w-full bg-[#0a192f] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 text-gray-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sending || clients.length === 0}
                  className="flex-1 py-2.5 rounded-xl bg-[#10B981] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {sending ? 'Enviando...' : 'Enviar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificacoesFullScreen;
