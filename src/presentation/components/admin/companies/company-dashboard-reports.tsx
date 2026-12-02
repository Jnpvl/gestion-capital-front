"use client";

import { useEffect, useState } from "react";
import type { CompanyDashboardResponse, DashboardEmployee } from "@/core/domain/forms/types";
import { downloadIndividualReport, getGeneralReportPreview } from "@/infrastructure/http/individual-reports-api";
import { DashboardEmployeeLink } from "./dashboard-employee-link";

export function CompanyDashboardReports({ data, companyId, readOnly, returnTo }: {
  data: CompanyDashboardResponse; companyId: string; readOnly: boolean; returnTo: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [generalPreview, setGeneralPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState("");
  useEffect(() => {
    if (!generalPreview) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setPreviewUrl(null);
    setPreviewError("");
    getGeneralReportPreview({ companyId, year: data.evaluationYear, portal: readOnly })
      .then(blob => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(error => {
        if (!cancelled) setPreviewError(error instanceof Error ? error.message : "No se pudo cargar la vista previa");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [generalPreview, companyId, data.evaluationYear, readOnly]);
  async function download(employee: DashboardEmployee, guide?: "nom035_guia2" | "nom035_guia3") {
    if (busy) return;
    setBusy(employee.studentId); setError("");
    try { await downloadIndividualReport({ companyId, studentId: employee.studentId, year: data.evaluationYear, portal: readOnly, guide }); }
    catch (error) { setError(error instanceof Error ? error.message : "No se pudo generar el reporte"); }
    finally { setBusy(null); }
  }
  return <section className="rounded-2xl border border-brand-line bg-white">
    <header className="border-b border-brand-line p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-display text-xl font-bold">Reportes · {data.evaluationYear}</h2><p className="mt-2 text-sm text-brand-muted">Reportes individuales por empleado y reporte general del centro de trabajo.</p></div><button type="button" onClick={() => setGeneralPreview(true)} className="rounded-lg bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">Vista previa · Reporte general</button></div></header>
    {generalPreview && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-0 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="general-report-preview-title">
      <div className="flex h-full w-full flex-col overflow-hidden bg-slate-100 shadow-2xl sm:h-[min(94vh,1100px)] sm:max-w-6xl sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6"><div><h3 id="general-report-preview-title" className="font-display text-lg font-bold text-brand-gray">Reporte general</h3><p className="text-xs text-brand-muted">Vista previa · {data.evaluationYear}</p></div><button type="button" onClick={() => setGeneralPreview(false)} aria-label="Cerrar vista previa" className="rounded-lg border border-brand-line px-3 py-2 text-sm font-semibold hover:bg-brand-light">Cerrar</button></div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-2 sm:p-5">
          {previewError ? <p role="alert" className="max-w-lg rounded-xl bg-white p-5 text-sm text-red-700 shadow">{previewError}</p> : previewUrl ? <iframe title={`Vista previa del reporte general ${data.evaluationYear}`} src={previewUrl} className="h-full w-full rounded-lg bg-white shadow-lg" /> : <div role="status" className="rounded-xl bg-white px-6 py-5 text-sm text-brand-muted shadow">Generando vista previa del reporte…</div>}
        </div>
      </div>
    </div>}
    {error && <p role="alert" className="m-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {data.employees.length ? <table className="responsive-table text-left text-sm">
      <thead className="bg-brand-light text-brand-muted"><tr><th className="px-5 py-3">Empleado</th><th className="px-5 py-3">Evaluaciones disponibles</th><th className="px-5 py-3">Reporte PDF</th></tr></thead>
      <tbody className="divide-y divide-brand-line">{data.employees.map(employee => {
        const available = (["nom035_guia1", "nom035_guia2", "nom035_guia3", "nom035_guia5"] as const).filter(key =>
          ["completed", "partial"].includes(employee.forms[key]?.status ?? "") && (key === "nom035_guia5" || data.assignedFormKeys.includes(key)));
        const risks = (["nom035_guia2", "nom035_guia3"] as const).filter(key => available.includes(key));
        const choices = risks.length > 1 ? risks : [risks[0]];
        const labels = { nom035_guia1: "Guía I", nom035_guia2: "Guía II", nom035_guia3: "Guía III", nom035_guia5: "Guía V" };
        return <tr key={employee.studentId}>
          <td data-label="Empleado" className="px-5 py-4 align-top"><DashboardEmployeeLink studentId={employee.studentId} name={employee.employeeName} readOnly={readOnly} returnTo={returnTo} /></td>
          <td data-label="Evaluaciones disponibles" className="px-5 py-4"><div className="flex flex-wrap gap-2">{available.map(key => <span key={key} className="rounded-md bg-brand-light px-2 py-1 text-xs">{labels[key]}{employee.forms[key]?.status === "partial" ? " · Parcial" : ""}</span>)}{!available.length && <span className="text-brand-muted">Sin respuestas en este año</span>}</div></td>
          <td data-label="Reporte PDF" className="px-5 py-4"><div className="flex flex-wrap gap-2">{choices.map(guide => <button key={guide ?? "report"} type="button" disabled={!available.length || busy !== null} onClick={() => void download(employee, guide)} className="rounded-lg border border-brand-line px-3 py-2 text-sm font-semibold text-brand-blue hover:bg-brand-light disabled:cursor-not-allowed disabled:opacity-50">{busy === employee.studentId ? "Generando…" : `Descargar PDF${risks.length > 1 && guide ? ` · ${labels[guide]}` : ""}`}</button>)}</div></td>
        </tr>;
      })}</tbody>
    </table> : <p className="p-6 text-sm text-brand-muted">No hay empleados que coincidan con los filtros seleccionados.</p>}
  </section>;
}
