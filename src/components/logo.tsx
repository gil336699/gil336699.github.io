// Gil's marks. Logo 3, GiL with arched openings and the C cut as a slot, sits in the header, where it has room
// and its thin walls match the drawing lines. Logo 2, a bold G in a square ring, is the tab and home-screen icon
// (public/favicon.svg), because only a mark that heavy stays clear at 16 px.

/**
 * Logo 3, from Gil's GilWebsiteLogo_3.svg, in his own coordinates (points): the mark is the 56.7 pt (20 mm)
 * square at (14.17, 14.17) on an 85.04 pt (30 mm) artboard. One path in one colour. Its frame and its openings
 * run in opposite directions, so the default nonzero fill cuts the openings out.
 */
export const LOGO_3 =
  'M14.17,14.17v56.7h56.7V14.17H14.17ZM32.88,32.13h-2.27c-3.13,0-5.66,2.53-5.66,5.67v13.7c0,.78.63,1.41,1.41,1.41h0c.79,0,1.42-.63,1.42-1.41v-13.7c0-1.57,1.27-2.84,2.83-2.84h2.27c1.57,0,2.84,1.27,2.84,2.84v30.23h-18.71V17.01h18.71v12.28C35.72,30.86,34.45,32.13,32.88,32.13ZM46.49,52.91v15.12h-7.94v-30.23c0-1.57,1.27-2.84,2.84-2.84h2.26c1.57,0,2.84,1.27,2.84,2.84V52.91ZM43.65,32.13h-2.26c-1.57,0-2.84-1.27-2.84-2.84v-12.28h7.94v12.28C46.49,30.86,45.22,32.13,43.65,32.13ZM68.03,68.03h-18.71V17.01h7.94v30.23c0,3.13,2.54,5.67,5.67,5.67h5.1V68.03ZM68.03,24.57v7.56h-2.83v-11.15c0-.63-.51-1.14-1.14-1.14h0c-.62,0-1.13.51-1.13,1.14v25.13c0,.63.51,1.13,1.13,1.13h0c.63,0,1.14-.5,1.14-1.13v-11.15h2.83v15.12h-5.1c-1.57,0-2.84-1.27-2.84-2.84v-30.23h7.94V24.57Z'

/** The viewBox crops the artboard to the mark's frame, so the mark fills its box. */
export const LOGO_3_VIEWBOX = '14.17 14.17 56.7 56.7'

/** Logo 3 in the ink colour. It is decoration: the link around it carries the name. */
export function Logo() {
  return (
    <svg className="logo" viewBox={LOGO_3_VIEWBOX} aria-hidden="true" focusable="false">
      <path d={LOGO_3} />
    </svg>
  )
}
