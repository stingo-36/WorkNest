import { redirect } from "next/navigation";

/** Settings live on Profile; the old address still works. */
export default function SettingsPage() {
  redirect("/profile");
}
