import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { Microscope, TestTube, Leaf, Droplet, Layers, FileText, Plus, Download, Loader2, X } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { AgronomistService } from '../../../../../packages/services/src/agronomistService';

// Define the types
type AnalysisType = 'Solo' | 'Foliar' | 'Água' | 'Substrato';

interface AnalysisItem {
  id: string;
  type: AnalysisType;
  date: string;
  field: string;
  status: 'Concluído' | 'Em Análise' | 'Pendente';
  metrics: Record<string, string>;
}
export const AnalisesScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AnalysisType>('Solo');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AnalysisItem[]>([]);
  const [allData, setAllData] = useState<AnalysisItem[]>([]);

  // Modal Nova Análise
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formTipo, setFormTipo] = useState<'solo' | 'foliar' | 'agua' | 'substrato'>('solo');
  const [formLab, setFormLab] = useState('');
  const [formDataColeta, setFormDataColeta] = useState(() => new Date().toISOString().slice(0, 10));
  const [formObs, setFormObs] = useState('');
  const [formPh, setFormPh] = useState('');

  const fetchAnalises = useCallback(async () => {
    setLoading(true);
    try {
      const svc = new AgronomistService(supabase);
      const analises = await svc.getAnalisesLaboratoriais();
      
      const mappedData: AnalysisItem[] = analises.map(a => {
        let tipo: AnalysisType = 'Solo';
        if (a.tipo === 'foliar') tipo = 'Foliar';
        if (a.tipo === 'agua') tipo = 'Água';
        if (a.tipo === 'substrato') tipo = 'Substrato';

        let status: AnalysisItem['status'] = 'Em Análise';
        if (a.data_resultado) status = 'Concluído';

        return {
          id: a.id.substring(0, 8).toUpperCase(),
          type: tipo,
          date: a.data_coleta ? String(a.data_coleta).slice(0, 10).split('-').reverse().join('/') : new Date(a.created_at).toLocaleDateString('pt-BR'),
          field: a.cliente?.nome_completo ? `Cliente: ${a.cliente.nome_completo}` : (a.laboratorio || 'Talhão / Amostra'),
          status,
          metrics: a.resultados || {}
        };
      });

      setAllData(mappedData);
    } catch (e) {
      console.error('Error fetching analises', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalises();
  }, [fetchAnalises]);

  const handleSaveAnalise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formLab.trim()) {
      toast.error('Informe o laboratório ou identificação da amostra.');
      return;
    }
    setSaving(true);
    try {
      const svc = new AgronomistService(supabase);
      const resultados: Record<string, string> = {};
      if (formPh.trim()) resultados['pH'] = formPh.trim();
      if (formObs.trim()) resultados['Resumo'] = formObs.trim();

      await svc.createAnaliseLaboratorial({
        tipo: formTipo,
        laboratorio: formLab.trim(),
        data_coleta: formDataColeta,
        observacoes: formObs.trim() || null,
        resultados,
      });

      toast.success('Análise registrada com sucesso!');
      setIsModalOpen(false);
      setFormLab('');
      setFormObs('');
      setFormPh('');
      await fetchAnalises();
    } catch (err: unknown) {
      console.error('Erro ao salvar análise:', err);
      const message = err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Não foi possível salvar a análise.';
      toast.error(message || 'Não foi possível salvar a análise.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    setData(allData.filter(item => item.type === activeTab));
  }, [activeTab, allData]);

  const tabs: { label: AnalysisType; icon: React.ReactNode }[] = [
    { label: 'Solo', icon: <Layers size={18} /> },
    { label: 'Foliar', icon: <Leaf size={18} /> },
    { label: 'Água', icon: <Droplet size={18} /> },
    { label: 'Substrato', icon: <TestTube size={18} /> },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Concluído': return 'text-green-400 bg-green-400/10 border-green-400/20';
      case 'Em Análise': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      default: return 'text-gray-400 bg-gray-400/10 border-gray-400/20';
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0a192f] text-gray-200 p-8 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-5">
          <div className="p-3 bg-green-500/10 rounded-xl border border-green-500/20 shadow-inner">
            <Microscope className="text-green-500" size={32} />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight">Central de Análises</h1>
            <p className="text-sm text-gray-400 mt-1">Gerencie resultados de solo, tecido, água e substratos</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            const tabToTipo: Record<AnalysisType, 'solo' | 'foliar' | 'agua' | 'substrato'> = {
              Solo: 'solo',
              Foliar: 'foliar',
              'Água': 'agua',
              Substrato: 'substrato',
            };
            setFormTipo(tabToTipo[activeTab]);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-lg transition-all font-medium shadow-lg shadow-green-900/20 hover:shadow-green-500/30 cursor-pointer"
        >
          <Plus size={18} strokeWidth={2.5} />
          Nova Análise
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-8 border-b border-white/5 pb-3">
        {tabs.map(tab => (
          <button
            key={tab.label}
            onClick={() => setActiveTab(tab.label)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium transition-all duration-200 ${
              activeTab === tab.label
                ? 'bg-green-500/10 text-green-400 border border-green-500/20 shadow-sm'
                : 'text-gray-400 hover:text-gray-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64 text-gray-400">
            <Loader2 className="animate-spin text-green-500 mb-4" size={40} />
            <p className="font-medium text-gray-300">Carregando análises...</p>
          </div>
        ) : data.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-72 text-gray-400 bg-[#112240] rounded-2xl border border-white/5 border-dashed">
            <div className="p-4 bg-white/5 rounded-full mb-4">
              {tabs.find(t => t.label === activeTab)?.icon}
            </div>
            <p className="text-lg font-medium text-gray-300">Nenhuma análise encontrada</p>
            <p className="text-sm mt-1 text-gray-500">Não há registros de análises de {activeTab.toLowerCase()} no momento.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {data.map(item => (
              <div 
                key={item.id} 
                className="premium-card bg-[#112240] rounded-2xl border border-white/5 p-6 hover:border-green-500/30 transition-all duration-300 group hover:-translate-y-1 hover:shadow-xl hover:shadow-green-900/10"
              >
                <div className="flex justify-between items-start mb-5">
                  <div>
                    <span className="text-xs font-mono text-green-400/90 bg-green-400/10 px-2 py-1 rounded border border-green-400/20">
                      {item.id}
                    </span>
                    <h3 className="text-lg font-semibold text-white mt-3 group-hover:text-green-400 transition-colors">{item.field}</h3>
                    <p className="text-sm text-gray-400 mt-1">{item.date}</p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${getStatusColor(item.status)}`}>
                    {item.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4 mb-6">
                  {Object.entries(item.metrics).map(([key, value]) => (
                    <div key={key} className="bg-[#0a192f] p-3 rounded-xl border border-white/5 group-hover:border-white/10 transition-colors">
                      <p className="text-xs text-gray-500 font-medium mb-1">{key}</p>
                      <p className="text-sm font-semibold text-gray-200">{value}</p>
                    </div>
                  ))}
                </div>

                <div className="pt-5 border-t border-white/5 flex gap-3">
                  <button 
                    disabled={item.status !== 'Concluído'}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-colors border ${
                      item.status === 'Concluído' 
                      ? 'bg-green-500/10 hover:bg-green-500/20 text-green-400 border-green-500/20' 
                      : 'bg-white/5 text-gray-600 border-transparent cursor-not-allowed'
                    }`}
                  >
                    <FileText size={16} />
                    Ver Laudo
                  </button>
                  <button 
                    disabled={item.status !== 'Concluído'}
                    className={`px-3 py-2.5 rounded-lg transition-colors border ${
                      item.status === 'Concluído'
                      ? 'bg-white/5 hover:bg-white/10 text-gray-300 border-white/10 hover:border-white/20'
                      : 'bg-white/5 text-gray-600 border-transparent cursor-not-allowed'
                    }`}
                  >
                    <Download size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Nova Análise */}
      {isModalOpen && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-[#0D1B2A] border border-white/15 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Microscope className="text-green-400" size={20} />
                Nova Análise Laboratorial
              </h2>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white cursor-pointer">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveAnalise} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Tipo *</label>
                  <select
                    value={formTipo}
                    onChange={(e) => setFormTipo(e.target.value as 'solo' | 'foliar' | 'agua' | 'substrato')}
                    className="w-full bg-[#07111C] border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm"
                  >
                    <option value="solo">Solo</option>
                    <option value="foliar">Foliar</option>
                    <option value="agua">Água</option>
                    <option value="substrato">Substrato</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Data Coleta *</label>
                  <input
                    type="date"
                    value={formDataColeta}
                    onChange={(e) => setFormDataColeta(e.target.value)}
                    className="w-full bg-[#07111C] border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Laboratório / Amostra *</label>
                <input
                  type="text"
                  value={formLab}
                  onChange={(e) => setFormLab(e.target.value)}
                  placeholder="Ex: LabSolo Goiás - Talhão Norte"
                  className="w-full bg-[#07111C] border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">pH / Índice Principal (opcional)</label>
                <input
                  type="text"
                  value={formPh}
                  onChange={(e) => setFormPh(e.target.value)}
                  placeholder="Ex: 6.2"
                  className="w-full bg-[#07111C] border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Observações</label>
                <textarea
                  rows={3}
                  value={formObs}
                  onChange={(e) => setFormObs(e.target.value)}
                  placeholder="Profundidade 0-20cm, coleta em zigue-zague..."
                  className="w-full bg-[#07111C] border border-white/15 rounded-xl px-3 py-2.5 text-white text-sm resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-white/15 text-gray-300 hover:bg-white/5 font-bold text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  Salvar Análise
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default AnalisesScreen;
