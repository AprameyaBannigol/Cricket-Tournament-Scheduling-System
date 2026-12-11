// Framer Motion presets — restrained for professional feel
export const motionPresets = {
  fadeIn: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: 0.2 },
  },
  slideUp: {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -4 },
    transition: { duration: 0.25, ease: [0.4, 0, 0.2, 1] },
  },
  staggerChildren: {
    animate: { transition: { staggerChildren: 0.05 } },
  },
}
