import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LamionLink — Barangay Lamion Services Portal',
    short_name: 'LamionLink',
    description:
      'Digital barangay portal for Barangay Lamion, Municipality of Bongao, Province of Tawi-Tawi.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#F8FAFC',
    theme_color: '#0A3A2A',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/bongao-logo.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/bongao-logo.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },

      
    ],
  }
}