import React from 'react';
import { Animated } from 'react-native';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { SolarLightTheme } from '../src/theme/SolarLightTheme';
import { AgroAddButton } from '../src/design-system/components/AgroAddButton';
import SmartEntitySelector from '../src/components/common/SmartEntitySelector';
import LibraryPickerModal from '../src/components/common/LibraryPickerModal';
import ClimaScreen from '../src/screens/ClimaScreen';
import TasksScreen from '../src/screens/TasksScreen';
import ClientesScreen from '../src/screens/ClientesScreen';
import CulturasScreen from '../src/screens/CulturasScreen';
import CadastroScreen from '../src/screens/CadastroScreen';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockRefreshWeather = jest.fn(() => Promise.resolve());
let mockWeatherState = {
    weather: null,
    loading: false,
    error: false,
    hasLocation: false,
    locationLabel: null,
    isOfflineCache: false,
    lastUpdatedAt: null,
    refreshWeather: mockRefreshWeather,
};

jest.mock('@react-navigation/native', () => {
    const ReactLib = require('react');
    return {
        useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack, addListener: jest.fn(() => jest.fn()) }),
        useFocusEffect: (cb) => {
            ReactLib.useEffect(() => cb(), [cb]);
        },
    };
});

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'u-1', role: 'AGRICULTOR', nome_completo: 'Bruno Produtor' },
        role: 'AGRICULTOR',
    }),
}));

jest.mock('../src/context/WeatherContext', () => ({
    useWeather: () => mockWeatherState,
}));

jest.mock('../src/database/database', () => ({
    getAppSettings: jest.fn(() => Promise.resolve({ theme_mode: 'solar' })),
    updateAppSetting: jest.fn(() => Promise.resolve()),
    executeQuery: jest.fn(() => Promise.resolve({ rows: { length: 0, item: () => ({}) } })),
    getAllPlantings: jest.fn(() => Promise.resolve([])),
    getFields: jest.fn(() => Promise.resolve([])),
    getDashboardCropStats: jest.fn(() => Promise.resolve({ totalCulturas: 0, areaTotal: 0, emProducao: 0 })),
    getCadastro: jest.fn(() => Promise.resolve([])),
    insertCadastro: jest.fn(() => Promise.resolve()),
    deleteCadastro: jest.fn(() => Promise.resolve()),
    updateCadastro: jest.fn(() => Promise.resolve()),
    insertReceita: jest.fn(() => Promise.resolve()),
    getReceita: jest.fn(() => Promise.resolve([])),
    deleteItemReceita: jest.fn(() => Promise.resolve()),
    insertCliente: jest.fn(() => Promise.resolve()),
    updateCliente: jest.fn(() => Promise.resolve()),
    deleteCliente: jest.fn(() => Promise.resolve()),
    insertPlanting: jest.fn(() => Promise.resolve()),
    updatePlanting: jest.fn(() => Promise.resolve()),
    deletePlanting: jest.fn(() => Promise.resolve()),
    insertField: jest.fn(() => Promise.resolve()),
}));

jest.mock('../src/services/SyncService', () => ({
    __esModule: true,
    default: { refreshOutboxCount: jest.fn(() => Promise.resolve(0)) },
}));

jest.mock('react-native-chart-kit', () => ({
    LineChart: () => null,
}));

const renderWithTheme = (ui) => render(<ThemeProvider>{ui}</ThemeProvider>);

describe('Padronização UI (AgroAddButton), Seletores Claros e Central Climática Real', () => {
    let timingSpy;

    beforeAll(() => {
        timingSpy = jest.spyOn(Animated, 'timing').mockImplementation(() => ({
            start: (cb) => {
                if (typeof cb === 'function') cb({ finished: true });
            },
            stop: jest.fn(),
            reset: jest.fn(),
        }));
    });

    afterEach(() => {
        cleanup();
    });

    afterAll(() => {
        if (timingSpy) timingSpy.mockRestore();
    });

    beforeEach(() => {
        jest.clearAllMocks();
        mockWeatherState = {
            weather: null,
            loading: false,
            error: false,
            hasLocation: false,
            locationLabel: null,
            isOfflineCache: false,
            lastUpdatedAt: null,
            refreshWeather: mockRefreshWeather,
        };
    });

    it('AgroAddButton usa padrão quadradinho arredondado do tema Solar e dispara onPress', async () => {
        const onPress = jest.fn();
        const { findByTestId, findByText } = renderWithTheme(
            <AgroAddButton title="Nova tarefa" onPress={onPress} />
        );

        const btn = await findByTestId('agro-add-button');
        expect(await findByText('Nova tarefa')).toBeTruthy();

        const flatStyle = Object.assign({}, ...(Array.isArray(btn.props.style) ? btn.props.style : [btn.props.style]));
        expect(flatStyle.borderRadius).toBe(12);
        expect(flatStyle.minHeight).toBe(48);
        expect(flatStyle.backgroundColor).toBe(SolarLightTheme.colors.mintSoft);
        expect(flatStyle.borderColor).toBe(SolarLightTheme.colors.mintBorder);

        fireEvent.press(btn);
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('SmartEntitySelector renderiza campo claro com botão quadradinho inline e modal claro sem ? quebrado', async () => {
        const mockService = {
            searchLocal: jest.fn(() => Promise.resolve([])),
            searchGlobal: jest.fn(() => Promise.resolve([])),
            quickAdd: jest.fn((nome) => Promise.resolve({ uuid: 'area-1', nome })),
        };
        const onSelect = jest.fn();
        const { findByTestId, findByText, queryByText } = renderWithTheme(
            <SmartEntitySelector
                label="ÁREA DE PLANTIO"
                value=""
                onSelect={onSelect}
                service={mockService}
                title="SELECIONAR ÁREA"
                placeholder="Selecionar área..."
                entityLabel="Nova área"
            />
        );

        const addBtn = await findByTestId('agro-add-button');
        fireEvent.press(addBtn);

        await waitFor(() => {
            expect(queryByText('Não encontrado localmente')).toBeTruthy();
        });
        expect(await findByText('Nova área')).toBeTruthy();
        expect(await findByText('Buscar na Biblioteca Global')).toBeTruthy();
    });

    it('LibraryPickerModal permite cadastro rápido de cliente quando lista vazia e seleciona o item salvo', async () => {
        const mockClientService = {
            search: jest.fn(() => Promise.resolve([])),
            getRecents: jest.fn(() => Promise.resolve([])),
            getFavorites: jest.fn(() => Promise.resolve([])),
            addRecent: jest.fn(() => Promise.resolve()),
            toggleFavorite: jest.fn(() => Promise.resolve([])),
            quickAdd: jest.fn((nome) => Promise.resolve({ uuid: 'cli-1', nome: nome.toUpperCase() })),
        };
        const onSelect = jest.fn();
        const onClose = jest.fn();

        const { findByText, findByPlaceholderText } = renderWithTheme(
            <LibraryPickerModal
                visible
                onClose={onClose}
                onSelect={onSelect}
                service={mockClientService}
                title="SELECIONAR CLIENTE"
                placeholder="Selecione o cliente..."
            />
        );

        const quickBtn = await findByText('Novo cliente');
        fireEvent.press(quickBtn);

        const nameInput = await findByPlaceholderText('Nome do item...');
        fireEvent.changeText(nameInput, 'Bruno');
        fireEvent.press(await findByText('Salvar e selecionar'));

        await waitFor(() => {
            expect(mockClientService.quickAdd).toHaveBeenCalledWith('Bruno', null);
            expect(onSelect).toHaveBeenCalledWith({ uuid: 'cli-1', nome: 'BRUNO' });
            expect(onClose).toHaveBeenCalled();
        });
    });

    it('ClimaScreen renderiza estados Empty acionável, Offline com cache e Success real sem Fazenda Principal mockada', async () => {
        const { findByText, queryByText, rerender } = renderWithTheme(<ClimaScreen />);

        expect(await findByText('Localização não configurada')).toBeTruthy();
        expect(queryByText('Fazenda Principal')).toBeNull();

        mockWeatherState = {
            weather: {
                temp: 29,
                tempMax: 35,
                tempMin: 18,
                description: 'Céu Limpo',
                icon: '01d',
                humidity: 48,
                wind: 12,
                uv: 7,
                city: 'Sítio Morango Verde • Atibaia/SP',
                pop: 10,
                precipitationToday: 0,
                forecast: [
                    { date: '2026-12-12', tempMax: 35, tempMin: 18, pop: 10, precipSum: 0, icon: '01d' },
                ],
                isFromCache: true,
                timestamp: new Date('2026-12-12T10:00:00Z').getTime(),
            },
            loading: false,
            error: false,
            hasLocation: true,
            locationLabel: 'Sítio Morango Verde • Atibaia/SP',
            isOfflineCache: true,
            lastUpdatedAt: new Date('2026-12-12T10:00:00Z').getTime(),
            refreshWeather: mockRefreshWeather,
        };

        rerender(
            <ThemeProvider>
                <ClimaScreen />
            </ThemeProvider>
        );

        expect(await findByText('Sítio Morango Verde • Atibaia/SP')).toBeTruthy();
        expect(await findByText(/Modo offline: exibindo última leitura em cache/i)).toBeTruthy();
        expect(queryByText('Fazenda Principal')).toBeNull();
    });

    it('Telas de listagem exibem exatamente 1 AgroAddButton no empty state e zero FAB circular duplicado', async () => {
        const nav = { goBack: jest.fn(), navigate: jest.fn(), addListener: jest.fn(() => jest.fn()) };

        const tasksTree = renderWithTheme(<TasksScreen navigation={nav} />);
        await waitFor(() => expect(tasksTree.getAllByTestId('agro-add-button')).toHaveLength(1));
        expect(tasksTree.queryByLabelText('Adicionar tarefa')).toBeNull();

        const clientesTree = renderWithTheme(<ClientesScreen navigation={nav} />);
        await waitFor(() => expect(clientesTree.getAllByTestId('agro-add-button')).toHaveLength(1));
        expect(clientesTree.queryByLabelText('Adicionar cliente')).toBeNull();

        const culturasTree = renderWithTheme(<CulturasScreen navigation={nav} />);
        await waitFor(() => expect(culturasTree.getAllByTestId('agro-add-button')).toHaveLength(1));
        expect(culturasTree.getByText('Nova cultura')).toBeTruthy();
        expect(culturasTree.queryByLabelText('Adicionar cultura')).toBeNull();

        const cadastroTree = renderWithTheme(<CadastroScreen navigation={nav} />);
        await waitFor(() => expect(cadastroTree.getAllByTestId('agro-add-button')).toHaveLength(1));
        expect(cadastroTree.getByText('Novo cadastro')).toBeTruthy();
    });
});
