import { Link } from 'react-router'

export function Logo() {
  return (
    <Link
      to="/"
      className="flex min-h-11 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <img src="/favicon.svg" alt="" width={30} height={30} />
      <span className="text-[0.95rem] leading-tight font-semibold tracking-tight">Hidden Charges Detector</span>
    </Link>
  )
}
