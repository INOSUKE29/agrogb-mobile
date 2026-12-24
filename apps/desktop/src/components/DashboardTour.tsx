import React, { useState, useEffect } from 'react';
import * as JoyridePkg from 'react-joyride';
import { STATUS } from 'react-joyride';

type JoyrideComponent = React.ComponentType<Record<string, unknown>>;
const joyrideModule = JoyridePkg as unknown as { default?: JoyrideComponent; Joyride?: JoyrideComponent };
const Joyride: JoyrideComponent = joyrideModule.default || joyrideModule.Joyride || (JoyridePkg as unknown as JoyrideComponent);

interface TourStep {
    target: string;
    content: string;
    placement?: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto';
}

interface DashboardTourProps {
    role: 'AGRONOMO' | 'CLIENTE' | 'AGRICULTOR' | 'PRODUTOR' | 'ADMIN' | null;
}

export default function DashboardTour({ role }: DashboardTourProps) {
    const [run, setRun] = useState(false);
    const [steps, setSteps] = useState<TourStep[]>([]);

    useEffect(() => {
        if (!role) return;

        // Verifica se já fez o tour
        const upperRole = String(role).toUpperCase();
        const isProducer = ['CLIENTE', 'AGRICULTOR', 'PRODUTOR'].includes(upperRole);
        const tourKey = `agrogb_tour_${isProducer ? 'cliente' : upperRole.toLowerCase()}`;
        const hasSeenTour = localStorage.getItem(tourKey);

        // Dispara apenas se não tiver visto (ou se forçarmos o teste apagando o localstorage)
        if (!hasSeenTour) {
            if (upperRole === 'AGRONOMO') {
                setSteps([
                    {
                        target: 'body',
                        content: 'Bem-vindo ao AgroGB V8! Vamos fazer um tour rápido pela sua nova estação de comando.',
                        placement: 'center',
                    },
                    {
                        target: '.tour-step-sidebar',
                        content: 'Aqui está a nova barra de navegação. Acesso rápido aos "Meus Clientes" para enviar convites pelo WhatsApp.',
                        placement: 'right',
                    },
                    {
                        target: '.tour-step-alertas',
                        content: 'Seu Radar de Produtores! Se um cliente reportar uma praga no app, ela acende em vermelho aqui para você intervir.',
                        placement: 'bottom',
                    },
                    {
                        target: '.tour-step-agenda',
                        content: 'Sua agenda sincronizada de visitas técnicas aos talhões.',
                        placement: 'left',
                    }
                ]);
            } else if (isProducer) {
                setSteps([
                    {
                        target: 'body',
                        content: 'Bem-vindo ao AgroGB Produtor! Seu novo painel de controle.',
                        placement: 'center',
                    },
                    {
                        target: '.tour-step-sidebar',
                        content: 'Seu menu principal. Caderno Agrícola, Financeiro e Estoque ficam aqui.',
                        placement: 'right',
                    }
                ]);
            }

            // Atraso de 1 segundo para garantir que a tela rendeu antes do tour tentar achar os seletores
            setTimeout(() => {
                setRun(true);
            }, 1000);
        }
    }, [role]);

    const handleJoyrideCallback = (data: { status: string }) => {
        const { status } = data;
        const finishedStatuses: string[] = [STATUS.FINISHED, STATUS.SKIPPED];
        if (finishedStatuses.includes(status) && role) {
            setRun(false);
            const upperRole = String(role).toUpperCase();
            const isProducer = ['CLIENTE', 'AGRICULTOR', 'PRODUTOR'].includes(upperRole);
            localStorage.setItem(`agrogb_tour_${isProducer ? 'cliente' : upperRole.toLowerCase()}`, 'true');
        }
    };

    if (!run || steps.length === 0) return null;

    return (
        <Joyride
            steps={steps}
            run={run}
            continuous
            showProgress
            showSkipButton
            disableOverlayClose
            spotlightPadding={10}
            callback={handleJoyrideCallback}
            styles={{
                options: {
                    primaryColor: '#19B34A',
                    backgroundColor: '#1A1A1A',
                    textColor: '#fff',
                    arrowColor: '#1A1A1A',
                    overlayColor: 'rgba(0, 0, 0, 0.7)',
                    zIndex: 1000,
                },
                tooltipContainer: {
                    textAlign: 'left'
                },
                buttonNext: {
                    backgroundColor: '#19B34A',
                    fontWeight: 'bold',
                    padding: '10px 16px',
                    borderRadius: '8px'
                },
                buttonBack: {
                    marginRight: 10,
                    color: '#888'
                },
                buttonSkip: {
                    color: '#666'
                }
            }}
            locale={{
                back: 'Anterior',
                close: 'Fechar',
                last: 'Finalizar',
                next: 'Próximo',
                skip: 'Pular'
            }}
        />
    );
}
