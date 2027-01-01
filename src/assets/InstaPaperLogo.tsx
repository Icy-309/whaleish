const LOGO_SRC = '/whaleish-logo.jpg'

export default function InstaPaperLogo({
 size = 28
}: {
 size?: number
}) {
 return (
  <span className="ip-logo" aria-label="WHALEISH PAPER">
   <img
    src={LOGO_SRC}
    width={size}
    height={size}
    alt=""
    decoding="async"
    draggable={false}
   />
  </span>
 )
}