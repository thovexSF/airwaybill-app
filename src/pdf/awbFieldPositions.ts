// Posiciones (% de página Letter 612×792 pt) sobre la plantilla IATA recortada (sin header MASTER AWB).
// Calibrado contra awbeditor SET COMPLETO (VYS 15-08-2026).
export interface FieldPosition {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const AWB_FIELD_LAYOUT_REV = 20;

export const AWB_FIELD_POSITIONS: Record<string, FieldPosition> = {
  awbNumberLeft: { top: 2.10, left: 10.0, width: 28, height: 1.8 },
  // Casillas "006 | SCL | 44972362": la hoja marca las divisiones en x = 14.1% y 18.8%.
  awbNumberPrefix: { top: 2.10, left: 9.4, width: 4.7, height: 1.8 },
  awbNumberAirport: { top: 2.10, left: 14.1, width: 4.7, height: 1.8 },
  awbNumberSerial: { top: 2.10, left: 19.3, width: 11.5, height: 1.8 },
  awbNumber: { top: 2.10, left: 78.5, width: 15.6, height: 1.8 },
  // Bloques de nombre y dirección: hasta el borde real de su recuadro en la hoja
  // (x 51.71% / 96.41%; fondos en 12.83%, 21.92% y la línea "Copies" en 11.3%).
  issuedBy: { top: 7.71, left: 57.76, width: 38.2, height: 3.45 },
  shipperName: { top: 6.95, left: 10.0, width: 41.2, height: 5.7 },
  shipperAccount: { top: 6.7, left: 35.2, width: 16, height: 1.4 },
  consigneeName: { top: 16.05, left: 10.0, width: 41.2, height: 5.7 },
  consigneeAccount: { top: 15.8, left: 35.2, width: 16, height: 1.4 },
  agentName: { top: 22.97, left: 10.0, width: 41, height: 4.2 },
  agentIata: { top: 29.55, left: 10.0, width: 20.5, height: 1.5 },
  agentAccount: { top: 29.55, left: 31.4, width: 19, height: 1.5 },
  airportDeparture: { top: 32.58, left: 10.0, width: 41, height: 1.6 },
  routing: { top: 35.61, left: 10.0, width: 41, height: 1.5 },
  to1: { top: 35.61, left: 10.0, width: 4.4, height: 1.5 },
  by1: { top: 35.61, left: 14.71, width: 20.5, height: 1.5 },
  to2: { top: 35.61, left: 35.88, width: 4.6, height: 1.5 },
  by2: { top: 35.61, left: 40.57, width: 4.8, height: 1.5 },
  to3: { top: 35.61, left: 45.4, width: 4.6, height: 1.5 },
  by3: { top: 35.61, left: 50.2, width: 4.2, height: 1.5 },
  destination: { top: 38.64, left: 10.0, width: 20.5, height: 1.6 },
  // Celdas de vuelo/fecha de la hoja: 30.39%–41.11% y 41.11%–51.71%.
  flightDate: { top: 38.64, left: 30.8, width: 10.1, height: 1.5 },
  flightDate2: { top: 38.64, left: 41.5, width: 10.0, height: 1.5 },
  handling: { top: 41.00, left: 10.0, width: 72, height: 4.2 },
  sci: { top: 42.5, left: 83.5, width: 11.5, height: 2.2 },
  accounting: { top: 22.97, left: 52.35, width: 41.5, height: 6.9 },
  reference: { top: 32.58, left: 52.2, width: 15.5, height: 1.5 },
  optionalShipping: { top: 32.58, left: 68.5, width: 25, height: 1.5 },
  currency: { top: 35.61, left: 52.65, width: 4.2, height: 1.5 },
  chgsCode: { top: 35.61, left: 56.8, width: 2.2, height: 1.5 },
  wtValPpd: { top: 35.83, left: 58.81, width: 2.33, height: 1.5 },
  wtValColl: { top: 35.83, left: 61.14, width: 2.38, height: 1.5 },
  otherPpd: { top: 35.83, left: 63.52, width: 2.34, height: 1.5 },
  otherColl: { top: 35.83, left: 65.86, width: 2.34, height: 1.5 },
  valueCarriage: { top: 35.61, left: 68.2, width: 14.15, height: 1.5 },
  valueCustoms: { top: 35.61, left: 82.35, width: 14.1, height: 1.5 },
  // Casilla "Amount of Insurance": 51.71%–64.65% (a la derecha empieza el texto INSURANCE).
  insurance: { top: 38.64, left: 52.2, width: 12.0, height: 1.5 },
  ratePieces: { top: 49.71, left: 11.57, width: 6.2, height: 17.8 },
  // Peso bruto alineado a la derecha contra su regla (22.29%); la unidad va en
  // la columna kg/lb de la hoja (22.29%–23.46%), no pegada al número.
  rateGross: { top: 49.71, left: 14.6, width: 7.2, height: 17.8 },
  rateUnit: { top: 49.71, left: 22.29, width: 1.17, height: 17.8 },
  rateClass: { top: 49.71, left: 24.79, width: 8.2, height: 17.8 },
  // Columnas de la hoja: chargeable 35.23%–43.45%, rate 44.66%–54.05%.
  rateChargeable: { top: 49.71, left: 35.6, width: 7.5, height: 17.8 },
  rateCharge: { top: 49.71, left: 45.29, width: 8.4, height: 17.8 },
  rateTotal: { top: 49.71, left: 61.96, width: 14.8, height: 16.8 },
  rateTable: { top: 49.71, left: 10.5, width: 59.5, height: 17.8 },
  natureQuantity: { top: 49.71, left: 71.16, width: 24.7, height: 20.2 },
  ratePiecesTotal: { top: 68.27, left: 11.57, width: 6.2, height: 1.6 },
  rateGrossTotal: { top: 68.27, left: 14.6, width: 7.2, height: 1.6 },
  rateUnitTotal: { top: 68.27, left: 22.29, width: 1.17, height: 1.6 },
  rateGrandTotal: { top: 68.27, left: 61.96, width: 14.8, height: 1.6 },
  chargesPrepaid: { top: 71.97, left: 12.2, width: 13.06, height: 13.5 },
  chargesCollect: { top: 71.97, left: 26.8, width: 12.2, height: 13.5 },
  weightChargePrepaid: { top: 71.97, left: 12.2, width: 13.06, height: 1.6 },
  dueAgentPrepaid: { top: 81.06, left: 12.2, width: 13.06, height: 1.6 },
  dueCarrierPrepaid: { top: 84.09, left: 12.2, width: 13.06, height: 1.6 },
  weightChargeCollect: { top: 71.97, left: 26.8, width: 12.2, height: 1.6 },
  dueAgentCollect: { top: 81.06, left: 26.8, width: 12.2, height: 1.6 },
  dueCarrierCollect: { top: 84.09, left: 26.8, width: 12.2, height: 1.6 },
  totalPrepaidBox: { top: 90.15, left: 12.2, width: 13.06, height: 1.8 },
  totalCollectBox: { top: 90.15, left: 26.8, width: 12.2, height: 1.8 },
  otherCharges: { top: 72.06, left: 42.94, width: 51, height: 8.2 },
  otherChargeDescL: { top: 72.06, left: 42.94, width: 20.3, height: 8.2 },
  otherChargeAmtL: { top: 72.06, left: 56.5, width: 11.12, height: 8.2 },
  otherChargeDescR: { top: 72.06, left: 70.0, width: 20.3, height: 8.2 },
  otherChargeAmtR: { top: 72.06, left: 84.0, width: 10.64, height: 8.2 },
  signatureShipper: { top: 85.85, left: 43.0, width: 52.8, height: 2.0 },
  signatureCarrier: { top: 91.91, left: 75.35, width: 20, height: 2.0 },
  executedDate: { top: 91.91, left: 42.94, width: 14.5, height: 2.0 },
  executedPlace: { top: 91.91, left: 58.61, width: 16.5, height: 2.0 },
  awbNumberBottom: { top: 95.13, left: 78.5, width: 15.6, height: 1.8 },
};
