'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parsearValor, fechaValida } = require('../src/reglas');
const { procesarMovimientos } = require('../src/procesar');

// Atajo para armar una fila como la entrega csv-parse
const fila = (id_mov, id_asociado, fecha, tipo, valor) => ({ id_mov, id_asociado, fecha, tipo, valor });
const motivos = (salida) => salida.movimientos_rechazados.map((r) => r.motivo);

test('valor: quita $, espacios y puntos de miles', () => {
  assert.equal(parsearValor('$ 1.250.000'), 1250000);
  assert.equal(parsearValor('500000'), 500000);
  assert.equal(parsearValor('-5.000'), -5000);
});

test('valor: rechaza vacío, letras y decimales', () => {
  assert.equal(parsearValor(''), null);
  assert.equal(parsearValor('abc'), null);
  assert.equal(parsearValor('150000.50'), null);
  assert.equal(parsearValor('1.500,50'), null);
});

test('fecha: formato, calendario y rango (límites incluidos)', () => {
  assert.equal(fechaValida('2026-01-01'), true);
  assert.equal(fechaValida('2026-11-30'), true);
  assert.equal(fechaValida('2025-12-31'), false);
  assert.equal(fechaValida('2026-12-01'), false);
  assert.equal(fechaValida('2026-02-30'), false);
  assert.equal(fechaValida('2026/03/05'), false);
});

test('regla 1: DUPLICADO aunque la fila original haya sido rechazada', () => {
  const salida = procesarMovimientos([
    fila('M1', 'A0001', '2026-01-10', 'DEPOSITO', '100'), // TIPO_INVALIDO
    fila('M1', 'A0001', '2026-01-10', 'APORTE', '100'), // DUPLICADO
  ]);
  assert.deepEqual(motivos(salida), ['TIPO_INVALIDO', 'DUPLICADO']);
  assert.equal(salida.total_movimientos_validos, 0);
});

test('solo se informa el primer motivo según el orden de las reglas', () => {
  // asociado inválido + tipo inválido + valor inválido + fecha inválida
  const salida = procesarMovimientos([fila('M1', 'B1', '2026-02-30', 'XX', 'abc')]);
  assert.deepEqual(motivos(salida), ['ASOCIADO_INVALIDO']);
});

test('limpieza: espacios y minúsculas en id_asociado y tipo', () => {
  const salida = procesarMovimientos([fila(' M1 ', ' a0001 ', '2026-01-10', ' aporte', '100')]);
  assert.equal(salida.total_movimientos_validos, 1);
  assert.equal(salida.saldo_total, 100);
});

test('valor: AJUSTE negativo es válido, AJUSTE 0 y RETIRO negativo no', () => {
  const salida = procesarMovimientos([
    fila('M1', 'A0001', '2026-01-10', 'AJUSTE', '-500'),
    fila('M2', 'A0001', '2026-01-11', 'AJUSTE', '0'),
    fila('M3', 'A0001', '2026-01-12', 'RETIRO', '-10'),
  ]);
  assert.equal(salida.saldo_total, -500);
  assert.deepEqual(motivos(salida), ['VALOR_INVALIDO', 'VALOR_INVALIDO']);
  assert.deepEqual(salida.asociados_saldo_negativo, ['A0001']);
});

test('saldos: se procesa por fecha e id_mov, no por orden del archivo', () => {
  const salida = procesarMovimientos([
    fila('M2', 'A0001', '2026-03-10', 'RETIRO', '100'), // aparece primero pero es posterior
    fila('M1', 'A0001', '2026-03-05', 'APORTE', '300'),
  ]);
  assert.equal(salida.total_movimientos_validos, 2);
  assert.equal(salida.saldo_total, 200);
});

test('saldos: en la misma fecha desempata el id_mov (retiro antes que aporte => rechazado)', () => {
  const salida = procesarMovimientos([
    fila('M2', 'A0001', '2026-05-10', 'APORTE', '100'),
    fila('M1', 'A0001', '2026-05-10', 'RETIRO', '100'),
  ]);
  assert.deepEqual(salida.movimientos_rechazados, [{ id_mov: 'M1', motivo: 'SALDO_INSUFICIENTE' }]);
  assert.equal(salida.saldo_total, 100);
});

test('retiro que deja el saldo exactamente en 0 sí se aplica', () => {
  const salida = procesarMovimientos([
    fila('M1', 'A0001', '2026-01-10', 'APORTE', '100'),
    fila('M2', 'A0001', '2026-01-11', 'RETIRO', '100'),
  ]);
  assert.equal(salida.total_movimientos_validos, 2);
  assert.deepEqual(salida.movimientos_rechazados, []);
});

test('asociado sin movimientos válidos no cuenta en los totales', () => {
  const salida = procesarMovimientos([fila('M1', 'A0001', '2026-01-10', 'RETIRO', '100')]);
  assert.equal(salida.saldo_total, 0);
  assert.deepEqual(salida.top3_asociados, []);
});

test('top3: mayor a menor y, en empate, primero el id menor', () => {
  const salida = procesarMovimientos([
    fila('M1', 'A0003', '2026-01-10', 'APORTE', '100'),
    fila('M2', 'A0001', '2026-01-10', 'APORTE', '100'),
    fila('M3', 'A0002', '2026-01-10', 'APORTE', '500'),
    fila('M4', 'A0004', '2026-01-10', 'APORTE', '50'),
  ]);
  assert.deepEqual(
    salida.top3_asociados.map((a) => a.id_asociado),
    ['A0002', 'A0001', 'A0003']
  );
});

test('rechazados van en el orden del archivo, mezclando todos los motivos', () => {
  const salida = procesarMovimientos([
    fila('M1', 'A0001', '2026-01-10', 'RETIRO', '100'), // SALDO_INSUFICIENTE (se detecta al final)
    fila('M2', 'A0001', '2026-01-10', 'XX', '100'), // TIPO_INVALIDO
  ]);
  assert.deepEqual(
    salida.movimientos_rechazados.map((r) => r.id_mov),
    ['M1', 'M2']
  );
});

test('formato de salida: campos exactos y los seis motivos siempre presentes', () => {
  const salida = procesarMovimientos([]);
  assert.deepEqual(Object.keys(salida), [
    'total_movimientos_leidos',
    'total_movimientos_validos',
    'rechazados_por_motivo',
    'saldo_total',
    'top3_asociados',
    'asociados_saldo_negativo',
    'movimientos_rechazados',
  ]);
  assert.deepEqual(Object.keys(salida.rechazados_por_motivo), [
    'DUPLICADO',
    'ASOCIADO_INVALIDO',
    'TIPO_INVALIDO',
    'VALOR_INVALIDO',
    'FECHA_INVALIDA',
    'SALDO_INSUFICIENTE',
  ]);
});
