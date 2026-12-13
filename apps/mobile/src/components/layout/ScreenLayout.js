import React from 'react';
import { View, StyleSheet, SafeAreaView, StatusBar, ScrollView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme/ThemeContext';
import ScreenHeader from '../common/ScreenHeader';

export default function ScreenLayout({
    children,
    title,
    subtitle,
    onBack,
    rightActions,
    showBack = true,
    scrollable = false,
    contentContainerStyle,
    gradientColors, // custom gradient colors [top, bottom]
    headerContent,  // custom header children (e.g. tabs)
    noPadding = false,
}) {
    const { colors } = useTheme();
    const colorsToUse = gradientColors || colors.headerGradient;

    const ContentWrapper = scrollable ? ScrollView : View;
    const wrapperProps = scrollable 
        ? { 
            showsVerticalScrollIndicator: false, 
            contentContainerStyle: [styles.scrollContent, contentContainerStyle] 
          } 
        : { 
            style: [styles.viewContent, contentContainerStyle] 
          };

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            
            <LinearGradient colors={colorsToUse} style={styles.headerGradient}>
                <SafeAreaView>
                    {(title || showBack) && (
                        <ScreenHeader 
                            title={title} 
                            subtitle={subtitle} 
                            onBack={onBack}
                            rightActions={rightActions}
                            showBack={showBack}
                            // Forces text/icon colors to white for the header gradient
                            forceDarkTheme={true} 
                        />
                    )}
                    {headerContent}
                </SafeAreaView>
            </LinearGradient>

            <ContentWrapper {...wrapperProps}>
                <View style={noPadding ? styles.noPadding : styles.padding}>
                    {children}
                </View>
            </ContentWrapper>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    headerGradient: {
        borderBottomLeftRadius: 30,
        borderBottomRightRadius: 30,
        paddingBottom: 20,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0,
    },
    scrollContent: {
        flexGrow: 1,
        paddingBottom: 100,
    },
    viewContent: {
        flex: 1,
    },
    padding: {
        flex: 1,
        padding: 20,
    },
    noPadding: {
        flex: 1,
    }
});
