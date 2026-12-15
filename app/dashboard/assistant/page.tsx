import { redirect } from "next/navigation";

/** Écran retiré (allègement) : L'assistant est retiré : chaque outil du menu a ses propres aides. Les données déjà saisies restent en base. */
export default function Retired() {
  redirect("/dashboard");
}
