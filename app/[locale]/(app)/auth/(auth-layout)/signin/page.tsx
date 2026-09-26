import { CredentialsLoginForm } from "@/features/auth/signin/ui/CredentialsLoginForm";
import { MembersOnlyNotice } from "@/features/access/ui/members-only-notice";

export default async function AuthSignInPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams;
  return (
    <>
      <MembersOnlyNotice from={from} />
      <CredentialsLoginForm />
    </>
  );
}
