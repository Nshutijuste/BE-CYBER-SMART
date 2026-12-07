import AuthShell from "@/components/AuthShell";
import RegisterForm from "@/components/RegisterForm";
import { getDictionary } from "@/i18n/server";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const [{ t }, params] = await Promise.all([getDictionary(), searchParams]);
  const inviteToken = typeof params.invite === "string" && params.invite.trim() ? params.invite.trim() : null;
  return (
    <AuthShell
      title="BeCyberSmart"
      subtitle={t.auth.registerTitle}
    >
      <RegisterForm text={t.auth} inviteToken={inviteToken} />
    </AuthShell>
  );
}
