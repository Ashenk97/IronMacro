import { brand } from "@ironmacro/config";
import { useEffect, useState, type ComponentProps } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/lib/auth-context";

type Mode = "sign-in" | "register" | "reset" | "update";

export function AuthScreen() {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>(auth.needsPasswordUpdate ? "update" : "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (auth.linkError) setError(auth.linkError);
  }, [auth.linkError]);

  const activeMode = auth.needsPasswordUpdate ? "update" : mode;

  async function submit() {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result =
        activeMode === "sign-in"
          ? await auth.signIn(email, password)
          : activeMode === "register"
            ? password === confirm
              ? await auth.signUp(email, password, fullName)
              : { error: "Those passwords do not match." }
            : activeMode === "reset"
              ? await auth.requestPasswordReset(email)
              : password === confirm
                ? await auth.updatePassword(password)
                : { error: "Those passwords do not match." };
      setError(result.error ?? null);
      setMessage(result.message ?? null);
    } finally {
      setPending(false);
    }
  }

  async function startProvider(provider: "google" | "apple") {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await auth.signInWithProvider(provider);
      setError(result.error ?? null);
      setMessage(result.message ?? null);
    } finally {
      setPending(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ThemedText type="small" themeColor="textSecondary">
              {brand.name}
            </ThemedText>
            <ThemedText type="subtitle">{title(activeMode)}</ThemedText>
            <ThemedText themeColor="textSecondary">{description(activeMode)}</ThemedText>

            {activeMode === "sign-in" || activeMode === "register" ? (
              <View style={styles.oauth}>
                <OAuthButton
                  label="Sign in with Google"
                  disabled={pending}
                  onPress={() => void startProvider("google")}
                />
                <OAuthButton
                  label="Sign in with Apple"
                  disabled={pending}
                  onPress={() => void startProvider("apple")}
                />
                <ThemedText type="small" themeColor="textSecondary" style={styles.or}>
                  or
                </ThemedText>
              </View>
            ) : null}

            {activeMode === "register" ? (
              <Field label="Name" value={fullName} onChangeText={setFullName} autoComplete="name" />
            ) : null}
            {activeMode === "update" ? null : (
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
              />
            )}
            {activeMode === "reset" ? null : (
              <Field
                label={activeMode === "update" ? "New password" : "Password"}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={activeMode === "sign-in" ? "current-password" : "new-password"}
              />
            )}
            {activeMode === "register" || activeMode === "update" ? (
              <Field
                label="Confirm password"
                value={confirm}
                onChangeText={setConfirm}
                secureTextEntry
                autoComplete="new-password"
              />
            ) : null}

            {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
            {message ? <ThemedText themeColor="textSecondary">{message}</ThemedText> : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={submitLabel(activeMode)}
              disabled={pending}
              onPress={() => void submit()}
              style={({ pressed }) => [styles.submit, pressed && styles.pressed, pending && styles.disabled]}
            >
              <ThemedText style={styles.submitText}>{submitLabel(activeMode)}</ThemedText>
            </Pressable>

            {activeMode === "update" ? null : (
              <View style={styles.links}>
                {activeMode === "sign-in" ? (
                  <>
                    <TextButton label="Create an account" onPress={() => switchMode(setMode, "register", setError, setMessage)} />
                    <TextButton label="Forgot password" onPress={() => switchMode(setMode, "reset", setError, setMessage)} />
                  </>
                ) : (
                  <TextButton label="Back to sign in" onPress={() => switchMode(setMode, "sign-in", setError, setMessage)} />
                )}
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

function Field(props: ComponentProps<typeof TextInput> & { label: string }) {
  const { label, style, ...inputProps } = props;
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="small">{label}</ThemedText>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }, style]}
      />
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <ThemedText type="linkPrimary">{label}</ThemedText>
    </Pressable>
  );
}

function OAuthButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.oauthButton,
        { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

function switchMode(
  setMode: (mode: Mode) => void,
  mode: Mode,
  setError: (value: string | null) => void,
  setMessage: (value: string | null) => void,
) {
  setError(null);
  setMessage(null);
  setMode(mode);
}

function title(mode: Mode): string {
  if (mode === "register") return "Create account";
  if (mode === "reset") return "Reset password";
  if (mode === "update") return "Choose a new password";
  return "Sign in";
}

function description(mode: Mode): string {
  if (mode === "register") return "A profile is created when the account is confirmed.";
  if (mode === "reset") return "We will email a link that brings you back to this app.";
  if (mode === "update") return "This replaces the password on your account.";
  return `Use the email and password on your ${brand.name} account.`;
}

function submitLabel(mode: Mode): string {
  if (mode === "register") return "Create account";
  if (mode === "reset") return "Send reset link";
  if (mode === "update") return "Update password";
  return "Sign in";
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    gap: Spacing.three,
    padding: Spacing.four,
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  field: { gap: Spacing.one },
  input: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    backgroundColor: "#F0F0F3",
    color: "#000000",
    fontSize: 16,
  },
  submit: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#111111",
  },
  submitText: { color: "#ffffff", fontWeight: "600" },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
  error: { color: "#b42318" },
  links: { flexDirection: "row", justifyContent: "space-between", gap: Spacing.three },
  oauth: { gap: Spacing.two },
  oauthButton: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  or: { textAlign: "center" },
});
