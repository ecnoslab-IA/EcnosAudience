import { useRef } from 'react'
import { LandingNavbar } from './LandingNavbar'
import { DesktopCanvasHero } from './DesktopCanvasHero'
import { ScrollMorphStory } from './ScrollMorphStory'
import { CommercialManifestoSection } from './CommercialManifestoSection'
import { AudienceSegmentsSection } from './AudienceSegmentsSection'
import { ScopeComparisonSection } from './ScopeComparisonSection'
import { CommercialStepsSection } from './CommercialStepsSection'
import { FaqSection } from './FaqSection'
import { LandingFooter } from './LandingFooter'
import { useScrollGlassThrottle } from './useLandingInteractions'

interface LandingPageProps {
  onGoToLogin: () => void
}

export function LandingPage({ onGoToLogin }: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  useScrollGlassThrottle(rootRef)

  return (
    <div ref={rootRef} className="min-h-screen bg-[#F7F6F2] text-[#0B1220] overflow-x-clip">
      <LandingNavbar onGoToLogin={onGoToLogin} />
      <main>
        <DesktopCanvasHero onGoToLogin={onGoToLogin} />
        <ScrollMorphStory />
        <CommercialManifestoSection />
        <AudienceSegmentsSection />
        <ScopeComparisonSection />
        <CommercialStepsSection />
        <FaqSection />
      </main>
      <LandingFooter onGoToLogin={onGoToLogin} />
    </div>
  )
}
