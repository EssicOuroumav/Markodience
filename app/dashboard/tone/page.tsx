import { redirect } from "next/navigation";

/** Écran retiré (allègement) : La tonalité se règle dans Ma marque. Les données déjà saisies restent en base. */
export default function Retired() {
  redirect("/dashboard/brand");
}
