'use strict';

const { MOTIVOS, normalizarRegistro, validarRegistro } = require('./reglas');

const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Paso 1: revisa las filas en el orden del archivo y aplica las 5 reglas.
 * Devuelve las filas que las pasan y los rechazos encontrados hasta ahora.
 */
function clasificar(registros) {
  const idsVistos = new Set();
  const candidatos = [];
  const rechazados = [];

  registros.forEach((crudo, indice) => {
    const reg = normalizarRegistro(crudo);

    // Un id cuenta como "visto" aunque su fila haya sido rechazada
    const esDuplicado = idsVistos.has(reg.id_mov);
    idsVistos.add(reg.id_mov);

    const { motivo, valor } = validarRegistro(reg, esDuplicado);
    if (motivo) rechazados.push({ indice, id_mov: reg.id_mov, motivo });
    else candidatos.push({ ...reg, valor, indice });
  });

  return { candidatos, rechazados };
}

/**
 * Paso 2: procesa en orden cronológico (fecha, luego id_mov) y aplica al saldo.
 * Un RETIRO que dejaría el saldo bajo 0 se rechaza con SALDO_INSUFICIENTE.
 */
function calcularSaldos(candidatos) {
  const ordenados = [...candidatos].sort(
    (a, b) => comparar(a.fecha, b.fecha) || comparar(a.id_mov, b.id_mov)
  );

  const saldos = new Map(); // solo entran asociados con al menos un movimiento aplicado
  const rechazados = [];
  let aplicados = 0;

  for (const mov of ordenados) {
    const saldo = saldos.get(mov.id_asociado) ?? 0;

    if (mov.tipo === 'RETIRO') {
      if (saldo - mov.valor < 0) {
        rechazados.push({ indice: mov.indice, id_mov: mov.id_mov, motivo: 'SALDO_INSUFICIENTE' });
        continue;
      }
      saldos.set(mov.id_asociado, saldo - mov.valor);
    } else {
      // APORTE suma; AJUSTE suma con su signo y siempre se aplica
      saldos.set(mov.id_asociado, saldo + mov.valor);
    }
    aplicados++;
  }

  return { saldos, aplicados, rechazados };
}

/** Convierte las filas leídas del CSV en el objeto de salida.json. */
function procesarMovimientos(registros) {
  const { candidatos, rechazados: rechazosReglas } = clasificar(registros);
  const { saldos, aplicados, rechazados: rechazosSaldo } = calcularSaldos(candidatos);

  // Los rechazos van en el mismo orden en que aparecen en el archivo
  const rechazados = [...rechazosReglas, ...rechazosSaldo].sort((a, b) => a.indice - b.indice);

  const porMotivo = Object.fromEntries(MOTIVOS.map((m) => [m, 0]));
  for (const r of rechazados) porMotivo[r.motivo]++;

  const listaSaldos = [...saldos].map(([id_asociado, saldo]) => ({ id_asociado, saldo }));

  const top3 = [...listaSaldos]
    .sort((a, b) => b.saldo - a.saldo || comparar(a.id_asociado, b.id_asociado))
    .slice(0, 3);

  const negativos = listaSaldos
    .filter((a) => a.saldo < 0)
    .map((a) => a.id_asociado)
    .sort(comparar);

  return {
    total_movimientos_leidos: registros.length,
    total_movimientos_validos: aplicados,
    rechazados_por_motivo: porMotivo,
    saldo_total: listaSaldos.reduce((suma, a) => suma + a.saldo, 0),
    top3_asociados: top3,
    asociados_saldo_negativo: negativos,
    movimientos_rechazados: rechazados.map(({ id_mov, motivo }) => ({ id_mov, motivo })),
  };
}

module.exports = { procesarMovimientos, clasificar, calcularSaldos };
