import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { homeAgricultorStyles as styles } from '../../screens/styles/homeAgricultorStyles';

export default function HomeSummaryCarousel({
    summaryCards,
    activeCarouselIdx,
    onCarouselScroll,
    colors,
}) {
    return (
        <View>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.leafTrack}
                onScroll={onCarouselScroll}
                scrollEventThrottle={32}
                decelerationRate="fast"
            >
                {summaryCards.map((card) => (
                    <TouchableOpacity
                        key={card.id}
                        testID={`home-leaf-card-${card.id}`}
                        activeOpacity={0.82}
                        onPress={card.onPress}
                        style={[
                            styles.leafCard,
                            {
                                backgroundColor: card.amber
                                    ? colors.amberCardBg
                                    : colors.card,
                                borderColor: card.amber
                                    ? colors.amberCardBorder
                                    : colors.border,
                                borderLeftColor: card.amber
                                    ? colors.warning
                                    : colors.primary,
                                shadowColor: colors.textPrimary,
                            },
                        ]}
                    >
                        <View style={styles.leafTop}>
                            <View
                                style={[
                                    styles.leafIco,
                                    {
                                        backgroundColor: card.amber
                                            ? colors.amberBg
                                            : colors.trustBg,
                                    },
                                ]}
                            >
                                <Ionicons
                                    name={card.icon}
                                    size={20}
                                    color={
                                        card.amber
                                            ? colors.warning
                                            : colors.primary
                                    }
                                />
                            </View>
                            <View
                                style={[
                                    styles.leafTag,
                                    {
                                        backgroundColor: card.amber
                                            ? colors.amberBg
                                            : colors.leafTagBg,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.leafTagText,
                                        {
                                            color: card.amber
                                                ? colors.warningDeep
                                                : colors.primary,
                                        },
                                    ]}
                                >
                                    {card.tag}
                                </Text>
                            </View>
                        </View>

                        <View>
                            <Text
                                style={[
                                    styles.leafTitle,
                                    { color: colors.textPrimary },
                                ]}
                                numberOfLines={1}
                            >
                                {card.title}
                            </Text>
                            <Text
                                style={[
                                    styles.leafSub,
                                    { color: colors.textSecondary },
                                ]}
                                numberOfLines={2}
                            >
                                {card.subtitle}
                            </Text>
                        </View>

                        <View
                            style={[
                                styles.leafFoot,
                                {
                                    borderTopColor: card.amber
                                        ? colors.amberBg
                                        : colors.bgSec,
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.leafFootText,
                                    {
                                        color: card.amber
                                            ? colors.warningDeep
                                            : colors.primary,
                                    },
                                ]}
                            >
                                {card.footer}
                            </Text>
                            <Ionicons
                                name="chevron-forward"
                                size={14}
                                color={
                                    card.amber
                                        ? colors.warningDeep
                                        : colors.primary
                                }
                            />
                        </View>
                    </TouchableOpacity>
                ))}
            </ScrollView>

            {/* PAGINAÇÃO COM DOTS + ARRASTE PARA O LADO */}
            <View style={styles.carouselFoot}>
                <View style={styles.dotsRow}>
                    {summaryCards.map((card, idx) => {
                        const isActiveDot = idx === activeCarouselIdx;
                        return (
                            <View
                                key={card.id}
                                style={[
                                    styles.dot,
                                    isActiveDot ? styles.dotActive : null,
                                    {
                                        backgroundColor: isActiveDot
                                            ? colors.primary
                                            : colors.inputBorder,
                                    },
                                ]}
                            />
                        );
                    })}
                </View>
                <View style={styles.swipeHintRow}>
                    <Text
                        style={[
                            styles.swipeHintText,
                            { color: colors.textMuted },
                        ]}
                    >
                        Arraste para o lado ({summaryCards.length})
                    </Text>
                    <Ionicons
                        name="chevron-forward"
                        size={13}
                        color={colors.textMuted}
                    />
                </View>
            </View>
        </View>
    );
}
