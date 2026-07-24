import * as React from "react";
import { z } from "zod/v4";

import { useForm } from "@mantine/form";
import {
  Container,
  Title,
  TextInput,
  Button,
  PasswordInput,
  Box,
  Stack,
} from "@mantine/core";
import { zod4Resolver } from "mantine-form-zod-resolver";
import { useParams, useSearchParams } from "react-router-dom";
import useAuth from "@/features/auth/hooks/use-auth";
import classes from "@/features/auth/components/auth.module.css";
import { useGetInvitationQuery } from "@/features/workspace/queries/workspace-query.ts";
import { useRedirectIfAuthenticated } from "@/features/auth/hooks/use-redirect-if-authenticated.ts";
import { useTranslation } from "react-i18next";
import { AuthLayout } from "./auth-layout.tsx";

const formSchema = z.object({
  name: z.string().trim().min(1),
  password: z.string().min(8),
  // Only used for email-less join links; validated manually on submit since it
  // is only required when the invitation carries no email.
  email: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export function InviteSignUpForm() {
  const { t } = useTranslation();
  const params = useParams();
  const [searchParams] = useSearchParams();

  const { data: invitation, isError } = useGetInvitationQuery(
    params?.invitationId,
  );
  const { invitationSignup, isLoading } = useAuth();
  const { data: currentUser } = useRedirectIfAuthenticated();

  const form = useForm<FormValues>({
    validate: zod4Resolver(formSchema),
    initialValues: {
      name: "",
      password: "",
      email: "",
    },
  });

  // Join links are created without an email, so the joiner supplies their own.
  const needsEmail = !!invitation && !invitation.email;

  async function onSubmit(data: FormValues) {
    const invitationToken = searchParams.get("token");

    let email: string | undefined;
    if (needsEmail) {
      email = data.email?.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || !emailRegex.test(email)) {
        form.setFieldError("email", t("Enter a valid email address"));
        return;
      }
    }

    await invitationSignup({
      invitationId: invitation.id,
      name: data.name,
      password: data.password,
      token: invitationToken,
      email,
    });
  }

  if (isError) {
    return <div>{t("invalid invitation link")}</div>;
  }

  if (!invitation) {
    return <div></div>;
  }

  return (
    <AuthLayout>
      <Container size={420} className={classes.container}>
        <Box p="xl" className={classes.containerBox}>
          <Title order={2} ta="center" fw={500} mb="md">
            {t("Join the workspace")}
          </Title>


          {!invitation.enforceSso && (
            <Stack align="stretch" justify="center" gap="xl">
              <form onSubmit={form.onSubmit(onSubmit)}>
                <TextInput
                  id="name"
                  type="text"
                  label={t("Name")}
                  placeholder={t("enter your full name")}
                  variant="filled"
                  {...form.getInputProps("name")}
                />

                {needsEmail ? (
                  <TextInput
                    id="email"
                    type="email"
                    label={t("Email")}
                    placeholder={t("enter your email address")}
                    description={t(
                      "This invite link has no email attached. Enter the email for your new account.",
                    )}
                    variant="filled"
                    mt="md"
                    autoComplete="email"
                    {...form.getInputProps("email")}
                  />
                ) : (
                  <TextInput
                    id="email"
                    type="email"
                    label={t("Email")}
                    value={invitation.email}
                    disabled
                    variant="filled"
                    mt="md"
                  />
                )}

                <PasswordInput
                  label={t("Password")}
                  placeholder={t("Your password")}
                  variant="filled"
                  mt="md"
                  visibilityToggleButtonProps={{
                    "aria-label": t("Toggle password visibility"),
                    "aria-hidden": false,
                    tabIndex: 0,
                  }}
                  {...form.getInputProps("password")}
                />
                <Button type="submit" fullWidth mt="xl" loading={isLoading}>
                  {t("Sign Up")}
                </Button>
              </form>
            </Stack>
          )}
        </Box>
      </Container>
    </AuthLayout>
  );
}
