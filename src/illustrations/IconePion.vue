<template>
  <!-- La couleur du pion vient de --pion / --pion-ombre (posees par le parent), menthe par defaut. -->
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 120 120"
    aria-hidden="true"
    focusable="false"
  >
    <ellipse cx="60" cy="106" rx="36" ry="5" fill="var(--illu-encre)" opacity="0.16" />
    <ellipse cx="62" cy="94" rx="34" ry="10" fill="var(--pion-ombre, var(--illu-menthe-ombre))" />
    <path
      d="M65 94 Q65 64 62 52 Q91 64 91 94 Z"
      fill="var(--pion-ombre, var(--illu-menthe-ombre))"
    />
    <circle cx="62" cy="36" r="17" fill="var(--pion-ombre, var(--illu-menthe-ombre))" />
    <ellipse cx="60" cy="91" rx="34" ry="10" fill="var(--pion, var(--illu-menthe))" />
    <path d="M32 91 Q32 62 60 48 Q88 62 88 91 Z" fill="var(--pion, var(--illu-menthe))" />
    <circle cx="60" cy="34" r="17" fill="var(--pion, var(--illu-menthe))" />
    <ellipse
      cx="53"
      cy="28"
      rx="6"
      ry="4"
      transform="rotate(-35 53 28)"
      fill="var(--illu-blanc)"
      opacity="0.55"
    />
  </svg>
</template>
