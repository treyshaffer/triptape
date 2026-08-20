/**
 * Re-export shim. The palette helpers now live in src/ui/tokens; components
 * still import from here so the move did not have to touch every call site.
 */
export {
  hexToRgb,
  luminance,
  alpha,
  lift,
  ink,
  spectrum,
  cityColor,
  cityWash,
  oklchHue,
  paletteForHue,
  PALETTE_BY_HUE,
  LEG_COLORS,
  legColor,
} from '../ui/tokens';
