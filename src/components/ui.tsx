import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { ComponentProps, ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import { useSettings } from '@/state/settings';
import { font, radius, type, useTheme } from '@/theme';

export type IconName = ComponentProps<typeof Feather>['name'];

export function haptic(kind: 'tap' | 'success' | 'warning' | 'heavy' = 'tap') {
  if (!useSettings.getState().haptics) return;
  if (kind === 'tap') void Haptics.selectionAsync();
  else if (kind === 'heavy') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  else void Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
}

// ---------- Text ----------

type TxtProps = TextProps & {
  v?: keyof typeof type;
  color?: string;
  dim?: boolean;
  faint?: boolean;
  center?: boolean;
};
export function Txt({ v = 'body', color, dim, faint, center, style, ...rest }: TxtProps) {
  const c = useTheme();
  return (
    <Text
      {...rest}
      style={[
        type[v],
        { color: color ?? (faint ? c.textFaint : dim ? c.textDim : c.text) },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}

/** A number + unit read-out using condensed tabular numerals. */
export function Readout({
  value,
  unit,
  size = 34,
  color,
  unitColor,
  align = 'left',
  weight = 'num',
  style,
}: {
  value: string;
  unit?: string;
  size?: number;
  color?: string;
  unitColor?: string;
  align?: 'left' | 'center' | 'right';
  weight?: 'num' | 'numBold' | 'numMedium';
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'baseline', gap: size * 0.12 },
        align === 'center' && { justifyContent: 'center' },
        align === 'right' && { justifyContent: 'flex-end' },
        style,
      ]}>
      <Text
        numberOfLines={1}
        style={{
          fontFamily: font[weight],
          fontSize: size,
          lineHeight: size * 1.05,
          color: color ?? c.text,
          fontVariant: ['tabular-nums'],
          letterSpacing: -size * 0.01,
        }}>
        {value}
      </Text>
      {unit ? (
        <Text
          numberOfLines={1}
          style={{
            fontFamily: font.medium,
            fontSize: Math.max(13, size * 0.38),
            color: unitColor ?? c.textDim,
          }}>
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- Surfaces ----------

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.line,
        },
        padded && { padding: 16 },
        style,
      ]}>
      {children}
    </View>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, marginTop: 4, paddingHorizontal: 4 }}>
      <Txt v="label" dim>
        {children}
      </Txt>
      {right}
    </View>
  );
}

// ---------- Buttons ----------

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'rec';
  size?: 'lg' | 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
  hapticKind?: 'tap' | 'success' | 'heavy' | null;
};

export function Button({ label, icon, variant = 'secondary', size = 'md', style, onPress, hapticKind = 'tap', disabled, ...rest }: ButtonProps) {
  const c = useTheme();
  const h = size === 'lg' ? 64 : size === 'md' ? 52 : 40;
  const bg =
    variant === 'primary' ? c.accent : variant === 'rec' ? c.rec : variant === 'danger' ? c.recSoft : variant === 'ghost' ? 'transparent' : c.surfaceHi;
  const fg =
    variant === 'primary' ? c.onAccent : variant === 'rec' ? '#fff' : variant === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={(e) => {
        if (hapticKind) haptic(hapticKind);
        onPress?.(e);
      }}
      style={({ pressed }) => [
        {
          height: h,
          borderRadius: size === 'sm' ? radius.sm : radius.md,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingHorizontal: size === 'sm' ? 14 : 20,
          opacity: disabled ? 0.4 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        variant === 'ghost' && { borderWidth: 1, borderColor: c.lineStrong },
        style,
      ]}>
      {icon ? <Feather name={icon} size={size === 'lg' ? 22 : 18} color={fg} /> : null}
      <Text style={{ fontFamily: font.semibold, fontSize: size === 'lg' ? 19 : size === 'md' ? 17 : 15, color: fg }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  size = 52,
  tone = 'default',
  style,
}: {
  icon: IconName;
  onPress?: () => void;
  label: string;
  size?: number;
  tone?: 'default' | 'accent' | 'overlay';
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const bg = tone === 'accent' ? c.accent : tone === 'overlay' ? 'rgba(0,0,0,0.62)' : c.surfaceHi;
  const fg = tone === 'accent' ? c.onAccent : tone === 'overlay' ? '#fff' : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        haptic('tap');
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.75 : 1,
        },
        tone === 'overlay' && { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
        style,
      ]}>
      <Feather name={icon} size={size * 0.4} color={fg} />
    </Pressable>
  );
}

/**
 * Press-and-hold to confirm. Finishing a job shouldn't be one bump of the
 * steering wheel or a gloved thumb away.
 */
export function HoldButton({
  label,
  holdLabel = 'Keep holding…',
  icon,
  onComplete,
  duration = 900,
  compact = false,
  style,
}: {
  label: string;
  /** Smaller text for tight rows (landscape). */
  compact?: boolean;
  holdLabel?: string;
  icon?: IconName;
  onComplete: () => void;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const [progress] = useState(() => new Animated.Value(0));
  const [holding, setHolding] = useState(false);
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const [width, setWidth] = useState(0);

  const begin = () => {
    setHolding(true);
    haptic('tap');
    anim.current = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.current.start(({ finished }) => {
      if (finished) {
        haptic('success');
        setHolding(false);
        progress.setValue(0);
        onComplete();
      }
    });
  };
  const cancel = () => {
    anim.current?.stop();
    setHolding(false);
    Animated.timing(progress, { toValue: 0, duration: 180, useNativeDriver: false }).start();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. Press and hold.`}
      onPressIn={begin}
      onPressOut={cancel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        {
          height: 64,
          borderRadius: radius.md,
          backgroundColor: c.recSoft,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: compact ? 8 : 10,
          paddingHorizontal: 10,
          borderWidth: 1,
          borderColor: c.rec,
        },
        style,
      ]}>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: progress.interpolate({ inputRange: [0, 1], outputRange: [0, width] }),
          backgroundColor: c.rec,
        }}
      />
      {icon ? <Feather name={icon} size={compact ? 17 : 20} color={holding ? '#fff' : c.rec} /> : null}
      <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: compact ? 16 : 18, color: holding ? '#fff' : c.rec }}>
        {holding ? holdLabel : label}
      </Text>
    </Pressable>
  );
}

// ---------- Inputs ----------

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  style,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: c.surfaceHi, borderRadius: radius.sm + 2, padding: 3 }, style]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) {
                haptic('tap');
                onChange(o.value);
              }
            }}
            style={{
              flex: 1,
              height: 38,
              borderRadius: radius.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? (c.scheme === 'dark' ? c.lineStrong : c.surface) : 'transparent',
            }}>
            <Text style={{ fontFamily: on ? font.semibold : font.medium, fontSize: 15, color: on ? c.text : c.textDim }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ListRow({
  label,
  detail,
  value,
  icon,
  onPress,
  right,
  last,
  destructive,
}: {
  label: string;
  detail?: string;
  value?: string;
  icon?: IconName;
  onPress?: () => void;
  right?: ReactNode;
  last?: boolean;
  destructive?: boolean;
}) {
  const c = useTheme();
  const content = (
    <View
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 14,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: c.line,
      }}>
      {icon ? <Feather name={icon} size={19} color={destructive ? c.danger : c.textDim} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyStrong" color={destructive ? c.danger : undefined}>
          {label}
        </Txt>
        {detail ? (
          <Txt v="small" dim>
            {detail}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt v="body" dim>
          {value}
        </Txt>
      ) : null}
      {right}
      {onPress && !right ? <Feather name="chevron-right" size={18} color={c.textFaint} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      style={({ pressed }) => ({ backgroundColor: pressed ? c.surfaceHi : 'transparent' })}>
      {content}
    </Pressable>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const c = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={(v) => {
        haptic('tap');
        onChange(v);
      }}
      trackColor={{ true: c.accent, false: c.lineStrong }}
      thumbColor={c.scheme === 'dark' ? (value ? '#0A0C05' : '#9BA294') : '#fff'}
      ios_backgroundColor={c.lineStrong}
    />
  );
}

/**
 * Numeric entry with a unit suffix. Keeps its own text state so partially
 * typed numbers ("1.", "") aren't fought by the parent.
 */
export function NumberField({
  value,
  onChange,
  unit,
  placeholder,
  style,
  inputStyle,
  autoFocus,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  unit?: string;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  autoFocus?: boolean;
}) {
  const c = useTheme();
  const fmt = (n: number | null) => (n == null ? '' : String(Number(n.toFixed(3))));
  const [text, setText] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(value));
  }, [value]);
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: c.surfaceHi,
          borderRadius: radius.sm + 2,
          paddingHorizontal: 14,
          height: 52,
          gap: 8,
        },
        style,
      ]}>
      <TextInput
        value={text}
        autoFocus={autoFocus}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          setText(fmt(value));
        }}
        onChangeText={(t) => {
          setText(t);
          const n = Number(t.replace(',', '.'));
          onChange(t.trim() === '' || !Number.isFinite(n) ? null : n);
        }}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        keyboardType="decimal-pad"
        returnKeyType="done"
        selectionColor={c.accentInk}
        style={[{ flex: 1, fontFamily: font.num, fontSize: 24, color: c.text, paddingVertical: 0, fontVariant: ['tabular-nums'] }, inputStyle]}
      />
      {unit ? <Txt dim style={{ fontFamily: font.medium }}>{unit}</Txt> : null}
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  max = Infinity,
  format,
  unit,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
  format: (v: number) => string;
  unit?: string;
}) {
  const c = useTheme();
  const btn = (icon: IconName, delta: number, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        const next = Math.min(max, Math.max(min, Math.round((value + delta) / step) * step));
        if (next !== value) {
          haptic('tap');
          onChange(Number(next.toFixed(4)));
        }
      }}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.sm,
        backgroundColor: pressed ? c.lineStrong : c.surfaceHi,
        alignItems: 'center',
        justifyContent: 'center',
      })}>
      <Feather name={icon} size={20} color={c.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {btn('minus', -step, 'Decrease')}
      <Readout value={format(value)} unit={unit} size={30} align="center" style={{ minWidth: 92 }} />
      {btn('plus', step, 'Increase')}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }, style]} />;
}

export { Feather };
