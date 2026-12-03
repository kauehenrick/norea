export const lightColors = {
  background: '#F7F8FC',
  surface: '#FFFFFF',
  surfaceMuted: '#F0F2F8',
  textPrimary: '#19202D',
  textSecondary: '#697386',
  border: '#E5E8F0',
  primary: '#4F46E5',
  primaryPressed: '#4338CA',
  primarySoft: '#EEEDFF',
  focus: '#E35D6A',
  focusSoft: '#FFF0F2',
  success: '#16815B',
  successSoft: '#E7F7F0',
  warning: '#B86800',
  danger: '#C93647',
  disabled: '#C8CDD8',
  shadow: '#20263A',
};

export const darkColors: ColorTokens = {
  background: '#12141B',
  surface: '#1D202A',
  surfaceMuted: '#282C38',
  textPrimary: '#F4F6FC',
  textSecondary: '#A9B1C2',
  border: '#343949',
  primary: '#A7A1FF',
  primaryPressed: '#C1BDFF',
  primarySoft: '#302D58',
  focus: '#FF9AA5',
  focusSoft: '#4D2932',
  success: '#61D5A5',
  successSoft: '#173D31',
  warning: '#FFBC66',
  danger: '#FF9AA5',
  disabled: '#515867',
  shadow: '#000000',
};

export type ColorTokens = typeof lightColors;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 40 };
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
