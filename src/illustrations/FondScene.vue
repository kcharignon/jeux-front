<template>
  <!-- Decor de fond tres discret : la table, la lampe, un de et un pion. Jamais de texte dedans. -->
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 400 240"
    aria-hidden="true"
    focusable="false"
    preserveAspectRatio="xMidYMax slice"
  >
    <ellipse cx="206" cy="124" rx="190" ry="104" fill="var(--illu-halo-ombre)" />
    <ellipse cx="200" cy="118" rx="190" ry="104" fill="var(--illu-halo)" />
    <ellipse cx="200" cy="214" rx="196" ry="30" fill="var(--illu-bois-ombre)" />
    <ellipse cx="200" cy="208" rx="196" ry="30" fill="var(--illu-bois)" />
    <ellipse cx="200" cy="204" rx="100" ry="15" fill="var(--illu-lumiere)" />
    <line
      x1="200"
      y1="0"
      x2="200"
      y2="30"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
    />
    <path d="M166 74 Q166 34 204 32 Q242 34 242 74 Z" fill="var(--illu-ambre-ombre)" />
    <path d="M162 70 Q162 30 200 28 Q238 30 238 70 Z" fill="var(--illu-ambre)" />
    <ellipse cx="200" cy="72" rx="20" ry="6" fill="var(--illu-lumiere)" />
    <rect x="84" y="170" width="44" height="44" rx="12" fill="var(--illu-creme-ombre)" />
    <rect x="80" y="166" width="44" height="44" rx="12" fill="var(--illu-halo)" />
    <circle cx="94" cy="180" r="4.5" fill="var(--illu-bois-ombre)" />
    <circle cx="110" cy="196" r="4.5" fill="var(--illu-bois-ombre)" />
    <path d="M286 212 Q286 184 312 170 Q338 184 338 212 Z" fill="var(--illu-creme-ombre)" />
    <circle cx="312" cy="152" r="17" fill="var(--illu-creme-ombre)" />
  </svg>
</template>
