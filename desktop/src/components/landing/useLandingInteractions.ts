import { useEffect, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'

/**
 * Padrão HeyClicky (.glass-cheap): suspende filtros pesados de backdrop-filter
 * enquanto o usuário está rolando a página e restaura 150ms após o scroll parar.
 */
export function useScrollGlassThrottle(containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let timer: number | undefined

    const onScroll = () => {
      el.classList.add('glass-cheap')
      if (timer !== undefined) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        el.classList.remove('glass-cheap')
      }, 150)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (timer !== undefined) window.clearTimeout(timer)
      el.classList.remove('glass-cheap')
    }
  }, [containerRef])
}

/**
 * Padrão HeyClicky (.sec-dim): reduz contraste de seções fora de foco e
 * ilumina suavemente quando a seção entra na área útil de leitura.
 */
export function useSectionFocus(sectionRef: RefObject<HTMLElement | null>) {
  const prefersReducedMotion = useReducedMotion()
  const [focused, setFocused] = useState(Boolean(prefersReducedMotion))

  useEffect(() => {
    if (prefersReducedMotion) {
      setFocused(true)
      return
    }
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setFocused(true)
      return
    }

    const io = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setFocused(true)
            io.unobserve(entry.target)
          }
        }
      },
      { rootMargin: '-14% 0px -14% 0px' },
    )

    io.observe(el)
    return () => io.disconnect()
  }, [sectionRef, prefersReducedMotion])

  return focused
}

/**
 * Padrão HeyClicky (--gx / --gy spring): brilho especular com mola amortecida
 * que só roda requestAnimationFrame enquanto há movimento residual (> 0.1px),
 * restrito a dispositivos com ponteiro fino.
 */
export function useSpringGloss(targetRef: RefObject<HTMLElement | null>) {
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    const el = targetRef.current
    if (!el || prefersReducedMotion) return
    if (typeof window === 'undefined') return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    const ac = new AbortController()
    const { signal } = ac

    let tx = el.offsetWidth / 2
    let ty = el.offsetHeight / 2
    let x = tx
    let y = ty
    let vx = 0
    let vy = 0
    let active = false
    let rafId = 0

    const tick = () => {
      vx = (vx + (tx - x) * 0.12) * 0.62
      vy = (vy + (ty - y) * 0.12) * 0.62
      x += vx
      y += vy

      el.style.setProperty('--gx', `${x.toFixed(1)}px`)
      el.style.setProperty('--gy', `${y.toFixed(1)}px`)

      const settled =
        Math.abs(tx - x) < 0.1 &&
        Math.abs(ty - y) < 0.1 &&
        Math.abs(vx) < 0.05 &&
        Math.abs(vy) < 0.05

      if (active || !settled) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        rafId = 0
        x = tx
        y = ty
        el.style.setProperty('--gx', `${x.toFixed(1)}px`)
        el.style.setProperty('--gy', `${y.toFixed(1)}px`)
        el.classList.remove('follow')
      }
    }

    const startRaf = () => {
      if (!rafId) rafId = window.requestAnimationFrame(tick)
    }

    el.addEventListener(
      'pointerenter',
      () => {
        active = true
        tx = x = el.offsetWidth / 2
        ty = y = el.offsetHeight / 2
        vx = 0
        vy = 0
        el.style.setProperty('--gx', `${x}px`)
        el.style.setProperty('--gy', `${y}px`)
        el.classList.add('follow')
        startRaf()
      },
      { signal },
    )

    el.addEventListener(
      'pointermove',
      e => {
        if (!active) return
        const rect = el.getBoundingClientRect()
        tx = e.clientX - rect.left
        ty = e.clientY - rect.top
        startRaf()
      },
      { signal },
    )

    el.addEventListener(
      'pointerleave',
      () => {
        active = false
        tx = el.offsetWidth / 2
        ty = el.offsetHeight / 2
        startRaf()
      },
      { signal },
    )

    return () => {
      ac.abort()
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [targetRef, prefersReducedMotion])
}
