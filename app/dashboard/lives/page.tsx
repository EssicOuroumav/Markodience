import { redirect } from "next/navigation";

/** Écran retiré (allègement) : Les lives se planifient comme des publications, dans le Calendrier. Les données déjà saisies restent en base. */
export default function Retired() {
  redirect("/dashboard/posts");
}
