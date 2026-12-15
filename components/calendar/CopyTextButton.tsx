"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyPostText, type Post } from "@/lib/posts";

/** Bouton « Copier le texte » d'une ligne du calendrier : copie sans ouvrir la publication. */
export default function CopyTextButton({ post }: { post: Pick<Post, "caption" | "call_to_action" | "hashtags"> }) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  async function copy(e: React.MouseEvent) {
    e.stopPropagation();
    const r = await copyPostText(post, typeof navigator === "undefined" ? undefined : navigator.clipboard);
    if (r === "empty") return;
    setState(r === "copied" ? "copied" : "error");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 rounded-pill border border-accent/30 px-3 py-1 text-[13px] font-medium text-accent transition hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-40"
      disabled={!post.caption?.trim()}
      title={post.caption?.trim() ? "Copier la légende, l'appel à l'action et les hashtags" : "Aucune légende à copier"}
      onClick={copy}
    >
      {state === "copied" ? <Check size={14} /> : <Copy size={14} />}
      {state === "copied" ? "Copié" : state === "error" ? "Copie impossible" : "Copier le texte"}
    </button>
  );
}
