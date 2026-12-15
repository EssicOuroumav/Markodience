#!/usr/bin/env node
// Contrôle des adresses du site. Usage :
//   npm run check:launch                                   (serveur local, http://localhost:3000)
//   npm run check:launch -- https://markodience.vercel.app (site en ligne)
// Sort avec le code 0 si toutes les adresses répondent comme prévu, 1 au premier écart.
import { ROUTE_CHECKS, runRouteChecks } from "./routes-check.mjs";

const base = process.argv[2] || "http://localhost:3000";
if (!/^https?:\/\/[^\s/]+/.test(base)) {
  console.error(`Adresse invalide : ${base}`);
  process.exit(2);
}
console.log(`\nContrôle de ${ROUTE_CHECKS.length} adresses sur ${base}\n`);
const r = await runRouteChecks(base);
console.log(r.ok ? "\nToutes les adresses répondent comme prévu.\n" : `\nÉcart trouvé : ${r.failed}\n`);
process.exit(r.ok ? 0 : 1);
