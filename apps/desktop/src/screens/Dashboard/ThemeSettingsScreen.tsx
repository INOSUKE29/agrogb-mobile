import React, { useEffect } from 'react';
import { ThemeAppearancePanel } from '../../components/theme/ThemeAppearancePanel';
import { useBreadcrumbs } from '../../contexts/BreadcrumbContext';

export default function ThemeSettingsScreen() {
    const { setTitle, setBreadcrumbs } = useBreadcrumbs();

    useEffect(() => {
        setTitle('Aparência e Tema');
        setBreadcrumbs([
            { label: 'Configurações', path: '/dashboard/configuracoes' },
            { label: 'Aparência e Tema' },
        ]);
        return () => {
            setTitle('');
            setBreadcrumbs([]);
        };
    }, [setTitle, setBreadcrumbs]);

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
            <ThemeAppearancePanel />
        </div>
    );
}
