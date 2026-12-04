import React from 'react';
import ScreenHeaderBase from '../common/ScreenHeader';

export default function ScreenHeader({
    title,
    subtitle,
    onBack,
    transparent = false,
    rightElement,
    roleBadge,
    variant,
}) {
    return (
        <ScreenHeaderBase
            title={title}
            subtitle={subtitle}
            onBack={onBack}
            showBack={Boolean(onBack)}
            rightActions={rightElement}
            roleBadge={roleBadge}
            variant={variant || (transparent ? 'default' : 'hero')}
        />
    );
}
