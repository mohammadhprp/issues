"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { FormError } from "@/components/auth/form-error";
import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/toast";
import { adminErrorMessage } from "@/features/admin/lib/errors";
import {
  REGISTRATION_DISABLED_MESSAGE,
  isRegistrationOpen,
} from "@/features/admin/lib/gating";
import { useAuthConfig } from "@/lib/hooks/use-auth-config";
import { register as registerAccount } from "@/lib/api/auth";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

type FormValues = z.infer<typeof schema>;

export function RegisterForm() {
  const { setSession } = useSession();
  const router = useRouter();
  const { data: instanceFlags } = useAuthConfig();
  // Unknown (still loading) fails open; the API is the source of truth.
  const registrationClosed =
    instanceFlags !== undefined && !isRegistrationOpen(instanceFlags);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) => registerAccount(values),
    onSuccess: (payload) => {
      setSession(payload);
      toast.success("Account created");
      const first = payload.workspaces[0];
      router.replace(first ? `/w/${first.slug}` : "/w");
    },
  });

  const errorMessage = adminErrorMessage(
    mutation.error,
    "Could not create your account.",
  );

  if (registrationClosed) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-sm font-semibold text-foreground">Registration is closed</h2>
        <p className="text-sm text-muted-foreground">{REGISTRATION_DISABLED_MESSAGE}</p>
        <Button asChild className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      noValidate
    >
      <FormError message={errorMessage} />

      <div className="space-y-1.5">
        <Label htmlFor="name">Full name</Label>
        <Input
          id="name"
          autoComplete="name"
          placeholder="Ada Lovelace"
          aria-invalid={Boolean(form.formState.errors.name)}
          {...form.register("name")}
        />
        {form.formState.errors.name ? (
          <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
        {form.formState.errors.email ? (
          <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <PasswordInput
          id="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
        {form.formState.errors.password ? (
          <p className="text-xs text-destructive">
            {form.formState.errors.password.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={mutation.isPending}>
        {mutation.isPending ? "Creating account…" : "Create account"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
