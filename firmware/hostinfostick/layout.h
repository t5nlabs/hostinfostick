// Screen layout for the Host Info Stick. No hardware code here, so that it can be tested on a computer.
#pragma once
#include <string>
#include <vector>

#define PRODUCT_NAME "Host Info Stick"   // the name for people; the USB name is HostInfoStick

static const int CHAR_W = 6, CHAR_H = 8;  // built-in font, size 1

// Divides text into lines. It breaks after "-", ".", ":" or a space if possible.
inline std::vector<std::string> splitText(const std::string &text, size_t maxChars) {
  std::vector<std::string> out;
  std::string rest = text;
  while (rest.length() > maxChars) {
    size_t cut = maxChars;
    if (rest[maxChars] != ' ') {
      size_t p = rest.find_last_of(' ', maxChars - 1);
      if (p == std::string::npos) p = rest.find_last_of("-.:", maxChars - 1);
      if (p != std::string::npos) cut = p + 1;
    }
    std::string l = rest.substr(0, cut);
    while (!l.empty() && l.back() == ' ') l.pop_back();
    out.push_back(l);
    rest = rest.substr(cut);
    while (!rest.empty() && rest.front() == ' ') rest.erase(0, 1);
  }
  out.push_back(rest);
  return out;
}

struct Block { const char *text; uint16_t color; int maxSize; int y; int maxHeight; int x = 10; int width = 0; };   // width 0 = to the right margin

// Draws the text as large as possible in its area.
template <class G> void drawBlock(G *g, const Block &b) {
  const int width = b.width ? b.width : g->width() - 2 * b.x;
  for (int size = b.maxSize; size >= 1; size--) {
    size_t chars = (width + size) / (CHAR_W * size);
    auto lines = splitText(b.text, chars);
    int step = CHAR_H * size + 2 * size;
    if ((int)lines.size() * step - 2 * size > b.maxHeight && size > 1) continue;
    g->setTextSize(size);
    g->setTextColor(b.color);
    int y = b.y;
    for (auto &l : lines) {
      if (y + CHAR_H * size > b.y + b.maxHeight) break;
      g->setCursor(b.x, y);
      g->print(l.c_str());
      y += step;
    }
    return;
  }
}

struct ScreenData { const char *host, *ip, *status; bool alert; };

template <class G> void drawLayout(G *g, const ScreenData &d) {
  const uint16_t CYAN_ = 0x07FF, WHITE_ = 0xFFFF, GREEN_ = 0x07E0, YELLOW_ = 0xFFE0, RED_ = 0xC000;
  bool wide = g->width() > g->height();
  g->fillScreen(0);
  g->setTextWrap(false);
  // During a warning, the bottom of the screen is red.
  int bar = wide ? 136 : 244;
  if (d.alert) g->fillRect(0, bar, g->width(), g->height() - bar, RED_);
  uint16_t st = d.alert ? WHITE_ : YELLOW_;
  if (wide) {
    drawBlock(g, {PRODUCT_NAME " " FW_VERSION, CYAN_, 2, 8, 16});
    drawBlock(g, {d.host, WHITE_, 3, 32, 36});
    drawBlock(g, {d.ip, GREEN_, 3, 74, 24});
    drawBlock(g, {d.status, st, 2, 146, 16});
  } else {
    drawBlock(g, {PRODUCT_NAME " " FW_VERSION, CYAN_, 2, 8, 36});
    drawBlock(g, {d.host, WHITE_, 3, 54, 84});
    drawBlock(g, {d.ip, GREEN_, 3, 152, 54});
    drawBlock(g, {d.status, st, 2, 254, 56});
  }
}
