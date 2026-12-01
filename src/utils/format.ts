const formatter = new Intl.NumberFormat("es-NI", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export function formatDias(valor: number) {
  return formatter.format(valor);
}