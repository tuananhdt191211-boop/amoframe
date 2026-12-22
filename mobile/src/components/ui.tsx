import { Image, type ImageProps } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { photoSource } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { font, useColors, type ColorName } from "@/lib/theme";
import { Icon, type IconName } from "./icon";

/* ───────── Chữ ───────── */

type TxtProps = { children: ReactNode; size?: number; weight?: keyof typeof font; color?: ColorName | `#${string}`; style?: StyleProp<TextStyle>; lines?: number; heading?: boolean; numeric?: boolean };

export function Txt({ children, size = 15, weight = "regular", color = "ink", style, lines, heading, numeric }: TxtProps) {
  const c = useColors();
  const tight = weight === "display" ? 1.16 : size >= 19 ? 1.25 : 1.45;
  return (
    <Text
      role={heading ? "heading" : undefined}
      numberOfLines={lines}
      maxFontSizeMultiplier={1.5}
      style={[
        { fontFamily: font[weight], fontSize: size, lineHeight: Math.round(size * tight), color: color.startsWith("#") ? color : c[color as ColorName], letterSpacing: size >= 19 && weight !== "display" ? size * -0.02 : 0 },
        numeric && { fontVariant: ["tabular-nums"] },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export const Mute = (p: TxtProps) => <Txt size={13.5} color="mute" {...p} />;

/* ───────── Ảnh ───────── */

/** Ảnh trong Studio (cần khóa đăng nhập). Không có ảnh thì hiện nền với biểu tượng */
export function Photo({ id, variant = "thumb", style, label, contentFit = "cover", icon = "album" }: { id: string | null | undefined; variant?: "thumb" | "preview"; style?: ImageProps["style"]; label?: string; contentFit?: ImageProps["contentFit"]; icon?: IconName }) {
  const c = useColors();
  if (!id) {
    return (
      <View style={[{ backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }, style as StyleProp<ViewStyle>]}>
        <Icon name={icon} color="mute" />
      </View>
    );
  }
  return (
    <Image
      source={photoSource(id, variant)}
      // Bản nhỏ đã có sẵn trong máy thì hiện trước trong lúc tải bản lớn
      placeholder={variant === "preview" ? photoSource(id) : undefined}
      placeholderContentFit={contentFit}
      style={[{ backgroundColor: contentFit === "cover" ? c.soft : undefined }, style]}
      contentFit={contentFit}
      // Khung ngang cắt ảnh dọc: giữ phần trên, nơi thường có gương mặt
      contentPosition={contentFit === "cover" ? { left: "50%", top: "15%" } : "center"}
      transition={150}
      recyclingKey={id}
      accessibilityLabel={label}
      alt={label ?? ""}
    />
  );
}
export const Thumb = ({ id, icon }: { id: string | null | undefined; icon?: IconName }) => <Photo id={id} icon={icon} style={{ width: 52, height: 52, borderRadius: 14 }} />;

/** Lớp tối dần ở chân ảnh để chữ trắng luôn đọc được */
export const Shade = ({ from = 0.35 }: { from?: number }) => (
  <LinearGradient colors={["#1a060b00", "#1a060bd9", "#1a060be6"]} locations={[from, Math.min(from + 0.42, 0.9), 1]} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
);

/* ───────── Nút ───────── */

const pressed = ({ pressed }: { pressed: boolean }) => ({ opacity: pressed ? 0.7 : 1 });

export function Btn({ children, icon, primary, onPress, disabled, busy, style }: { children: ReactNode; icon?: IconName; primary?: boolean; onPress: () => void; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const off = disabled || busy;
  return (
    <Pressable
      role="button"
      aria-disabled={off}
      aria-busy={busy}
      disabled={off}
      onPress={onPress}
      style={(s) => [{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, minHeight: 50, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: primary ? c.red : c.soft }, pressed(s), disabled && { opacity: 0.45 }, style]}
    >
      {busy ? <ActivityIndicator color={primary ? "#ffffff" : c.ink} /> : icon && <Icon name={icon} color={primary ? "#ffffff" : "ink"} />}
      <Txt weight="semibold" color={primary ? "#ffffff" : "ink"} style={{ flexShrink: 1, textAlign: "center" }}>
        {children}
      </Txt>
    </Pressable>
  );
}

export function RoundBtn({ icon, label, onPress, solid, disabled }: { icon: IconName; label: string; onPress: () => void; /** trên ảnh: nền trắng */ solid?: boolean; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable role="button" aria-label={label} disabled={disabled} onPress={onPress} style={(s) => [{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: solid ? "#ffffff" : c.soft }, pressed(s), disabled && { opacity: 0.35 }]}>
      <Icon name={icon} color={solid ? "#1d1216" : "ink"} />
    </Pressable>
  );
}

export const LinkBtn = ({ children, onPress }: { children: ReactNode; onPress: () => void }) => (
  <Pressable role="button" onPress={onPress} hitSlop={12} style={pressed}>
    <Txt size={14} weight="semibold" color="redText">
      {children}
    </Txt>
  </Pressable>
);

export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
export function BackBtn({ solid, icon = "back", onPress = goBack }: { solid?: boolean; icon?: "back" | "x"; onPress?: () => void }) {
  const { t } = useI18n();
  return <RoundBtn icon={icon} label={icon === "x" ? t("Đóng", "Close") : t("Quay lại", "Back")} onPress={onPress} solid={solid} />;
}

/* ───────── Khung màn ───────── */

/** Màn cuộn chuẩn: chừa tai thỏ, kéo xuống để tải lại, bàn phím không che ô nhập */
export function Screen({ children, header, top = true, modal, refreshing, onRefresh, footer }: { children: ReactNode; header?: ReactNode; top?: boolean; /** thẻ trượt lên: iOS đã tự chừa phía trên */ modal?: boolean; refreshing?: boolean; onRefresh?: () => void; footer?: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: modal && Platform.OS === "ios" ? 8 : top ? insets.top : 0 }}>
      {header}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 32 + (footer ? 0 : insets.bottom) }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.redText} colors={[c.red]} /> : undefined}
      >
        {children}
      </ScrollView>
      {footer && <View style={{ borderTopWidth: 1, borderColor: c.line, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(16, insets.bottom), gap: 10 }}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

/** Đầu màn chính: tên lớn, dòng phụ, nút bên phải */
export function BigTitle({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14 }}>
      <View style={{ flex: 1 }}>
        <Txt size={28} weight="semibold" heading>
          {title}
        </Txt>
        {sub && (
          <Mute size={14} style={{ marginTop: 2 }}>
            {sub}
          </Mute>
        )}
      </View>
      {children}
    </View>
  );
}

/** Đầu màn con: nút quay lại và tên */
export function Bar({ title, close, onBack, children }: { title: string; close?: boolean; /** Form mở ngay trong màn: quay lại danh sách thay vì rời màn */ onBack?: () => void; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 }}>
      <BackBtn icon={close ? "x" : "back"} onPress={onBack} />
      <Txt size={18} weight="semibold" heading lines={2} style={{ flex: 1 }}>
        {title}
      </Txt>
      {children}
    </View>
  );
}

/** Ảnh bìa lớn đầu màn chi tiết */
export function Cover({ id, title, sub, children }: { id: string | null | undefined; title: string; sub?: string; children?: ReactNode }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ height: (id ? 300 : 190) + top, backgroundColor: c.deep, justifyContent: "flex-end" }}>
      {id && (
        <>
          <Photo id={id} variant="preview" style={{ position: "absolute", inset: 0 }} />
          <Shade from={0.3} />
        </>
      )}
      <View style={{ position: "absolute", top: top + 10, left: 14, right: 14, flexDirection: "row", justifyContent: "space-between" }}>
        <BackBtn solid />
        <View style={{ flexDirection: "row", gap: 8 }}>{children}</View>
      </View>
      <View style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
        <Txt size={34} weight="display" color="#ffffff" heading lines={3}>
          {title}
        </Txt>
        {sub && (
          <Txt color="#ffffff" style={{ marginTop: 2 }}>
            {sub}
          </Txt>
        )}
      </View>
    </View>
  );
}

export function Section({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ paddingHorizontal: 20, paddingTop: 26 }, style]}>
      {title && (
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
          <Txt size={19} weight="semibold" heading style={{ flexShrink: 1 }}>
            {title}
          </Txt>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

/* ───────── Hàng trong danh sách ───────── */

type RowProps = { first?: boolean; left?: ReactNode; icon?: IconName; title: string; sub?: ReactNode; right?: ReactNode; href?: Href; onPress?: () => void };

export function Row({ first, left, icon, title, sub, right, href, onPress }: RowProps) {
  const c = useColors();
  const go = onPress ?? (href ? () => router.push(href) : undefined);
  const body = (
    <>
      {left ?? (icon && <Icon name={icon} />)}
      <View style={{ flex: 1 }}>
        <Txt weight="semibold" lines={2}>
          {title}
        </Txt>
        {typeof sub === "string" ? <Mute>{sub}</Mute> : sub}
      </View>
      {right}
      {go && !right && <Icon name="next" color="mute" size={18} />}
    </>
  );
  const style: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 62, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: c.line };
  return go ? (
    <Pressable role="button" onPress={go} style={(s) => [style, pressed(s)]}>
      {body}
    </Pressable>
  ) : (
    <View style={style}>{body}</View>
  );
}

export const Tag = ({ children, tone = "mute" }: { children: ReactNode; tone?: "mute" | "ok" | "warn" | "redText" }) => (
  <Txt size={13} weight="semibold" color={tone}>
    {children}
  </Txt>
);

export const Money = ({ children, color }: { children: ReactNode; color?: ColorName }) => (
  <Txt weight="semibold" numeric color={color} style={{ textAlign: "right" }}>
    {children}
  </Txt>
);

/* ───────── Chọn ───────── */

export function Chip({ on, onPress, children }: { on?: boolean; onPress: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable role="button" aria-pressed={!!on} onPress={onPress} style={(s) => [{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent" }, pressed(s)]}>
      <Txt size={14} weight="medium" color={on ? "bg" : "ink"}>
        {children}
      </Txt>
    </Pressable>
  );
}

export function Seg<K extends string>({ value, onChange, options }: { value: K; onChange: (k: K) => void; options: readonly (readonly [K, string])[] }) {
  const c = useColors();
  return (
    <View role="tablist" style={{ flexDirection: "row", backgroundColor: c.soft, borderRadius: 15, padding: 4 }}>
      {options.map(([k, label]) => (
        <Pressable key={k} role="tab" aria-selected={k === value} onPress={() => onChange(k)} style={{ flex: 1, minHeight: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, backgroundColor: k === value ? c.bg : "transparent" }}>
          <Txt size={14} weight="semibold" color={k === value ? "ink" : "mute"} lines={1}>
            {label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <Pressable role="switch" aria-checked={on} aria-label={label} onPress={() => onChange(!on)} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56 }}>
      <Txt weight="medium" style={{ flex: 1 }}>
        {label}
      </Txt>
      <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? c.red : c.line, alignItems: on ? "flex-end" : "flex-start" }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "#ffffff" }} />
      </View>
    </Pressable>
  );
}

/* ───────── Ô nhập ───────── */

export const Label = ({ children }: { children: ReactNode }) => (
  <Txt size={14} weight="semibold" style={{ marginTop: 18, marginBottom: 7 }}>
    {children}
  </Txt>
);
export const Hint = ({ children, error }: { children: ReactNode; error?: boolean }) => (
  <Txt size={14} color={error ? "redText" : "mute"} weight={error ? "medium" : "regular"} style={{ marginTop: 7 }}>
    {children}
  </Txt>
);

export function Field({ label, error, hint, style, ...input }: { label?: string; error?: string; hint?: string } & TextInputProps) {
  const c = useColors();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ flexGrow: 1, flexShrink: 1 }}>
      {label && <Label>{label}</Label>}
      <TextInput
        aria-label={label ?? input.placeholder}
        placeholderTextColor={c.mute}
        maxFontSizeMultiplier={1.5}
        {...input}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[
          { minHeight: 50, borderWidth: 1, borderColor: error ? c.redText : focus ? c.ink : c.line, backgroundColor: c.soft, borderRadius: 15, paddingVertical: 12, paddingHorizontal: 15, fontFamily: font.regular, fontSize: 16, color: c.ink },
          input.multiline && { minHeight: 96, textAlignVertical: "top" },
          style,
        ]}
      />
      {error ? <Hint error>{error}</Hint> : hint ? <Hint>{hint}</Hint> : null}
    </View>
  );
}

/* ───────── Trạng thái ───────── */

/** Chưa có dữ liệu: đang tải, hoặc lỗi kèm nút thử lại */
export function Waiting({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const c = useColors();
  const { t } = useI18n();
  return (
    <View style={{ padding: 32, gap: 16, alignItems: "center" }}>
      {error ? (
        <>
          <Txt style={{ textAlign: "center" }}>{error}</Txt>
          <Btn onPress={onRetry}>{t("Thử lại", "Try again")}</Btn>
        </>
      ) : (
        <ActivityIndicator size="large" color={c.redText} aria-label={t("Đang tải", "Loading")} />
      )}
    </View>
  );
}

export function Empty({ children, action, onPress }: { children: ReactNode; action?: string; onPress?: () => void }) {
  return (
    <View style={{ gap: 14, paddingVertical: 8 }}>
      <Txt color="mute">{children}</Txt>
      {action && onPress && (
        <Btn primary onPress={onPress}>
          {action}
        </Btn>
      )}
    </View>
  );
}
