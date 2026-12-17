import type { Metadata } from "next";
import Link from "next/link";
import { LandingReveal, LandingStagger } from "@/presentation/components/home/landing-reveal";
import { Container } from "@/presentation/components/ui/container";
import { SectionLabel } from "@/presentation/components/ui/section-label";
import { CourseCard } from "@/presentation/components/courses/course-card";
import { fetchPublicCourses } from "@/infrastructure/http/courses-public-api";
import { createPageMetadata } from "@/shared/config/page-metadata";

export const metadata: Metadata = createPageMetadata(
  "/cursos",
  "Cursos de capacitación",
  "Programas de capacitación en capital humano, cumplimiento y desarrollo organizacional.",
);

export default async function CursosPage() {
  const courses = await fetchPublicCourses();

  return (
    <>
      <section className="border-b border-brand-line bg-brand-light pt-28 pb-16 sm:pb-20 lg:pt-32">
        <Container>
          <div
            className="landing-hero-rise"
            style={{ ["--landing-hero-delay" as string]: "40ms" }}
          >
            <SectionLabel>Capacitación</SectionLabel>
          </div>
          <h1
            className="landing-hero-rise mt-3 max-w-3xl font-display text-4xl font-bold tracking-tight text-brand-gray sm:text-5xl"
            style={{ ["--landing-hero-delay" as string]: "120ms" }}
          >
            Cursos para fortalecer tu organización
          </h1>
          <p
            className="landing-hero-rise mt-4 max-w-2xl text-base leading-relaxed text-brand-muted"
            style={{ ["--landing-hero-delay" as string]: "200ms" }}
          >
            Conoce nuestros programas de formación. Solicita información para inscribir a tu equipo.
          </p>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          {courses.length === 0 ? (
            <LandingReveal className="rounded-2xl border border-dashed border-brand-line bg-brand-light/40 p-12 text-center">
              <p className="text-brand-muted">Próximamente publicaremos nuestros cursos.</p>
              <Link
                href="/contacto"
                className="mt-4 inline-flex text-sm font-semibold text-brand-blue hover:underline"
              >
                Contáctanos para más información
              </Link>
            </LandingReveal>
          ) : (
            <LandingStagger className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" stepMs={90} startMs={40}>
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </LandingStagger>
          )}
        </Container>
      </section>
    </>
  );
}
