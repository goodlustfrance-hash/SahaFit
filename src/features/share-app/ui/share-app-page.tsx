import { headers } from "next/headers";

import { ShareAppClient } from "./share-app-client";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";

/**
 * saha-fit.com/share. The iPhone and Android apps are known from the request's user agent: the install section, which
 * belongs to the website ("without any app store"), is then not even in the HTML they receive.
 */
export async function ShareAppPage() {
  const inApp = storeAppFromUserAgent((await headers()).get("user-agent")) !== null;
  return <ShareAppClient inApp={inApp} />;
}
