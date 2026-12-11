"use client";

import { brand } from "@ironmacro/config";
import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  requestPasswordReset,
  signIn,
  signInWithOAuth,
  signUp,
  updatePassword,
  type AuthFormState,
} from "@/lib/supabase/auth-actions";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [state, action, pending] = useActionState(signIn, initialError ? { error: initialError } : null);

  return (
    <AuthCard
      title="Sign in"
      description={`Use the email and password on your ${brand.name} account.`}
      action={action}
      state={state}
      pending={pending}
      submitLabel="Sign in"
      footer={
        <>
          <Link href="/register" className="underline-offset-4 hover:underline">
            Create an account
          </Link>
          <Link href="/reset-password" className="underline-offset-4 hover:underline">
            Forgot password
          </Link>
        </>
      }
      before={<OAuthButtons next={next} />}
    >
      <input type="hidden" name="next" value={next} />
      <EmailField invalid={Boolean(state?.error)} />
      <PasswordField invalid={Boolean(state?.error)} autoComplete="current-password" />
    </AuthCard>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(signUp, null);

  return (
    <AuthCard
      title="Create account"
      description="A profile is created when the account is confirmed."
      action={action}
      state={state}
      pending={pending}
      submitLabel="Create account"
      footer={
        <Link href="/login" className="underline-offset-4 hover:underline">
          Already have an account
        </Link>
      }
      before={<OAuthButtons />}
    >
      <Field label="Name" htmlFor="fullName">
        <Input id="fullName" name="fullName" autoComplete="name" placeholder="Alex Rivera" />
      </Field>
      <EmailField invalid={Boolean(state?.error)} />
      <PasswordField invalid={Boolean(state?.error)} autoComplete="new-password" />
      <Field label="Confirm password" htmlFor="confirm">
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-invalid={Boolean(state?.error)}
        />
      </Field>
    </AuthCard>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);

  return (
    <AuthCard
      title="Reset password"
      description="We will email a link that opens a page where you can choose a new password."
      action={action}
      state={state}
      pending={pending}
      submitLabel="Send reset link"
      footer={
        <Link href="/login" className="underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <EmailField invalid={Boolean(state?.error)} />
    </AuthCard>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, null);

  return (
    <AuthCard
      title="Choose a new password"
      description="This replaces the password on your account."
      action={action}
      state={state}
      pending={pending}
      submitLabel="Update password"
    >
      <PasswordField invalid={Boolean(state?.error)} autoComplete="new-password" label="New password" />
      <Field label="Confirm password" htmlFor="confirm">
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-invalid={Boolean(state?.error)}
        />
      </Field>
    </AuthCard>
  );
}

function OAuthButtons({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInWithOAuth, null);

  return (
    <div className="flex flex-col gap-3">
      <OAuthSubmit action={action} provider="google" next={next} pending={pending} label="Sign in with Google" />
      <OAuthSubmit action={action} provider="apple" next={next} pending={pending} label="Sign in with Apple" />
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <p className="text-center text-sm text-muted-foreground">or</p>
    </div>
  );
}

function OAuthSubmit({
  action,
  provider,
  next,
  pending,
  label,
}: {
  action: (formData: FormData) => void;
  provider: "google" | "apple";
  next?: string;
  pending: boolean;
  label: string;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="provider" value={provider} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Button type="submit" variant="outline" disabled={pending} className="w-full">
        {pending ? "Please wait" : label}
      </Button>
    </form>
  );
}

function AuthCard({
  title,
  description,
  action,
  state,
  pending,
  submitLabel,
  footer,
  before,
  children,
}: {
  title: string;
  description: string;
  action: (formData: FormData) => void;
  state: AuthFormState | null;
  pending: boolean;
  submitLabel: string;
  footer?: React.ReactNode;
  before?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <p className="text-meta text-muted-foreground">{brand.name}</p>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {before}
        <form action={action} className="flex flex-col gap-4">
          {children}
          {state?.error ? (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          ) : null}
          {state?.message ? <p className="text-sm text-muted-foreground">{state.message}</p> : null}
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Please wait" : submitLabel}
          </Button>
        </form>
      </CardContent>
      {footer ? <CardFooter className="justify-between gap-4 text-sm">{footer}</CardFooter> : null}
    </Card>
  );
}

function EmailField({ invalid }: { invalid: boolean }) {
  return (
    <Field label="Email" htmlFor="email">
      <Input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        required
        aria-invalid={invalid}
        placeholder="you@example.com"
      />
    </Field>
  );
}

function PasswordField({
  invalid,
  autoComplete,
  label = "Password",
}: {
  invalid: boolean;
  autoComplete: string;
  label?: string;
}) {
  return (
    <Field label={label} htmlFor="password">
      <Input
        id="password"
        name="password"
        type="password"
        autoComplete={autoComplete}
        required
        minLength={8}
        aria-invalid={invalid}
      />
    </Field>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
