const icons = {
  next: 'M4 12h16m-7-7 7 7-7 7',
  enter: 'M5 19 19 5M5 5h14v14',
  down: 'M4 8l8 8 8-8',
  play: 'M6 4v16l14-8Z',
  close: 'M5 5l14 14M5 19 19 5',
  menu: 'M2 7h20M2 16h20',
  download: 'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
}

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill={name === 'play' ? 'currentColor' : 'none'}>
    <path d={icons[name]} />
  </svg>
}
