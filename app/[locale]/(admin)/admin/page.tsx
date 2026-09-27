import { redirect } from "next/navigation";

/** /admin opens the dashboard (the admin tab and the header logo point here). */
export default function AdminIndex() {
  redirect("/admin/dashboard");
}
