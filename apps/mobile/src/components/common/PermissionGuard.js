import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../services/PermissionService';

const FINANCIAL_SCREEN_PATTERNS = [
    'financ',
    'venda',
    'compra',
    'custo',
    'extrato',
    'dre',
    'fluxo',
];

function isFinancialScreen(screenName) {
    if (!screenName || typeof screenName !== 'string') return false;
    const normalized = screenName.trim().toLowerCase();
    return FINANCIAL_SCREEN_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function normalizeRoleName(role) {
    return String(role || '').trim().toUpperCase();
}

export function canRenderWithPermission({ role, permission, screen, allowedRoles }) {
    const normalizedRole = normalizeRoleName(role);

    if (permission === 'financial') {
        if (normalizedRole === 'AGRONOMO' || normalizedRole === 'STAFF') {
            return false;
        }
        return PermissionService.isFinancialVisible(normalizedRole);
    }

    if (permission === 'settings') {
        return PermissionService.isSettingsVisible(normalizedRole);
    }

    if (screen) {
        if (isFinancialScreen(screen) && !PermissionService.isFinancialVisible(normalizedRole)) {
            return false;
        }
        if (!PermissionService.canAccess(normalizedRole, screen)) {
            return false;
        }
    }

    if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
        const normalizedAllowed = allowedRoles.map(normalizeRoleName);
        if (!normalizedAllowed.includes(normalizedRole)) {
            return false;
        }
    }

    return true;
}

export default function PermissionGuard({
    permission,
    screen,
    allowedRoles,
    fallback = null,
    children,
}) {
    const { role } = useAuth();

    const allowed = canRenderWithPermission({
        role,
        permission,
        screen,
        allowedRoles,
    });

    if (!allowed) {
        return fallback;
    }

    return children;
}
