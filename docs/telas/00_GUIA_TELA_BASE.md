# 00 — GUIA RÁPIDO E CÓDIGO PLANO BASE PARA NOVAS TELAS

Toda nova tela ou melhoria visual no **AgroGB Mobile** deve seguir este contrato mínimo antes e durante a codificação.

## 1. Fluxo Obrigatório (Mockups Aprovados -> Especificação -> Mobile)
1. **Referência Oficial Aprovada:** `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/htmls/` e `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/imagens/`.
2. **Molde para Novas Telas Internas:** `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/htmls/00-tela-interna-base Para todas outras telas seram criadas.html`.
3. **Melhorias / Protótipos em Teste:** manter isolados em `apps/mobile/mockups_design/mockups-Telas/em-teste/` (nunca misturar em `telas-aprovadas/` antes da aprovação).
4. Documentar a tela em `docs/telas/` (Regra 37: ID, objetivo, origem/destino, campos, validação, offline/sync, permissões e 5 estados).
5. No código React Native (`apps/mobile/src/`), utilizar o molde pronto `apps/mobile/src/components/ui/BaseInternalScreen.js` + `apps/mobile/src/components/common/ScreenHeader.js` (`variant="hero"`), consumindo `SolarLightTheme` via `ThemeContext.js` (ZERO cores hex hardcoded).

## 1.1. ESTADO ATUAL / HISTÓRICO
- **ESTADO ATUAL (`[CONFIRMADO-CÓDIGO]`):**
  - `BaseInternalScreen.js` e `ScreenHeader.js` (`variant="hero"` com degradê verde-floresta e onda SVG) implementam o molde padrão para telas internas sem cores hex hardcoded, com suporte nativo aos 5 estados (`Loading`, `Success`, `Empty`, `Error` acionável e `Offline`) e `BottomDock` fixo.
  - `SplashScreen.js`, `LoginScreen.js`, `HomeAgricultorScreen.js`, `SidebarDrawer.js`, `BottomDock.js` e `ServicesSheet.js` consomem `SolarLightTheme` via `ThemeContext.js`.
  - `.geminiignore` ignora `apps/mobile/mockups_design/**/imagens/`, `node_modules/` e builds pesados.
- **HISTÓRICO:**
  - Anteriormente os protótipos apontavam para `docs/design-kit/` e `mockups-v4/`; a fonte oficial foi consolidada em `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/`.

## 2. Invariantes Obrigatórios no Código Mobile
- **Tema Único (`SolarLightTheme` via `ThemeContext`):** ZERO cores hexadecimais hardcoded (`#...`). Consumir `colors`, `metrics`, `inputs` e `touchTarget` de `useTheme()`.
- **Rolagem e Navegação:** `<SafeAreaView>` -> `<KeyboardAvoidingView>` -> `<ScrollView showsVerticalScrollIndicator={false}>` com cabeçalho rolando junto e apenas `BottomDock` fixo na base.
- **Acessibilidade (ADS #18):** fonte `>= 16px` em labels/inputs e área de toque mínima `>= 48x48dp`.
- **5 Estados Obrigatórios:** `Loading`, `Success`, `Empty`, `Error` acionável (Título + Problema + Solução + `"Tentar novamente"`) e `Offline`.
- **Sigilo Financeiro (Regra 12):** todo bloco ou atalho financeiro deve estar dentro de `<PermissionGuard permission="financial">` (nunca expor ao perfil `AGRONOMO`).
- **Offline-First e Dados:** zero queries diretas do Supabase na tela; persistência via SQLite + `sync_outbox` + `SyncWorker.js`.

## 3. Código Plano Base (Esqueleto Padrão React Native)

```jsx
import React, { useState } from 'react';
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeContext';
import PermissionGuard from '../components/common/PermissionGuard';
import BottomDock from '../components/BottomDock';

export default function NovaTelaBase({ navigation }) {
    const { colors, metrics, touchTarget } = useTheme();
    const [status, setStatus] = useState('success'); // 'loading' | 'success' | 'empty' | 'error' | 'offline'

    return (
        <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
                    <LinearGradient colors={colors.headerGradient} style={styles.hero}>
                        <Text style={[styles.heroTitle, { color: colors.textOnPrimary }]}>Título da Tela</Text>
                    </LinearGradient>

                    <View style={styles.body}>
                        <PermissionGuard permission="financial">
                            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: metrics.cardRadius }]}>
                                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Bloco Financeiro Protegido</Text>
                            </View>
                        </PermissionGuard>

                        {status === 'empty' ? (
                            <Text style={[styles.bodyText, { color: colors.textSecondary }]}>Nenhum registro encontrado.</Text>
                        ) : null}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

            <BottomDock activeTab="campo" onSelectTab={(tab) => navigation.navigate(tab)} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1 },
    flex: { flex: 1 },
    scroll: { flexGrow: 1, paddingBottom: 96 },
    hero: { padding: 20, paddingBottom: 32 },
    heroTitle: { fontSize: 20, fontWeight: '800' },
    body: { padding: 20, gap: 14 },
    card: { padding: 16, borderWidth: 1 },
    cardTitle: { fontSize: 17, fontWeight: '700' },
    bodyText: { fontSize: 16 },
});
```
