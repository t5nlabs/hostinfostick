// Boot splash: the logo in the center of the screen. No hardware code here, so that it can be tested on a computer.
#pragma once
#include "logo.h"

template <class G> void drawSplash(G *g) {
  const Logo &l = g->width() > g->height() ? LOGO_WIDE : LOGO_TALL;
  const int x0 = (g->width() - l.w) / 2, y0 = (g->height() - l.h) / 2, stride = (l.w + 1) / 2;
  uint16_t row[320];
  g->fillScreen(LOGO_COLOURS[0]);
  for (int y = 0; y < l.h; y++) {
    const uint8_t *d = l.data + y * stride;
    for (int x = 0; x < l.w; x++) row[x] = LOGO_COLOURS[x & 1 ? d[x / 2] & 15 : d[x / 2] >> 4];
    g->draw16bitRGBBitmap(x0, y0 + y, row, l.w, 1);
  }
}
