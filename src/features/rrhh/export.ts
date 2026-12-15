import ExcelJS from "exceljs";
import type { ColaboradorConSaldo } from "../colaboradores/api";
import { aFechaISO } from "../../utils/format";
function slug(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export async function exportarColaboradoresAExcel(
  colaboradores: ColaboradorConSaldo[],
  nombreArea: string
) {
  const workbook = new ExcelJS.Workbook();
  const hoja = workbook.addWorksheet("Saldos de vacaciones");

  hoja.columns = [
    { header: "Código", key: "codigo", width: 12 },
    { header: "Nombre", key: "nombre", width: 28 },
    { header: "Cargo", key: "cargo", width: 24 },
    { header: "Área", key: "area", width: 20 },
    { header: "Tipo de personal", key: "tipo", width: 18 },
    { header: "Responsable", key: "responsable", width: 24 },
    { header: "Saldo (días)", key: "saldo", width: 14 },
  ];

  hoja.getRow(1).font = { bold: true };

  for (const c of colaboradores) {
    hoja.addRow({
      codigo: c.codigo,
      nombre: c.nombre,
      cargo: c.cargo ?? "",
      area: c.areaNombre,
      tipo: c.tipoPersonalNombre,
      responsable: c.encargadoNombre ?? "",
      saldo: c.saldo,
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  const fecha = aFechaISO();
  enlace.href = url;
  enlace.download = `saldos-vacaciones-${slug(nombreArea)}-${fecha}.xlsx`;
  enlace.click();
  URL.revokeObjectURL(url);
}