import { redirect } from "next/navigation";

/** Écran retiré (allègement) : Les échanges avec la communauté se suivent dans le Calendrier. Les données déjà saisies restent en base. */
export default function Retired() {
  redirect("/dashboard/posts");
}
