'use strict';

const MOTIVOS = [
  'DUPLICADO',
  'ASOCIADO_INVALIDO',
  'TIPO_INVALIDO',
  'VALOR_INVALIDO',
  'FECHA_INVALIDA',
  'SALDO_INSUFICIENTE',
];

const TIPOS_VALIDOS = new Set(['APORTE', 'RETIRO', 'AJUSTE']);
const FECHA_MIN = '2026-01-01';
const FECHA_MAX = '2026-11-30';

/**
 * Limpia los campos: quitar espacios y cambiar a mayuscula 
 * id_asociado y tipo
 */
function normalizarRegistro(crudo) {
  const limpiar = (v) => (v ?? '').toString().trim();
  return {
    id_mov: limpiar(crudo.id_mov),
    id_asociado: limpiar(crudo.id_asociado).toUpperCase(),
    fecha: limpiar(crudo.fecha),
    tipo: limpiar(crudo.tipo).toUpperCase(),
    valor: limpiar(crudo.valor),
  };
}

/**
 * Convierte el texto del campo valor en un entero, o devuelve null si no lo es.
 *   Quita el símbolo $ y todos los espacios,
 *   El punto solo se acepta como separador de miles,
 *   Cualquier otro punto o una coma se considera decimal osea inválido.
 */
function parsearValor(texto) {
  const s = texto.replace(/\$/g, '').replace(/\s+/g, '');
  let numero;

  if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    numero = Number(s.replace(/\./g, ''));
  } else if (/^[+-]?\d+$/.test(s)) {
    numero = Number(s);
  } else {
    return null; // vacío, letras, decimales.
  }
  return Number.isSafeInteger(numero) ? numero : null;
}

/** Fecha AAAA-MM-DD, existente en el calendario y dentro del rango establecido */
function fechaValida(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  const existe =
    d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
  // Las fechas ISO se pueden comparar como texto
  return existe && texto >= FECHA_MIN && texto <= FECHA_MAX;
}

/**
 * Aplica las 5 reglas en orden. Devuelve { motivo, valor }:
 *  - motivo = null si el registro pasa las 5 reglas
 *  - de lo contrario, solo el PRIMER motivo que incumple
 */
function validarRegistro(reg, esDuplicado) {
  // 1. DUPLICADO
  if (esDuplicado) return { motivo: 'DUPLICADO', valor: null };

  // 2. ASOCIADO_INVALIDO
  if (!/^A\d{4}$/.test(reg.id_asociado)) return { motivo: 'ASOCIADO_INVALIDO', valor: null };

  // 3. TIPO_INVALIDO
  if (!TIPOS_VALIDOS.has(reg.tipo)) return { motivo: 'TIPO_INVALIDO', valor: null };

  // 4. VALOR_INVALIDO
  const valor = parsearValor(reg.valor);
  if (valor === null) return { motivo: 'VALOR_INVALIDO', valor: null };
  if (reg.tipo === 'AJUSTE' ? valor === 0 : valor <= 0) {
    return { motivo: 'VALOR_INVALIDO', valor: null };
  }

  // 5. FECHA_INVALIDA
  if (!fechaValida(reg.fecha)) return { motivo: 'FECHA_INVALIDA', valor: null };

  return { motivo: null, valor };
}

module.exports = {
  MOTIVOS,
  FECHA_MIN,
  FECHA_MAX,
  normalizarRegistro,
  parsearValor,
  fechaValida,
  validarRegistro,
};
