import { it, expect } from "vitest";
import { supabaseDb } from "./pgSupabase";
it("toutes les migrations passent", async () => { const db = await supabaseDb(); expect((await db.query("select 1 as x")).rows).toHaveLength(1); }, 60000);
