"use client";

import { useState } from "react";
import { isElevatedStaffRole } from "@/core/domain/auth/types";
import type { CompanyDetail, UpdateCompanyInput } from "@/core/domain/companies/types";
import { CompaniesApiError, updateCompany } from "@/infrastructure/http/companies-api";
import { authStorage } from "@/infrastructure/auth/auth-storage";
import { showError, showSuccess } from "@/shared/lib/alerts";
import { useAuth } from "@/presentation/providers/auth-provider";
import { CourseInstructorSelect } from "@/presentation/components/admin/courses/course-instructor-select";
import {
  CompanyProfileFields,
  CompanyProfileReadOnly,
  type CompanyProfileFormValues,
} from "@/presentation/components/admin/companies/company-profile-fields";

interface CompanyEditFormProps {
  company: CompanyDetail;
  onUpdated: (company: CompanyDetail) => void;
}

function toFormValues(company: CompanyDetail): CompanyProfileFormValues {
  return {
    name: company.name,
    rfc: company.rfc ?? "",
    employerRepresentative: company.employerRepresentative ?? "",
    workersRepresentative: company.workersRepresentative ?? "",
    workersCount: company.workersCount != null ? String(company.workersCount) : "",
    activityMain: company.activityMain ?? "",
    address: company.address ?? "",
    addressStreet: company.addressStreet ?? "",
    addressExteriorNumber: company.addressExteriorNumber ?? "",
    addressInteriorNumber: company.addressInteriorNumber ?? "",
    addressNeighborhood: company.addressNeighborhood ?? "",
    addressPostalCode: company.addressPostalCode ?? "",
    addressCity: company.addressCity ?? "",
    addressMunicipality: company.addressMunicipality ?? "",
    addressState: company.addressState ?? "",
    addressCountry: company.addressCountry ?? "",
    addressBetweenStreet1: company.addressBetweenStreet1 ?? "",
    addressBetweenStreet2: company.addressBetweenStreet2 ?? "",
  };
}

export function CompanyEditForm({ company, onUpdated }: CompanyEditFormProps) {
  const { user } = useAuth();
  const canAssignInstructor = isElevatedStaffRole(user?.role);
  const [values, setValues] = useState<CompanyProfileFormValues>(() => toFormValues(company));
  const [createdByStaffId, setCreatedByStaffId] = useState(company.createdByStaffId ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof CompanyProfileFormValues, string>>
  >({});
  const [instructorError, setInstructorError] = useState("");
  const [isEditing, setIsEditing] = useState(false);

  function updateField<K extends keyof CompanyProfileFormValues>(
    field: K,
    value: CompanyProfileFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    const token = authStorage.getToken();
    if (!token) return;

    setIsSubmitting(true);
    setFieldErrors({});
    setInstructorError("");

    if (canAssignInstructor && !createdByStaffId) {
      setInstructorError("Selecciona un instructor encargado");
      setIsSubmitting(false);
      return;
    }

    const payload: UpdateCompanyInput = {
      name: values.name.trim(),
      rfc: values.rfc.trim() || null,
      employerRepresentative: values.employerRepresentative.trim() || null,
      workersRepresentative: values.workersRepresentative.trim() || null,
      workersCount: values.workersCount ? Number(values.workersCount) : null,
      activityMain: values.activityMain.trim() || null,
      address: values.address.trim() || null,
      addressStreet: values.addressStreet.trim() || null,
      addressExteriorNumber: values.addressExteriorNumber.trim() || null,
      addressInteriorNumber: values.addressInteriorNumber.trim() || null,
      addressNeighborhood: values.addressNeighborhood.trim() || null,
      addressPostalCode: values.addressPostalCode.trim() || null,
      addressCity: values.addressCity.trim() || null,
      addressMunicipality: values.addressMunicipality.trim() || null,
      addressState: values.addressState.trim() || null,
      addressCountry: values.addressCountry.trim() || null,
      addressBetweenStreet1: values.addressBetweenStreet1.trim() || null,
      addressBetweenStreet2: values.addressBetweenStreet2.trim() || null,
      ...(canAssignInstructor ? { createdByStaffId } : {}),
    };

    try {
      const { company: updated } = await updateCompany(token, company.id, payload);
      onUpdated(updated);
      setCreatedByStaffId(updated.createdByStaffId ?? "");
      setIsEditing(false);
      showSuccess("Empresa actualizada");
    } catch (err) {
      if (err instanceof CompaniesApiError && err.fields.length > 0) {
        const next: Partial<Record<keyof CompanyProfileFormValues, string>> = {};
        for (const f of err.fields) {
          if (f.field in values) next[f.field as keyof CompanyProfileFormValues] = f.message;
        }
        setFieldErrors(next);
        const instructorField = err.fields.find((f) => f.field === "createdByStaffId");
        if (instructorField) setInstructorError(instructorField.message);
      }
      showError(err instanceof CompaniesApiError ? err.message : "No se pudo actualizar la empresa");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isEditing) return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-brand-gray">Información de la empresa</h2>
        <button type="button" onClick={() => {
          setValues(toFormValues(company));
          setCreatedByStaffId(company.createdByStaffId ?? "");
          setFieldErrors({});
          setInstructorError("");
          setIsEditing(true);
        }}
          className="rounded-lg border border-brand-line px-4 py-2 text-sm font-semibold text-brand-blue hover:bg-brand-light">Editar información</button>
      </div>
      <CompanyProfileReadOnly values={toFormValues(company)} />
      <div className="rounded-xl border border-brand-line bg-brand-light/40 px-4 py-3">
        <p className="text-xs font-medium uppercase tracking-wide text-brand-muted">Instructor encargado</p>
        <p className="mt-1 text-sm font-semibold text-brand-gray">
          {company.createdByStaffName?.trim() || "Sin asignar"}
        </p>
      </div>
      <p className="text-xs text-brand-muted">Registrada: {new Date(company.createdAt).toLocaleDateString("es-MX")} · Última actualización: {new Date(company.updatedAt).toLocaleDateString("es-MX")}</p>
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <h2 className="font-display text-lg font-bold text-brand-gray">Editar información de la empresa</h2>
      <CompanyProfileFields values={values} onChange={updateField} errors={fieldErrors} disabled={isSubmitting} />

      {canAssignInstructor ? (
        <div className="rounded-xl border border-brand-line p-4">
          <CourseInstructorSelect
            value={createdByStaffId}
            onChange={(id) => {
              setCreatedByStaffId(id);
              setInstructorError("");
            }}
            currentInstructor={
              company.createdByStaffId
                ? { id: company.createdByStaffId, name: company.createdByStaffName ?? "Instructor asignado" }
                : null
            }
            required
            label="Instructor encargado"
            hint="Puedes reasignar el encargado de esta empresa."
            variant="assign"
            disabled={isSubmitting}
          />
          {instructorError && (
            <p className="mt-1 text-xs font-medium text-red-700">{instructorError}</p>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-brand-line bg-brand-light/40 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-brand-muted">Instructor encargado</p>
          <p className="mt-1 text-sm font-semibold text-brand-gray">
            {company.createdByStaffName?.trim() || "Sin asignar"}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-brand-black px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-gray disabled:opacity-60"
        >
          {isSubmitting ? "Guardando..." : "Guardar cambios"}
        </button>
        <button type="button" disabled={isSubmitting} onClick={() => setIsEditing(false)} className="rounded-lg border border-brand-line px-5 py-2.5 text-sm font-semibold hover:bg-brand-light disabled:opacity-60">Cancelar</button>
        <p className="text-xs text-brand-muted">
          Última actualización: {new Date(company.updatedAt).toLocaleDateString("es-MX")}
        </p>
      </div>
    </form>
  );
}
