# Prueba técnica – Migración de movimientos (Cooperativa Horizonte)

Programa en **Node.js** que lee `movimientos.csv`, valida cada registro con las cinco reglas del enunciado, calcula el saldo de cada asociado y genera `salida.json`

## Cómo ejecutarlo

Requisitos: Node.js 18 o superior

```bash
npm install                 # instala csv-parse
node index.js movimientos.csv salida.json
npm test                    # pruebas automatizadas (14)
```

Si no se pasan argumentos, el programa lee `movimientos.csv` y escribe `salida.json` en la carpeta actual


## Estructura

| Archivo | Qué hace |
|---|---|
| `index.js` | Lee el CSV (con `csv-parse`) y escribe el JSON. |
| `src/reglas.js` | Limpieza de campos y las cinco reglas de validación. |
| `src/procesar.js` | Clasifica filas, calcula saldos y arma el objeto de salida. |
| `test/procesar.test.js` | Pruebas con el runner nativo de Node (`node:test`). |

## Cómo está resuelto

1. **Validación (orden del archivo).** Cada fila se limpia (trim; mayúsculas en id_asociado y tipo) y se evalúan las reglas 1 a 5 en orden. Se guarda solo el primer motivo que incumple. El id_mov se marca como visto aunque la fila sea rechazada
2. **Saldos (orden cronológico).** Las filas válidas se ordenan por fecha y luego por id_mov. APORTE suma, AJUSTE suma con su signo, y RETIRO se rechaza con SALDO_INSUFICIENTE si dejaría el saldo por debajo de 0.
3. **Resultado.** Solo cuentan los asociados con al menos un movimiento aplicado. Los rechazos (incluidos los de saldo, que se descubren en el paso 2) se reordenan según su posición original en el archivo.

## Supuestos y decisiones

- **Puntos en valor:** el punto solo se acepta como separador de miles cuando respeta el patrón 1.250.000 (grupos de 3 dígitos). Cualquier otro punto, o una coma, se considera decimal y el valor es VALOR_INVALIDO.
- Se aceptan signos + o - al inicio del valor (necesario para ajustes negativos).
- **Filas vacías** del archivo no se cuentan como filas de datos. Una fila con columnas de menos se procesa con los campos faltantes vacíos
- **id_mov** se compara sin espacios y distinguiendo mayúsculas de minúsculas (el enunciado solo pide pasar a mayúsculas id_asociado y tipo).
- Un valor fuera del rango de enteros seguros de JavaScript se considera VALOR_INVALIDO.
- El orden de id_mov en el desempate es el orden de texto (M00009 < M00012)

## Herramientas usadas

- **Node.js** y la librería **csv-parse** para leer el CSV.
- **Claude (IA de Anthropic)**: lo usé para generar mejoras en el codigo y auditorias de el mismo, las pruebas y un borrador de este README. Verifiqué el resultado comparándolo con una implementación independiente escrita en Node sobre el mismo archivo de ejemplo (la salida coincidió), y revisé el código para poder explicarlo.
- **node:test** para las pruebas automatizadas.
-**Documentacion DigitalOcean:**Se consulto por medio de la documentacion de digitalOcean el como leer y escribir archivos .CSV

## Respuestas a las preguntas

### 1. ¿Qué fila te pareció más difícil de clasificar y por qué?

A mi parecer la fila más compleja de clasificar fue la de Fecha ya que tenía que ajustar y normalizar el formato y luego pasarlo a una validación de rango que a comparación de las demás fue un poco más compleja pero sin significar una dificultad muy elevada

### 2. Si el archivo tuviera 50 millones de filas, ¿qué cambiaría?

Buscaría la forma de no leer el archivo en memoria ya que saturaría demasiado de información el equipo y lo procesaría como streams.

- **Duplicados:** un Set con 50 millones de ids consume demasiada memoria. Usaría una base de datos con índice único.
- **Orden cronológico:** no se puede ordenar todo en memoria. Como las fechas válidas están en un rango de unos 11 meses, repartiría las filas válidas en archivos dia a dia y ordenaría cada uno por id_mov por separado.
- **Saldos y rechazos:** los saldos sí caben en memoria, porque hay como máximo 10.000 asociados distintos (`A0000` a `A9999`). La lista de rechazados la escribiría a disco a medida que se genera, en vez de acumularla.

### 3. Si los retiros rechazados por saldo insuficiente se reintentaran al final del día, ¿cómo lo implementaría y qué riesgos ve?

mientras se procesa día a día anexaría en una lista pendiente los retiros rechazados y al terminar el día se reintentarían en orden según el id_mov los que sigan sin alcanzar quedarían en "SALDO_INSUFICIENTE" definitivo y los que se apliquen dejarían de contar como rechazados y pasarían a válidos.

Riesgos:

- **Ambigüedad de reglas:** se tiene que definir cuantas veces se hace esa validacion y en que orden.
- **Equidad:** un retiro posterior del mismo día podría aplicarse antes que uno anterior que se reintenta, o al revés.
- **Totales:** cambian los conteos de válidos y rechazados, y puede cambiar el top 3 y los saldos negativos, por lo que hay que comunicarlo al negocio.
- **Trazabilidad:** conviene registrar que un retiro se aplicó en el reintento y no en su momento original, para auditoría.
-**Bucle sin terminación y crecimiento de la cola:** si el reintento se hace en ciclo se tiene que definir cuando para, porque un retiro que nunca alcanza podria repetirse sin fin. Y la cola de pendientes crece bastante