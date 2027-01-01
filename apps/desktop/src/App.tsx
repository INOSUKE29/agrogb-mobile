import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginScreen from './screens/Auth/LoginScreen';
import RegisterScreen from './screens/Auth/RegisterScreen';
import ForgotPasswordScreen from './screens/Auth/ForgotPasswordScreen';
import PortalSelectorScreen from './screens/Auth/PortalSelectorScreen';
import DashboardLayout from './screens/Dashboard/DashboardLayout';
import ThemeSettingsScreen from './screens/Dashboard/ThemeSettingsScreen';
import OverviewScreen from './screens/Dashboard/OverviewScreen';
import HarvestScreen from './screens/Dashboard/HarvestScreen';
import FinancialScreen from './screens/Dashboard/FinancialScreen';
import UsersScreen from './screens/Dashboard/UsersScreen';
import AgroDashboard from './screens/Dashboard/AgroDashboard';
import ClienteDashboard from './screens/Dashboard/ClienteDashboard';
import AreasEPlantioScreen from './screens/Dashboard/AreasEPlantioScreen';
import CadernoAgricolaScreen from './screens/Dashboard/CadernoAgricolaScreen';
import RecomendacoesScreen from './screens/Dashboard/RecomendacoesScreen';
import ReceituarioAgronomicoScreen from './screens/Dashboard/ReceituarioAgronomicoScreen';
import BibliotecaTecnicaScreen from './screens/Dashboard/BibliotecaTecnicaScreen';
import MeusClientesScreen from './screens/Dashboard/MeusClientesScreen';
import VisitasTecnicasScreen from './screens/Dashboard/VisitasTecnicasScreen';
import SettingsScreen from './screens/Dashboard/SettingsScreen';
import VendasScreen from './screens/Dashboard/VendasScreen';
import MonitoramentoScreen from './screens/Dashboard/MonitoramentoScreen';
import EstoqueScreen from './screens/Dashboard/EstoqueScreen';
import FrotaScreen from './screens/Dashboard/FrotaScreen';
import ManutencaoCombustivelScreen from './screens/Dashboard/ManutencaoCombustivelScreen';
import EquipeDiariasScreen from './screens/Dashboard/EquipeDiariasScreen';
import SilosRastreabilidadeScreen from './screens/Dashboard/SilosRastreabilidadeScreen';
import TarefasScreen from './screens/Dashboard/TarefasScreen';
import CustosScreen from './screens/Dashboard/CustosScreen';
import CategoriasDespesaScreen from './screens/Dashboard/CategoriasDespesaScreen';
import CadastroBasicoScreen from './screens/Dashboard/CadastroBasicoScreen';
import AdminCatalogScreen from './screens/Dashboard/AdminCatalogScreen';
import ComprasScreen from './screens/Dashboard/ComprasScreen';
import CotacoesScreen from './screens/Dashboard/CotacoesScreen';
import FornecedoresScreen from './screens/Dashboard/FornecedoresScreen';
import EncomendasScreen from './screens/Dashboard/EncomendasScreen';
import ClimaScreen from './screens/Dashboard/ClimaScreen';
import RelatoriosScreen from './screens/Dashboard/RelatoriosScreen';
import MeuConsultorScreen from './screens/Dashboard/MeuConsultorScreen';
import AnalisesScreen from './screens/Dashboard/AnalisesScreen';
import NotificacoesFullScreen from './screens/Dashboard/NotificacoesFullScreen';
import ManejoDashboard from './screens/Dashboard/Manejo/ManejoDashboard';
import ProgramasScreen from './screens/Dashboard/Manejo/ProgramasScreen';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeProvider';
import { NotificationProvider } from './contexts/NotificationContext';
import { BreadcrumbProvider } from './contexts/BreadcrumbContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

function DashboardIndexRedirect() {
  const { role, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-[var(--color-muted)]">
        Carregando portal...
      </div>
    );
  }
  const upper = String(role || '').toUpperCase();
  if (upper === 'ADMIN') return <Navigate to="/dashboard/admin" replace />;
  if (upper === 'AGRONOMO') return <Navigate to="/dashboard/agronomo" replace />;
  return <Navigate to="/dashboard/cliente" replace />;
}

const PRODUCER_ROUTE_ROLES = ['CLIENTE', 'AGRICULTOR', 'PRODUTOR'];

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NotificationProvider>
          <BreadcrumbProvider>
        <div className="text-foreground bg-background transition-colors duration-300" style={{ height: '100vh', width: '100vw', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Toaster 
          position="top-right" 
          containerStyle={{ zIndex: 99999 }}
          toastOptions={{
            style: {
              background: 'var(--surface-container)',
              color: 'var(--on-surface)',
              border: '1px solid var(--outline)',
              borderRadius: '12px',
            },
            success: {
              iconTheme: { primary: '#10B981', secondary: '#fff' },
            },
            error: {
              iconTheme: { primary: '#EF4444', secondary: '#fff' },
            },
          }} 
        />
        <HashRouter>
          <ErrorBoundary>
          <Routes>
            {/* Rotas Públicas de Autenticação */}
            <Route path="/" element={<LoginScreen />} />
            <Route path="/criar-conta" element={<RegisterScreen />} />
            <Route path="/recuperar-senha" element={<ForgotPasswordScreen />} />

            {/* Seletor de Portais (Autenticado) */}
            <Route path="/portais" element={<ProtectedRoute><PortalSelectorScreen /></ProtectedRoute>} />
            
            {/* Rotas Autenticadas */}
            <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
              {/* Redirecionamento Padrão */}
              <Route index element={<DashboardIndexRedirect />} />

              {/* PORTAL ADMIN */}
              <Route path="admin" element={<ProtectedRoute allowedRoles={['ADMIN']}><OverviewScreen /></ProtectedRoute>} />
              <Route path="admin/usuarios" element={<ProtectedRoute allowedRoles={['ADMIN']}><UsersScreen /></ProtectedRoute>} />
              <Route path="admin/planos" element={<ProtectedRoute allowedRoles={['ADMIN']}><FinancialScreen /></ProtectedRoute>} />
              <Route path="admin/financeiro" element={<ProtectedRoute allowedRoles={['ADMIN']}><FinancialScreen /></ProtectedRoute>} />
              <Route path="admin/biblioteca" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminCatalogScreen /></ProtectedRoute>} />

              {/* PORTAL AGRÔNOMO */}
              <Route path="agronomo" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><AgroDashboard /></ProtectedRoute>} />
              <Route path="agronomo/clientes" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><MeusClientesScreen /></ProtectedRoute>} />
              <Route path="agronomo/recomendacoes" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><RecomendacoesScreen /></ProtectedRoute>} />
              <Route path="agronomo/visitas" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><VisitasTecnicasScreen /></ProtectedRoute>} />
              <Route path="agronomo/monitoramentos" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><MonitoramentoScreen /></ProtectedRoute>} />
              <Route path="agronomo/relatorios" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><RelatoriosScreen /></ProtectedRoute>} />
              <Route path="agronomo/analises" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><AnalisesScreen /></ProtectedRoute>} />
              <Route path="agronomo/notificacoes" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><NotificacoesFullScreen /></ProtectedRoute>} />
              <Route path="agronomo/receituarios" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><ReceituarioAgronomicoScreen /></ProtectedRoute>} />
              <Route path="agronomo/biblioteca" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><BibliotecaTecnicaScreen /></ProtectedRoute>} />
              <Route path="agronomo/preferencias" element={<ProtectedRoute allowedRoles={['AGRONOMO']}><SettingsScreen /></ProtectedRoute>} />

              {/* PORTAL CLIENTE (PRODUTOR) */}
              <Route path="cliente" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><ClienteDashboard /></ProtectedRoute>} />
              <Route path="cliente/relatorios" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><RelatoriosScreen /></ProtectedRoute>} />
              <Route path="cliente/areas" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><AreasEPlantioScreen /></ProtectedRoute>} />
              <Route path="cliente/colheita" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><HarvestScreen /></ProtectedRoute>} />
              <Route path="cliente/monitoramento" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><MonitoramentoScreen /></ProtectedRoute>} />
              <Route path="cliente/caderno" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><CadernoAgricolaScreen /></ProtectedRoute>} />
              <Route path="cliente/financeiro" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><FinancialScreen /></ProtectedRoute>} />
              <Route path="cliente/vendas" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><VendasScreen /></ProtectedRoute>} />
              <Route path="cliente/estoque" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><EstoqueScreen /></ProtectedRoute>} />
              <Route path="cliente/frota" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><FrotaScreen /></ProtectedRoute>} />
              <Route path="cliente/frota/controle" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><ManutencaoCombustivelScreen /></ProtectedRoute>} />
              <Route path="cliente/equipe" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><EquipeDiariasScreen /></ProtectedRoute>} />
              <Route path="cliente/silos" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><SilosRastreabilidadeScreen /></ProtectedRoute>} />
              <Route path="cliente/tarefas" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><TarefasScreen /></ProtectedRoute>} />
              <Route path="cliente/custos" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><CustosScreen /></ProtectedRoute>} />
              <Route path="cliente/categorias" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><CategoriasDespesaScreen /></ProtectedRoute>} />
              <Route path="cliente/cadastro" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><CadastroBasicoScreen /></ProtectedRoute>} />
              <Route path="cliente/fornecedores" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><FornecedoresScreen /></ProtectedRoute>} />
              <Route path="cliente/cotacoes" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><CotacoesScreen /></ProtectedRoute>} />
              <Route path="cliente/compras" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><ComprasScreen /></ProtectedRoute>} />
              <Route path="cliente/encomendas" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><EncomendasScreen /></ProtectedRoute>} />
              <Route path="cliente/clima" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><ClimaScreen /></ProtectedRoute>} />
              <Route path="cliente/recomendacoes" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><ReceituarioAgronomicoScreen /></ProtectedRoute>} />
              <Route path="cliente/notificacoes" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><NotificacoesFullScreen /></ProtectedRoute>} />
              <Route path="cliente/consultor" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><MeuConsultorScreen /></ProtectedRoute>} />

              {/* Rotas de Manejo */}
              <Route path="cliente/manejo" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><ManejoDashboard /></ProtectedRoute>} />
              <Route path="cliente/manejo/programas" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES}><ProgramasScreen /></ProtectedRoute>} />

              {/* Antigas Rotas de Fallback (para não quebrar a compilação) */}
              <Route path="financeiro" element={<ProtectedRoute allowedRoles={PRODUCER_ROUTE_ROLES} blockFinancialForAgronomo><FinancialScreen /></ProtectedRoute>} />
              <Route path="usuarios" element={<ProtectedRoute allowedRoles={['ADMIN']}><UsersScreen /></ProtectedRoute>} />
              <Route path="agenda" element={<ProtectedRoute allowedRoles={[...PRODUCER_ROUTE_ROLES, 'AGRONOMO']}><TarefasScreen /></ProtectedRoute>} />
              <Route path="configuracoes" element={<SettingsScreen />} />
              <Route path="aparencia" element={<ThemeSettingsScreen />} />
              <Route path="recomendacoes" element={<ProtectedRoute allowedRoles={[...PRODUCER_ROUTE_ROLES, 'AGRONOMO']}><RecomendacoesScreen /></ProtectedRoute>} />
              
              {/* Fallback Not Found dentro do Dashboard */}
              <Route path="*" element={
                <div className="flex flex-col items-center justify-center p-12 text-[var(--color-muted)] h-full">
                  <h2 className="text-3xl font-black text-white mb-2">404</h2>
                  <p>A tela que você tentou acessar não foi encontrada ou a rota está incorreta.</p>
                  <button onClick={() => window.history.back()} className="mt-6 px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl transition-all border border-white/20">
                    ⬅ Voltar para a tela anterior
                  </button>
                </div>
              } />
            </Route>

            {/* Global Fallback Not Found */}
            <Route path="*" element={
                <div className="flex flex-col items-center justify-center p-12 text-[var(--on-surface-variant)] h-screen w-screen bg-[var(--surface)]">
                  <h2 className="text-3xl font-black text-[var(--on-surface)] mb-2">404 - Página Não Encontrada</h2>
                  <p>A rota acessada não existe na aplicação.</p>
                  <button onClick={() => window.history.back()} className="mt-6 px-6 py-3 bg-[var(--primary)] hover:opacity-95 text-white font-bold rounded-xl transition-all shadow-lg cursor-pointer">
                    ⬅ Voltar para a tela anterior
                  </button>
                </div>
            } />
          </Routes>
          </ErrorBoundary>
        </HashRouter>
        </div>
          </BreadcrumbProvider>
        </NotificationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
