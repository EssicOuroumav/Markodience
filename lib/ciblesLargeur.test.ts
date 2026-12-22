import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { type ReactElement, type ReactNode } from "react";
import EditableText from "../components/EditableText";
import TargetsCard, { type Segment } from "../components/identity/TargetsCard";

type Editable = { label: string; onSave: (v: string) => void };
function editables(node: ReactNode, out: Editable[] = []): Editable[] {
  if (Array.isArray(node)) node.forEach((n) => editables(n, out));
  else if (node && typeof node === "object" && "props" in node) {
    const el = node as ReactElement<{ children?: ReactNode } & Editable>;
    if (el.type === EditableText) out.push(el.props);
    editables(el.props.children, out);
  }
  return out;
}

const segments = [
  { name: "Commerçants", description: "Boutiques d'Abidjan", need: "Des photos lisibles" },
  { name: "Restaurants", description: "Maquis et traiteurs", need: "Un menu clair", channels: "WhatsApp" },
  { name: "Entrepreneurs", description: "Activités qui se lancent", need: "Une image cohérente" },
];

describe("cadre Cibles prioritaires", () => {
  const html = renderToStaticMarkup(createElement(TargetsCard, { segments, onChange: () => {} }));

  it("prend toute la largeur, comme Positionnement et Mission, vision et valeurs", () => {
    expect(html).toMatch(/<article id="cibles" class="[^"]*\blg:col-span-2\b/);
    const tab = readFileSync(join(process.cwd(), "components/IdentityTab.tsx"), "utf8");
    expect(tab).toContain("<TargetsCard");
    expect(tab.match(/lg:col-span-2/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("range les cibles en grille : 1 colonne sur téléphone, 2 sur écran moyen, 3 sur grand écran", () => {
    const grid = html.match(/<div class="([^"]*\bgrid\b[^"]*)">(?=<div class="[^"]*\brounded-xl bg-canvas)/);
    expect(grid?.[1]).toMatch(/\bmd:grid-cols-2\b/);
    expect(grid?.[1]).toMatch(/\blg:grid-cols-3\b/);
    expect(grid?.[1]).not.toMatch(/(^|\s)grid-cols-/);
  });

  it("garde le contenu, l'ancre et les textes modifiables", () => {
    for (const s of segments) {
      expect(html).toContain(s.name);
      expect(html).toContain(s.need);
    }
    expect(html).toContain("Cibles prioritaires");
    expect(html).toContain("Où le toucher");
    expect(html.match(/rounded-xl bg-canvas/g)).toHaveLength(3);
  });

  it("chaque texte reste modifiable : bouton « Modifier », et l'enregistrement ne change que la cible visée", () => {
    for (const l of ["Nom du segment 1", "Description du segment 2", "Besoin du segment 3", "Où le toucher du segment 2"]) expect(html).toContain(`aria-label="Modifier : ${l}"`);
    let sent: Segment[] | null = null;
    const tree = TargetsCard({ segments, onChange: (next) => { sent = next; } });
    const fields = editables(tree);
    expect(fields.length).toBeGreaterThanOrEqual(9);
    fields.find((f) => f.label === "Besoin du segment 2")!.onSave("Un menu lisible");
    expect(sent).toEqual([segments[0], { ...segments[1], need: "Un menu lisible" }, segments[2]]);
  });

  it("une adresse longue reste dans sa carte (césure autorisée)", () => {
    const card = html.match(/<div class="([^"]*)">(?=<button[^>]*Modifier : Nom du segment 1)/);
    expect(card?.[1]).toMatch(/\bmin-w-0\b/);
    expect(card?.[1]).toMatch(/\bbreak-words\b/);
  });
});
