import { redirect } from "next/navigation";

/** Écran retiré (allègement) : Les cibles se décrivent dans Ma marque. Les données déjà saisies restent en base. */
export default function Retired() {
  redirect("/dashboard/brand");
}
