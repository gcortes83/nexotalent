#!/usr/bin/env node
// Crea un .env desde su plantilla o le añade SOLO las variables que le faltan; nunca cambia ni muestra valores existentes.
//   node scripts/merge-env.mjs <plantilla> <destino>
import { appendFileSync, copyFileSync, existsSync, readFileSync } from 'node:fs';

const [template, target] = process.argv.slice(2);
if (!template || !target) {
  console.error('Uso: merge-env.mjs <plantilla> <destino>');
  process.exit(1);
}
const keyOf = (line) => line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/)?.[1];

if (!existsSync(target)) {
  copyFileSync(template, target);
  console.log(`✔ creado ${target}`);
} else {
  const current = readFileSync(target, 'utf8');
  // Una variable comentada (# CLAVE=…) también cuenta como presente: alguien la desactivó a propósito.
  const present = new Set(current.split('\n').map((l) => keyOf(l.replace(/^\s*#+\s*/, ''))).filter(Boolean));
  const missing = readFileSync(template, 'utf8').split('\n').filter((l) => keyOf(l) && !present.has(keyOf(l)));
  if (missing.length) {
    appendFileSync(target, `${current.endsWith('\n') ? '' : '\n'}\n# Añadidas por make env\n${missing.join('\n')}\n`);
    console.log(`✔ ${target}: añadidas ${missing.map(keyOf).join(', ')} (lo demás no se toca)`);
    const risky = missing.map(keyOf).filter((k) => k === 'DEMO_AUTH' || k === 'DEV_EMAILS');
    if (risky.length) console.warn(`⚠ ${risky.join(' y ')}: acceso sin autenticación, solo para desarrollo. Ponla en false si este entorno tiene datos reales.`);
  } else {
    console.log(`• ${target} ya está completo (no se toca)`);
  }
}
