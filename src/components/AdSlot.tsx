import { useEffect } from 'react'
import { adConfig, mountDisplayAd } from '@/lib/ads'

const configured = adConfig.provider === 'admanager' && Boolean(adConfig.bannerSlot)

/**
 * A display banner that sits between sections, well away from the tool. It
 * shows only when VITE_AD_PROVIDER and VITE_AD_BANNER_SLOT are set, and keeps
 * a fixed height so nothing jumps when the ad arrives.
 */
export function AdSlot() {
  useEffect(() => {
    if (configured) void mountDisplayAd('clearcut-banner-slot')
  }, [])
  if (!configured) return null
  return (
    <aside className="ad" aria-label="Advertisement">
      <div id="clearcut-banner-slot" />
    </aside>
  )
}
