"use client";

import { useForm } from "react-hook-form";
import { useMemo } from "react";
import { useI18n } from "locales/client";
import { zodResolver } from "@hookform/resolvers/zod";

import { ResetPasswordFormData, resetPasswordSchemaFor } from "@/features/auth/reset-password/schema/reset-password.schema";
import { useResetPassword } from "@/features/auth/reset-password/model/useResetPassword";
import { InputPasswordStrength } from "@/components/ui/input-password-strength";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ResetPasswordForm() {
  const t = useI18n();
  const { isLoading, hasToken, resetPassword } = useResetPassword();
  const schema = useMemo(
    () =>
      resetPasswordSchemaFor({
        minLength: t("site_pages.password.min_length"),
        uppercase: t("site_pages.password.uppercase"),
        lowercase: t("site_pages.password.lowercase"),
        number: t("site_pages.password.number"),
        mismatch: t("site_pages.reset.mismatch"),
      }),
    [t],
  );

  const form = useForm<ResetPasswordFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (formData: ResetPasswordFormData) => {
    await resetPassword(formData.password);
  };

  if (!hasToken) {
    return (
      <Alert variant="error">
        <AlertDescription>{t("site_pages.reset.invalid_link")}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6 py-10">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{t("site_pages.reset.title")}</h1>
        <p className="text-muted-foreground text-sm">{t("site_pages.reset.subtitle")}</p>
      </div>

      <Form form={form} onSubmit={onSubmit}>
        <div className="space-y-4">
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("site_pages.reset.new_password")}</FormLabel>
                <FormControl>
                  <InputPasswordStrength {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("site_pages.reset.confirm_password")}</FormLabel>
                <FormControl>
                  <Input autoComplete="new-password" placeholder="••••••••" type="password" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <Button className="mt-6 w-full" disabled={isLoading} type="submit">
          {isLoading ? t("site_pages.reset.submitting") : t("site_pages.reset.submit")}
        </Button>
      </Form>
    </div>
  );
}
