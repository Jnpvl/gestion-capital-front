"use client";

import { CompanyDashboardReferrals } from "./company-dashboard-referrals";
import { CompanyDashboardReports } from "./company-dashboard-reports";
import { CompanyFormsTab } from "./company-forms-tab";
import { DashboardEmployeeLink } from "./dashboard-employee-link";
import { EmployeeFormPreviewModal } from "./employee-form-preview-modal";
import { EmployeeRecordNumber } from "./employee-record-number";
import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, useCallback, useEffect, useState } from "react";
import { CompanyDashboardDemographicFilters } from "./company-dashboard-demographic-filters";
import { CompanyDashboardDemographics } from "./company-dashboard-demographics";
import { CompanyDashboardClinical } from "./company-dashboard-clinical";
import { CompanyDashboardCharts } from "./company-dashboard-charts";
import { CompanyDashboardGuia4 } from "./company-dashboard-guia4";
import {
  EMPLOYEE_FORM_STATUS_LABEL,
  RISK_LEVEL_COLOR,
  RISK_LEVEL_LABEL,
  clinicalResultColor,
  clinicalResultText,
  samplingBadgeLabel,
  type CompanyDashboardResponse,
  type DashboardFormCell,
  type FormKey,
} from "@/core/domain/forms/types";
import { downloadMuestreoExport, getCompanyFormResults } from "@/infrastructure/http/forms-api";
import {
  downloadPortalMuestreoExport,
  getPortalFormResults,
} from "@/infrastructure/http/company-portal-api";
import { showError } from "@/shared/lib/alerts";
import {
  DEMOGRAPHIC_FILTER_ALL,
  applyDemographicFilters,
} from "@/shared/lib/dashboard-demographic-filters";
import type { RiskLevel } from "@/core/domain/forms/types";

/** Píldora con el color del nivel (colores de las tablas de la NOM-035). */
function LevelPill({ level, children }: { level: RiskLevel; children: React.ReactNode }) {
  return (
    <span
      style={RISK_LEVEL_COLOR[level]}
      className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold"
    >
      {children}
    </span>
  );
}

const GUIDES: { key: FormKey; label: string }[] = [
  { key: "nom035_guia1", label: "Guía I" },
  { key: "nom035_guia2", label: "Guía II" },
  { key: "nom035_guia3", label: "Guía III" },
];

function GuideCell({
  cell,
  isOpen,
  onToggle,
  onOpen,
  readOnly,
}: {
  cell: DashboardFormCell | undefined;
  isOpen: boolean;
  onToggle: () => void;
  onOpen: () => void;
  readOnly: boolean;
}) {
  if (!cell || cell.status === "not_assigned") {
    return <span className="text-brand-muted">No aplica</span>;
  }
  if (cell.status === "not_selected") {
    return (
      <span className="text-xs font-medium text-slate-500" title="No seleccionado para el muestreo">
        No seleccionado para el muestreo
      </span>
    );
  }
  const openLabel = readOnly ? "Ver respuestas" : "Ver o editar respuestas";
  const r = cell.result;
  if (!r) {
    const note = cell.status === "partial" ? "Parcial" : cell.status === "pending" ? "Pendiente" : null;
    return (
      <button
        type="button"
        onClick={onOpen}
        title={openLabel}
        className="text-left text-brand-muted hover:text-brand-blue hover:underline"
      >
        N/A{note && <span className="ml-1 text-xs text-brand-muted/70">· {note}</span>}
      </button>
    );
  }
  const text =
    r.requiresClinicalAssessment != null
      ? (r.resultText ?? clinicalResultText(r.requiresClinicalAssessment))
      : `${r.levelLabel ?? "—"} (${r.total ?? 0} pts)`;
  // Guía I: resultado clínico; clic abre el modal de respuestas.
  if (r.requiresClinicalAssessment != null) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title={openLabel}
        style={clinicalResultColor(r.requiresClinicalAssessment)}
        className="inline-block rounded-lg px-2.5 py-1 text-xs font-semibold hover:opacity-80"
      >
        {text}
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onOpen}
        title={openLabel}
        className="text-left font-semibold text-brand-gray hover:opacity-80"
      >
        {r.level ? <LevelPill level={r.level}>{text}</LevelPill> : text}
      </button>
      <button
        type="button"
        onClick={onToggle}
        className="rounded px-1 text-xs text-brand-muted hover:bg-brand-light hover:text-brand-gray"
        title="Ver detalle y necesidad de acción"
        aria-expanded={isOpen}
      >
        {isOpen ? "▾ detalle" : "▸ detalle"}
      </button>
    </div>
  );
}

/** readOnly: portal de empresa (datos del token de empresa, sin companyId de la URL). */
export function CompanyDashboardTab(props: { companyId: string; readOnly?: boolean }) {
  return <Suspense fallback={<p>Cargando NOM-035...</p>}><DashboardContent {...props} /></Suspense>;
}

function DashboardContent({
  companyId,
  readOnly = false,
}: {
  companyId: string;
  readOnly?: boolean;
}) {
  const [data, setData] = useState<CompanyDashboardResponse | null>(null);
  const searchParams = useSearchParams();
  const currentYear = String(new Date().getFullYear());
  const [year, setYear] = useState(searchParams.get("nomYear") || currentYear);
  const [view, setView] = useState(searchParams.get("dashboardView") || "general");
  const dashboardUrl = readOnly ? "/empresa/nom-035" : `/admin/empresas/${companyId}?tab=dashboard`;
  const returnTo = `${dashboardUrl}${readOnly ? "?" : "&"}nomYear=${encodeURIComponent(year)}&dashboardView=${encodeURIComponent(view)}`;
  const [open, setOpen] = useState<string | null>(null);
  const [departamento, setDepartamento] = useState(DEMOGRAPHIC_FILTER_ALL);
  const [puesto, setPuesto] = useState(DEMOGRAPHIC_FILTER_ALL);
  const [employeeSearch, setEmployeeSearch] = useState("");
  /** Solo empleados de la muestra Guía III; se enciende al cargar si hay muestreo activo. */
  const [soloMuestreo, setSoloMuestreo] = useState(false);
  const [exportingMuestreo, setExportingMuestreo] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [preview, setPreview] = useState<{
    studentId: string;
    name: string;
    formKey: FormKey;
  } | null>(null);

  const reloadDashboard = useCallback(() => {
    setRefreshVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setDepartamento(DEMOGRAPHIC_FILTER_ALL);
    setPuesto(DEMOGRAPHIC_FILTER_ALL);
    setSoloMuestreo(false);
    (readOnly ? getPortalFormResults(year) : getCompanyFormResults(companyId, year))
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setSoloMuestreo(result.sampling?.nom035_guia3?.mode === "sample");
      })
      .catch((err) => {
        if (cancelled) return;
        showError(err instanceof Error ? err.message : "Error al cargar NOM-035");
        setData({ evaluationYear: Number(year), evaluationYears: [], assignedFormKeys: [], employees: [] });
        setSoloMuestreo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, readOnly, year, refreshVersion]);

  if (!data) return <div className="text-sm text-brand-muted">Cargando NOM-035...</div>;

  const currentYearNum = new Date().getFullYear();
  const yearOptions = Array.from(
    new Set([
      ...(data.evaluationYears ?? []).map(String),
      year,
      String(currentYearNum - 1),
      String(currentYearNum),
      String(currentYearNum + 1),
    ]),
  ).sort((a, b) => Number(b) - Number(a));
  const activeYear = yearOptions.includes(year) ? year : (yearOptions[0] ?? year);
  const hasEvaluationYears = (data.evaluationYears ?? []).length > 0;

  const assigned = new Set(data.assignedFormKeys ?? []);
  const hasGuia5 =
    (data.demographics?.total ?? 0) > 0 ||
    data.employees.some((employee) => {
      const status = employee.forms.nom035_guia5?.status;
      return status === "completed" || status === "partial" || status === "pending";
    });
  const tabs = [
    { id: "general", label: "Resultados generales" },
    assigned.has("nom035_guia1") && { id: "clinical", label: "Guía I" },
    assigned.has("nom035_guia2") && { id: "psychosocial2", label: "Guía II" },
    assigned.has("nom035_guia3") && { id: "psychosocial3", label: "Guía III" },
    { id: "guia4", label: "Guía IV" },
    hasGuia5 && { id: "demographics", label: "Guía V" },
    { id: "referrals", label: "Canalizaciones" },
    { id: "reports", label: "Reportes" },
    !readOnly && { id: "forms", label: "Formularios asignados" },
  ].filter(Boolean) as { id: string; label: string }[];
  const activeView = tabs.some((tab) => tab.id === view) ? view : (tabs[0]?.id ?? "general");
  const guia3Sampling = data.sampling?.nom035_guia3 ?? null;
  const samplingBadge = samplingBadgeLabel(guia3Sampling);
  const sampleSelectedIds =
    guia3Sampling?.mode === "sample" ? new Set(guia3Sampling.selectedStudentIds) : null;
  const showSoloMuestreoFilter = sampleSelectedIds != null;
  const filteredData = applyDemographicFilters(data, departamento, puesto, employeeSearch);
  const generalEmployees =
    soloMuestreo && sampleSelectedIds
      ? filteredData.employees.filter((employee) => sampleSelectedIds.has(employee.studentId))
      : filteredData.employees;
  const guia3ChartData =
    sampleSelectedIds
      ? {
          ...filteredData,
          employees: filteredData.employees.filter((employee) =>
            sampleSelectedIds.has(employee.studentId),
          ),
        }
      : filteredData;
  const showDemographicFilters =
    activeView === "general" ||
    activeView === "clinical" ||
    activeView === "psychosocial2" ||
    activeView === "psychosocial3" ||
    activeView === "demographics" ||
    activeView === "referrals" ||
    activeView === "reports";

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
    <div
      className="flex items-center gap-2 rounded-2xl border border-brand-line bg-white p-1.5 shadow-sm"
      role="tablist"
      aria-label="Vistas NOM-035"
      onKeyDown={(event) => {
      const ids = tabs.map(tab => tab.id);
      const index = ids.indexOf(activeView);
      const next = event.key === "ArrowRight" ? (index + 1) % ids.length : event.key === "ArrowLeft" ? (index + ids.length - 1) % ids.length : event.key === "Home" ? 0 : event.key === "End" ? ids.length - 1 : null;
      if (next !== null) {
        event.preventDefault();
        setView(ids[next]);
        document.getElementById(`dashboard-view-${ids[next]}`)?.focus();
      }
    }}>
      <label className="flex shrink-0 items-center gap-2 border-r border-brand-line px-2 py-1 sm:px-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-brand-muted">Año</span>
        <select
          aria-label="Año de evaluación NOM-035"
          value={activeYear}
          onChange={(event) => setYear(event.target.value)}
          className="rounded-lg border border-brand-line bg-white px-2.5 py-2 text-sm font-semibold text-brand-gray"
        >
          {yearOptions.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </label>
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`dashboard-view-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeView === tab.id}
            aria-controls={`dashboard-panel-${tab.id}`}
            tabIndex={activeView === tab.id ? 0 : -1}
            onClick={() => setView(tab.id)}
            className={`shrink-0 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue ${
              activeView === tab.id ? "bg-brand-blue text-white" : "text-brand-muted hover:bg-brand-light"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {samplingBadge && activeView !== "psychosocial3" && (
        <span
          className={`mr-1.5 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
            guia3Sampling?.mode === "sample"
              ? "bg-sky-50 text-sky-800 ring-1 ring-sky-200"
              : "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
          }`}
          title="Universo de la evaluación Guía III / demografía asociada"
        >
          {samplingBadge}
        </span>
      )}
    </div>
    {hasEvaluationYears && showDemographicFilters && (
      <div className="space-y-4 rounded-2xl border border-brand-line bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-brand-gray">Buscar y filtrar resultados</h3>
            <p className="mt-1 text-xs text-brand-muted">
              Departamento y puesto corresponden a la Guía V de {activeYear}.
            </p>
          </div>
          {(employeeSearch || departamento || puesto || (showSoloMuestreoFilter && !soloMuestreo)) && (
            <button
              type="button"
              onClick={() => {
                setEmployeeSearch("");
                setDepartamento(DEMOGRAPHIC_FILTER_ALL);
                setPuesto(DEMOGRAPHIC_FILTER_ALL);
                if (showSoloMuestreoFilter) setSoloMuestreo(true);
              }}
              className="text-sm font-semibold text-brand-blue hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-brand-muted">Buscar empleado</span>
          <input type="search" value={employeeSearch} onChange={event => setEmployeeSearch(event.target.value)}
            placeholder="Nombre o número de expediente"
            className="w-full rounded-xl border border-brand-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-blue" />
        </label>
        <CompanyDashboardDemographicFilters embedded demographics={data.demographics} employees={data.employees}
          departamento={departamento} puesto={puesto} onDepartamentoChange={setDepartamento} onPuestoChange={setPuesto} />
        {activeView === "general" && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
            {showSoloMuestreoFilter && (
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-xl border border-brand-line bg-brand-light/40 px-3 py-3">
                <input
                  type="checkbox"
                  checked={soloMuestreo}
                  onChange={(event) => setSoloMuestreo(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-brand-line text-brand-blue focus:ring-brand-blue"
                />
                <span>
                  <span className="block text-sm font-semibold text-brand-gray">Solo muestreo</span>
                  <span className="mt-0.5 block text-xs text-brand-muted">
                    Muestra únicamente a los {guia3Sampling?.sampleN ?? sampleSelectedIds?.size ?? 0} trabajadores
                    seleccionados para Guía III ({guia3Sampling?.sampleN ?? 0} de {guia3Sampling?.populationN ?? 0}).
                  </span>
                </span>
              </label>
            )}
            <button
              type="button"
              disabled={exportingMuestreo}
              onClick={async () => {
                setExportingMuestreo(true);
                try {
                  const sampleOnly = showSoloMuestreoFilter && soloMuestreo;
                  if (readOnly) {
                    await downloadPortalMuestreoExport({ year: activeYear, sampleOnly });
                  } else {
                    await downloadMuestreoExport(companyId, { year: activeYear, sampleOnly });
                  }
                } catch (err) {
                  showError(err instanceof Error ? err.message : "No se pudo exportar el muestreo");
                } finally {
                  setExportingMuestreo(false);
                }
              }}
              className="shrink-0 self-start rounded-xl border border-brand-line bg-white px-4 py-2.5 text-sm font-semibold text-brand-gray transition-colors hover:border-brand-blue hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-60 sm:self-center"
            >
              {exportingMuestreo ? "Exportando…" : "Exportar Excel"}
            </button>
          </div>
        )}
        <p role="status" className="text-xs text-brand-muted">
          {activeView === "general" ? generalEmployees.length : filteredData.employees.length} de {data.employees.length} empleados
          {activeView === "general" && soloMuestreo && showSoloMuestreoFilter ? " · solo muestra" : ""} · {activeYear}
        </p>
      </div>
    )}
    {!hasEvaluationYears && activeView !== "forms" && (
      <div className="rounded-2xl border border-brand-line bg-white p-8 text-sm text-brand-muted">
        Aún no hay evaluaciones NOM-035 para este año.
        {!readOnly && (
          <>
            {" "}
            <button
              type="button"
              onClick={() => setView("forms")}
              className="font-semibold text-brand-blue hover:underline"
            >
              Asigna una guía en Formularios asignados
            </button>
            {" "}para empezar.
          </>
        )}
      </div>
    )}
    <div id="dashboard-panel-forms" role="tabpanel" aria-labelledby="dashboard-view-forms" hidden={activeView !== "forms"}>
      {!readOnly && activeView === "forms" && (
        <CompanyFormsTab
          companyId={companyId}
          evaluationYear={Number(activeYear)}
          onEvaluationYearChange={(next) => setYear(String(next))}
          hideYearSelect
          onChanged={reloadDashboard}
        />
      )}
    </div>
    <div id="dashboard-panel-psychosocial2" role="tabpanel" aria-labelledby="dashboard-view-psychosocial2" hidden={!hasEvaluationYears || activeView !== "psychosocial2"}>
      <CompanyDashboardCharts onOpenReferrals={() => setView("referrals")} active={activeView === "psychosocial2"} data={filteredData} guide="nom035_guia2" readOnly={readOnly} returnTo={returnTo} />
    </div>
    <div id="dashboard-panel-psychosocial3" role="tabpanel" aria-labelledby="dashboard-view-psychosocial3" hidden={!hasEvaluationYears || activeView !== "psychosocial3"}>
      <CompanyDashboardCharts onOpenReferrals={() => setView("referrals")} active={activeView === "psychosocial3"} data={guia3ChartData} guide="nom035_guia3" readOnly={readOnly} returnTo={returnTo} />
    </div>
    <div id="dashboard-panel-clinical" role="tabpanel" aria-labelledby="dashboard-view-clinical" hidden={!hasEvaluationYears || activeView !== "clinical"}>
      <CompanyDashboardClinical onOpenReferrals={() => setView("referrals")} data={filteredData} readOnly={readOnly} returnTo={returnTo} />
    </div>
    <div id="dashboard-panel-guia4" role="tabpanel" aria-labelledby="dashboard-view-guia4" hidden={!hasEvaluationYears || activeView !== "guia4"}>
      <CompanyDashboardGuia4 />
    </div>
    <div id="dashboard-panel-demographics" role="tabpanel" aria-labelledby="dashboard-view-demographics" hidden={!hasEvaluationYears || activeView !== "demographics"}>
      <CompanyDashboardDemographics data={filteredData.demographics} employees={filteredData.employees} readOnly={readOnly} returnTo={returnTo} />
    </div>
    <div id="dashboard-panel-reports" role="tabpanel" aria-labelledby="dashboard-view-reports" hidden={!hasEvaluationYears || activeView !== "reports"}>
      <CompanyDashboardReports key={`${companyId}:${data.evaluationYear}`} data={filteredData} companyId={companyId} readOnly={readOnly} returnTo={returnTo} />
    </div>
    <div id="dashboard-panel-referrals" role="tabpanel" aria-labelledby="dashboard-view-referrals" hidden={!hasEvaluationYears || activeView !== "referrals"}>
      <CompanyDashboardReferrals data={filteredData} readOnly={readOnly} returnTo={returnTo} />
    </div>
    <div id="dashboard-panel-general" role="tabpanel" aria-labelledby="dashboard-view-general" hidden={!hasEvaluationYears || activeView !== "general"}>
    <div className="rounded-2xl border border-brand-line bg-white">
      <div className="border-b border-brand-line p-6">
        <h2 className="font-display text-lg font-bold text-brand-gray">Resultados generales</h2>
        <p className="mt-1 text-sm text-brand-muted">
          Vista general por empleado. Solo se muestran las guías asignadas. «N/A»: aún sin resultado.
          Clic en una guía para ver{readOnly ? "" : " o editar"} las respuestas.
          En Guía II o III usa «detalle» para la necesidad de acción.
        </p>
      </div>
      {generalEmployees.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-brand-muted">
          {data.employees.length
            ? soloMuestreo && showSoloMuestreoFilter
              ? "No hay empleados de la muestra que coincidan con la búsqueda y los filtros. Desactiva «Solo muestreo» para ver a todos."
              : "No hay empleados que coincidan con la búsqueda y los filtros."
            : "Esta empresa aún no tiene empleados."}
        </div>
      ) : (
        <div className="min-w-0">
          <table className="responsive-table text-left text-sm">
            <thead>
              <tr className="border-b border-brand-line bg-brand-light/60 text-xs uppercase tracking-wide text-brand-muted">
                <th className="px-6 py-3.5 font-semibold">Empleado</th>
                {GUIDES.filter((g) => assigned.has(g.key)).map((g) => (
                  <th key={g.key} className="px-4 py-3.5 font-semibold">{g.label}</th>
                ))}
                {hasGuia5 && <th className="px-6 py-3.5 font-semibold">Guía V</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-line">
              {generalEmployees.map((e) => {
                const visibleGuides = GUIDES.filter((g) => assigned.has(g.key));
                const openKey = visibleGuides.find((g) => open === `${e.studentId}:${g.key}`)?.key;
                const detail = openKey ? e.forms[openKey]?.result : null;
                const g5 = e.forms.nom035_guia5?.status ?? "pending";
                const g5Label =
                  EMPLOYEE_FORM_STATUS_LABEL[
                    g5 === "not_applied" || g5 === "not_assigned" || g5 === "not_selected"
                      ? "pending"
                      : g5
                  ];
                const colSpan = 1 + visibleGuides.length + (hasGuia5 ? 1 : 0);
                return (
                  <Fragment key={e.studentId}>
                    <tr>
                      <td data-label="Empleado" className="px-6 py-4 align-top font-medium text-brand-gray">
                        <DashboardEmployeeLink studentId={e.studentId} name={e.employeeName} readOnly={readOnly} returnTo={returnTo} />
                        <EmployeeRecordNumber id={e.studentId} />
                      </td>
                      {visibleGuides.map((g) => {
                        const id = `${e.studentId}:${g.key}`;
                        return (
                          <td key={g.key} data-label={g.label} className="px-4 py-4 align-top">
                            <GuideCell
                              cell={e.forms[g.key]}
                              isOpen={open === id}
                              onToggle={() => setOpen(open === id ? null : id)}
                              onOpen={() =>
                                setPreview({
                                  studentId: e.studentId,
                                  name: e.employeeName,
                                  formKey: g.key,
                                })
                              }
                              readOnly={readOnly}
                            />
                          </td>
                        );
                      })}
                      {hasGuia5 && (
                        <td data-label="Guía V" className="px-6 py-4 text-brand-gray">
                          <button
                            type="button"
                            onClick={() =>
                              setPreview({
                                studentId: e.studentId,
                                name: e.employeeName,
                                formKey: "nom035_guia5",
                              })
                            }
                            title={readOnly ? "Ver Guía V" : "Ver o editar Guía V"}
                            className="text-left font-medium text-brand-gray hover:text-brand-blue hover:underline"
                          >
                            {g5Label}
                          </button>
                        </td>
                      )}
                    </tr>
                    {detail && (
                      <tr className="bg-brand-light/30">
                        <td colSpan={colSpan} className="px-6 py-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">
                            {GUIDES.find((g) => g.key === openKey)?.label} · Necesidad de acción
                            {detail.completedAt &&
                              ` · ${new Date(detail.completedAt).toLocaleDateString("es-MX")}`}
                          </p>
                          <p className="mt-1 text-sm text-brand-gray">{detail.action}</p>
                          {detail.categories.length > 0 && (
                            <div className="mt-4 grid gap-4 md:grid-cols-2">
                              {detail.categories.map((c) => (
                                <div key={c.key} className="rounded-xl border border-brand-line bg-white p-4">
                                  <div className="flex items-baseline justify-between gap-3">
                                    <span className="font-semibold text-brand-gray">{c.name}</span>
                                    <LevelPill level={c.level}>
                                      {RISK_LEVEL_LABEL[c.level]} · {c.value} pts
                                    </LevelPill>
                                  </div>
                                  <ul className="mt-2 space-y-1">
                                    {detail.domains
                                      .filter((d) => d.categoryKey === c.key)
                                      .map((d) => (
                                        <li key={d.key} className="flex items-center justify-between gap-3 text-xs text-brand-muted">
                                          <span>{d.name}</span>
                                          <LevelPill level={d.level}>
                                            {RISK_LEVEL_LABEL[d.level]} · {d.value} pts
                                          </LevelPill>
                                        </li>
                                      ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
    </div>
    {preview && (
      <EmployeeFormPreviewModal
        companyId={companyId}
        studentId={preview.studentId}
        employeeName={preview.name}
        evaluationYear={Number(activeYear)}
        formKey={preview.formKey}
        readOnly={readOnly}
        onClose={() => setPreview(null)}
        onSaved={reloadDashboard}
      />
    )}
    </div>
  );
}
