import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkSchema() {
    console.log('Testing insert of PRODUTO FINAL in v2_produtos...');
    const { data: insData, error: insErr } = await supabase.from('v2_produtos').insert([{
        nome: 'TESTE_PRODUTO_FINAL',
        categoria: 'PRODUTO_FINAL',
        is_global: true,
        status_aprovacao: 'PENDENTE'
    }]).select();
    
    console.log('Insert test v2_produtos:', insData, insErr);

    if (insData) {
        // cleanup
        await supabase.from('v2_produtos').delete().eq('id', insData[0].id);
    }
    
    console.log('Testing insert of PRODUTO FINAL in kb_products...');
    const { data: insData2, error: insErr2 } = await supabase.from('kb_products').insert([{
        name: 'TESTE_PRODUTO_FINAL',
        category: 'PRODUTO_FINAL',
        scope: 'GLOBAL'
    }]).select();
    
    console.log('Insert test kb_products:', insData2, insErr2);

    if (insData2) {
        // cleanup
        await supabase.from('kb_products').delete().eq('id', insData2[0].id);
    }
}

checkSchema().catch(console.error);
