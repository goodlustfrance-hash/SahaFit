import { redirect } from "next/navigation";
import { headers } from "next/headers";

import type { LayoutParams } from "@/shared/types/next";

import { paths } from "@/shared/constants/paths";
import { auth } from "@/features/auth/lib/better-auth";

export default async function AuthLayout(props: LayoutParams<{}>) {
  const headerStore = await headers();
  // A banned or deleted account still has a session but no user: it must be able to reach the sign-in page.
  // A sign-in error (?error=…) is shown by the sign-in form itself.
  const session = await auth.api.getSession({ headers: headerStore });

  if (session?.user) {
    redirect(`/${paths.root}`);
  }

  return (
    <>
      <div className="h-full flex">
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-md">{props.children}</div>
        </div>
      </div>
    </>
  );
}
