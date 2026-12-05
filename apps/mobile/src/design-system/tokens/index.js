import { Platform } from 'react-native';
import {
  AGRO_COLORS,
  AGRO_GRADIENTS,
  AGRO_RADIUS,
  AGRO_SPACING,
  AGRO_SIZES,
  AGRO_TYPOGRAPHY,
  AGRO_TOKENS,
} from '@agrogb/ui';

export {
  AGRO_COLORS,
  AGRO_GRADIENTS,
  AGRO_RADIUS,
  AGRO_SPACING,
  AGRO_SIZES,
  AGRO_TYPOGRAPHY,
  AGRO_TOKENS,
};

export const AGRO_SHADOWS = {
  card: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
    },
    android: {
      elevation: 6,
    },
    default: {},
  }),
};
