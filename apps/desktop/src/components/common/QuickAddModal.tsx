import React, { useState } from 'react';
import SearchableSelect from './SearchableSelect';
import DraggableModal from './DraggableModal';
import { supabase } from '../../services/supabase';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';

interface QuickAddModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialName: string;
    type: 'PRODUTO' | 'TALHAO' | 'CLIENTE';
    onSuccess: () => void;
}

export default function QuickAddModal({ isOpen, onClose, initialName, type, onSuccess }: QuickAddModalProps) {
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [name, setName] = useState(initialName);
    const [categoria, setCategoria] = useState(type === 'PRODUTO' ? 'PRODUTO_FINAL' : '');

    const handleSave = async () => {
        setLoading(true);
        try {
            if (type === 'PRODUTO') {
                // Salvar como PENDENTE na Biblioteca (Crowdsourcing)
                const { error } = await supabase.from('v2_produtos').insert([{
                    nome: name.toUpperCase(),
                    categoria: categoria.toUpperCase(),
                    empresa_id: user?.id,
                    status_aprovacao: 'PENDENTE'
                }]);
                if (error) throw error;
                toast.success('Produto criado e enviado para aprovação global!');
            } else if (type === 'TALHAO') {
                // Salvar localmente
                const { error } = await supabase.from('v2_talhoes').insert([{
                    nome: name.toUpperCase(),
                    empresa_id: user?.id,
                    ativo: true
                }]);
                if (error) throw error;
                toast.success('Talhão criado com sucesso!');
            } else if (type === 'CLIENTE') {
                const { error } = await supabase.from('v2_clientes').insert([{
                    nome: name.toUpperCase(),
                    empresa_id: user?.id,
                    tipo_cliente: 'PESSOA FISICA'
                }]);
                if (error) throw error;
                toast.success('Cliente criado com sucesso!');
            }
            onSuccess();
            onClose();
        } catch (error: unknown) {
            console.error('Error in QuickAdd:', error);
            const message = error instanceof Error
                ? error.message
                : typeof error === 'object' && error !== null && 'message' in error
                    ? String((error as { message: unknown }).message)
                    : 'Erro ao salvar o item.';
            toast.error(message || 'Erro ao salvar o item.');
        } finally {
            setLoading(false);
        }
    };

    const footer = (
        <div className="flex justify-end gap-3 w-full">
            <button 
                onClick={onClose}
                className="px-6 py-3 font-bold text-[var(--color-muted)] hover:text-white transition-colors"
                disabled={loading}
            >
                Cancelar
            </button>
            <button 
                onClick={handleSave}
                disabled={loading}
                className="px-6 py-3 font-black text-white bg-[var(--color-primary)] rounded-xl hover:brightness-110 transition-all flex items-center gap-2"
            >
                {loading ? 'Salvando...' : 'Salvar e Usar'}
            </button>
        </div>
    );

    return (
        <DraggableModal
            isOpen={isOpen}
            onClose={onClose}
            title={`Adicionar ${type === 'PRODUTO' ? 'Novo Produto' : type === 'CLIENTE' ? 'Novo Cliente' : 'Novo Talhão'}`}
            width="500px"
            footer={footer}
        >
            <div className="space-y-4">
                <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl mb-6">
                    <p className="text-sm text-blue-200">
                        {type === 'PRODUTO' 
                            ? "Este produto será salvo para o seu uso imediato e enviado para aprovação na Biblioteca Global."
                            : type === 'CLIENTE'
                                ? "Este cliente será salvo na sua base local para uso imediato."
                                : "Este talhão será salvo na sua fazenda para uso imediato."}
                    </p>
                </div>

                <div>
                    <label className="block text-xs font-bold text-[var(--color-muted)] mb-2 uppercase tracking-wider">
                        Nome Oficial *
                    </label>
                    <input 
                        type="text" 
                        value={name.toUpperCase()} 
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-black/20 border border-white/10 rounded-xl p-3 text-white outline-none focus:border-[var(--color-primary)] transition-colors"
                    />
                </div>

                {type === 'PRODUTO' && (
                    <div>
                        <label className="block text-xs font-bold text-[var(--color-muted)] mb-2 uppercase tracking-wider">
                            Categoria *
                        </label>
                        <div className="relative z-[60]">
                            <SearchableSelect 
                                options={[
                                    { value: 'PRODUTO_FINAL', label: 'Produto Final (Ex: Morango, Geleia, Buquê)' },
                                    { value: 'EMBALAGEM', label: 'Embalagem (Ex: Bandeja, Caixa)' },
                                    { value: 'PRODUTO FRESCO', label: 'Produto Fresco (Colheita Bruta)' },
                                    { value: 'INSUMO', label: 'Insumo Geral' },
                                    { value: 'SEMENTE', label: 'Semente / Muda' },
                                    { value: 'FERTILIZANTE', label: 'Fertilizante / Adubo' },
                                    { value: 'DEFENSIVO', label: 'Defensivo Agrícola' }
                                ]}
                                value={categoria}
                                onChange={(val) => setCategoria(val || '')}
                                placeholder="Selecione a categoria principal"
                                allowCustom={false} // Regra 10: Nunca permitir free-text em FKs ou classificadores fixos
                            />
                        </div>
                    </div>
                )}
            </div>
        </DraggableModal>
    );
}
