#!/usr/bin/env node
'use strict';

/**
 * Uso:
 *   node index.js [entrada.csv] [salida.json]
 * Por defecto: movimientos.csv -> salida.json
 */
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('csv-parse/sync');
const { procesarMovimientos } = require('./src/procesar');

function leerCSV(ruta) {
  const texto = fs.readFileSync(ruta, 'utf8');
  return parse(texto, {
    // Encabezados en minúscula y sin espacios sobrantes
    columns: (encabezado) => encabezado.map((h) => h.trim().toLowerCase()),
    bom: true,
    trim: true,
    skip_empty_lines: true,
    relax_column_count: true, // filas con columnas de más o de menos no detienen el programa
    relax_quotes: true,
  });
}

function main() {
  const [entrada = 'movimientos.csv', salida = 'salida.json'] = process.argv.slice(2);

  if (!fs.existsSync(entrada)) {
    console.error(`No se encontró el archivo de entrada: ${path.resolve(entrada)}`);
    process.exit(1);
  }

  const resultado = procesarMovimientos(leerCSV(entrada));
  fs.writeFileSync(salida, JSON.stringify(resultado, null, 2) + '\n', 'utf8');

  console.log(`Leídos: ${resultado.total_movimientos_leidos}`);
  console.log(`Válidos: ${resultado.total_movimientos_validos}`);
  console.log(`Rechazados: ${resultado.movimientos_rechazados.length}`);
  console.log(`Archivo generado: ${path.resolve(salida)}`);
}

main();
