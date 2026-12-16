import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

export default function OtpBoxes({ code, onChange, busy, invalid, autoFocus = false }: {
  code: string;
  onChange: (value: string) => void;
  busy: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const [otpFocused, setOtpFocused] = useState(false);
  return (
    <View style={otpStyles.container}>
      <View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={otpStyles.row}
      >
        {Array.from({ length: 6 }, (_, index) => (
          <View
            key={index}
            style={[
              otpStyles.block,
              !!code[index] && otpStyles.filled,
              otpFocused &&
                index === Math.min(code.length, 5) &&
                otpStyles.active,
              invalid && otpStyles.invalid,
            ]}
          >
            <Text style={otpStyles.digit}>{code[index] || ""}</Text>
          </View>
        ))}
      </View>
      {/* One native input preserves full-code paste, autofill and backspace. */}
      <TextInput
        accessibilityLabel="6-digit verification code"
        style={otpStyles.nativeInput}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        autoFocus={autoFocus}
        value={code}
        onChangeText={(text) => {
          onChange(text.replace(/\D/g, "").slice(0, 6));
        }}
        editable={!busy}
        caretHidden
        underlineColorAndroid="transparent"
        selectionColor="transparent"
        onFocus={() => setOtpFocused(true)}
        onBlur={() => setOtpFocused(false)}
      />
    </View>
  );
}

const otpStyles = StyleSheet.create({
  container: { height: 58, position: "relative" },
  row: { flex: 1, flexDirection: "row", gap: 8 },
  block: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#F0EBE8",
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  filled: { backgroundColor: "#FFF3EE", borderColor: "#FFD6C2" },
  active: { borderColor: "#FF5200", borderWidth: 2 },
  invalid: { borderColor: "#B42318" },
  digit: { fontSize: 24, fontWeight: "700", color: "#1C1C1C" },
  nativeInput: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.011,
    color: "transparent",
    backgroundColor: "transparent",
    fontSize: 24,
    padding: 0,
  },
});
