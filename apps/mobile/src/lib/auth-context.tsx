import { isSupabaseConfigured } from "@ironmacro/db";
import * as Linking from "expo-linking";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  beginVoluntarySignOut,
  endVoluntarySignOut,
  isVoluntarySignOut,
} from "@/lib/session-recovery/service";
import { deviceIsOnlineNow } from "@/lib/session-recovery/network";
import { readPersistedAuthSession } from "@/lib/session-recovery/persist";
import { shouldHoldSession } from "@/lib/session-recovery/policy";
import { completeOAuthRedirect, startOAuthSignIn, type OAuthProvider } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";

type AuthStatus = "loading" | "signed-in" | "signed-out" | "local";

interface AuthResult {
  error?: string;
  message?: string;
}

interface AuthContextValue {
  status: AuthStatus;
  email: string | null;
  needsPasswordUpdate: boolean;
  linkError: string | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signInWithProvider: (provider: OAuthProvider) => Promise<AuthResult>;
  signUp: (email: string, password: string, fullName: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const configured = isSupabaseConfigured(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(!configured);
  const [needsPasswordUpdate, setNeedsPasswordUpdate] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    const apply = (event: string, emailAddress: string | null) => {
      void resolveEmail(event, emailAddress).then((next) => {
        if (!active) return;
        setEmail(next);
        setReady(true);
      });
    };

    void supabase.auth.getSession().then(({ data }) => {
      apply("INITIAL_SESSION", data.session?.user.email ?? null);
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      apply(event, session?.user.email ?? null);
      if (event === "PASSWORD_RECOVERY") setNeedsPasswordUpdate(true);
      if (event === "SIGNED_OUT") setNeedsPasswordUpdate(false);
    });

    const capture = (url: string | null) => {
      if (!url) return;
      void completeOAuthRedirect(url).then((message) => {
        if (active && message) setLinkError(message);
      });
    };
    void Linking.getInitialURL().then(capture);
    const subscription = Linking.addEventListener("url", (event) => capture(event.url));

    return () => {
      active = false;
      data.subscription.unsubscribe();
      subscription.remove();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const status: AuthStatus = !configured ? "local" : !ready ? "loading" : email ? "signed-in" : "signed-out";
    return {
      status,
      email,
      needsPasswordUpdate,
      linkError,
      signInWithProvider: async (provider) => {
        const message = await startOAuthSignIn(provider);
        return message ? { error: message } : {};
      },
      signIn: async (emailAddress, password) => {
        if (!supabase) return { error: "Supabase is not configured on this device." };
        if (!isEmail(emailAddress) || !password) return { error: "Enter your email and password." };
        const { error } = await supabase.auth.signInWithPassword({
          email: emailAddress.trim().toLowerCase(),
          password,
        });
        if (!error) return {};
        if (/invalid login credentials/i.test(error.message)) {
          return { error: "That email and password do not match." };
        }
        if (/email not confirmed/i.test(error.message)) {
          return { error: "Confirm your email before signing in." };
        }
        return { error: "Sign-in failed. Check the email and password, then try again." };
      },
      signUp: async (emailAddress, password, fullName) => {
        if (!supabase) return { error: "Supabase is not configured on this device." };
        if (!isEmail(emailAddress) || !password) return { error: "Enter your email and a password." };
        if (password.length < 8) return { error: "Use at least 8 characters." };
        const redirect = Linking.createURL("/reset-password");
        const { data, error } = await supabase.auth.signUp({
          email: emailAddress.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: redirect,
            data: fullName.trim() ? { full_name: fullName.trim() } : undefined,
          },
        });
        if (error) {
          if (/already registered|already been registered|user already exists/i.test(error.message)) {
            return { error: "An account with that email already exists. Sign in instead." };
          }
          return { error: "The account could not be created. Try again." };
        }
        if (!data.session) return { message: "Check your email and confirm the account, then sign in." };
        return {};
      },
      requestPasswordReset: async (emailAddress) => {
        if (!supabase) return { error: "Supabase is not configured on this device." };
        if (!isEmail(emailAddress)) return { error: "Enter the email on your account." };
        const { error } = await supabase.auth.resetPasswordForEmail(emailAddress.trim().toLowerCase(), {
          redirectTo: Linking.createURL("/reset-password"),
        });
        if (error && /rate limit/i.test(error.message)) {
          return { error: "Wait a minute before requesting another reset email." };
        }
        return { message: "If an account exists for that email, a reset link is on the way." };
      },
      updatePassword: async (password) => {
        if (!supabase) return { error: "Supabase is not configured on this device." };
        if (password.length < 8) return { error: "Use at least 8 characters." };
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return { error: "That password was not accepted. Try a different one." };
        setNeedsPasswordUpdate(false);
        return {};
      },
      signOut: async () => {
        setNeedsPasswordUpdate(false);
        beginVoluntarySignOut();
        try {
          await supabase?.auth.signOut();
        } finally {
          endVoluntarySignOut();
        }
      },
    };
  }, [email, linkError, needsPasswordUpdate, ready]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider.");
  return value;
}

async function resolveEmail(event: string, emailAddress: string | null): Promise<string | null> {
  const voluntary = isVoluntarySignOut();
  if (emailAddress) return emailAddress;
  if (event === "SIGNED_OUT" && voluntary) return null;
  const persisted = await readPersistedAuthSession();
  const online = await deviceIsOnlineNow();
  const hold = shouldHoldSession({
    online,
    voluntary,
    session: persisted
      ? { accessToken: persisted.accessToken, expiresAt: persisted.expiresAt }
      : null,
    nowMs: Date.now(),
  });
  if (hold) return persisted?.email ?? null;
  return null;
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim().toLowerCase());
}
