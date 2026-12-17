import { AboutVideo } from "@/presentation/components/home/about-video";
import { LandingReveal } from "@/presentation/components/home/landing-reveal";
import { Container } from "@/presentation/components/ui/container";
import { SectionLabel } from "@/presentation/components/ui/section-label";
import { homeContent } from "@/shared/content";

export function AboutSection() {
  const { about, video } = homeContent;

  return (
    <section aria-labelledby="about-heading" className="bg-white py-16 sm:py-20">
      <Container>
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,18rem)_1fr] lg:gap-14">
          <LandingReveal className="landing-reveal-from-left mx-auto w-full max-w-[18rem] lg:mx-0">
            <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-brand-gray">
              {video.src ? (
                <AboutVideo src={video.src} />
              ) : (
                <div className="flex h-full min-h-[240px] items-center justify-center text-sm text-white/70">
                  Video no disponible
                </div>
              )}
            </div>
          </LandingReveal>

          <LandingReveal className="landing-reveal-from-right flex flex-col gap-5" delayMs={90}>
            <div>
              <SectionLabel>Sobre nosotros</SectionLabel>
              <h2
                id="about-heading"
                className="mt-3 font-display text-3xl font-bold tracking-tight text-brand-gray sm:text-4xl"
              >
                {about.title}
              </h2>
            </div>

            <p className="text-base leading-relaxed text-brand-muted sm:text-lg">
              {about.paragraphs[0]}
            </p>

            <div className="space-y-4 border-t border-brand-line pt-5">
              {about.paragraphs.slice(1).map((paragraph) => (
                <p
                  key={paragraph.slice(0, 48)}
                  className="text-sm leading-relaxed text-brand-muted sm:text-base"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </LandingReveal>
        </div>
      </Container>
    </section>
  );
}
