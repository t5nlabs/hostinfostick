// Host Info Stick: shows the name and the IP address of the computer that it is connected to.
// It is a USB serial port and a read-only USB drive. It has no Wi-Fi, and it is not a keyboard or a mouse.
// Board: Waveshare ESP32-S3-LCD-1.47 (ST7789, 172x320)
// BOOT button: a short push turns the picture 90 degrees. The board remembers the direction.
//   A push of 10 seconds is the factory reset: the usual direction, and the drive is on.
//   (Do not hold BOOT while you connect the board: the chip then goes into write mode.)
// Serial commands, one for each line:
//   PING                 -> PONG
//   INFO <name> <ip>     -> shows the name and the IP address
//   STATUS               -> tells what the screen shows
//   ROTATE               -> turns the picture 90 degrees, the same as the button
//   DRIVE 0 | DRIVE 1    -> turns the USB drive off or on, and restarts the board
//   REBOOT               -> restarts the board
//   BOOTLOADER           -> goes into write mode for new firmware
//   CONFIG               -> tells the settings
// Compile with CDCOnBoot=default. The program starts USB itself, so that the
// product name "HostInfoStick" is set before the computer reads it.
#include <Arduino.h>
#include <Arduino_GFX_Library.h>
#include <Preferences.h>
#include "USB.h"
#include "USBCDC.h"
#include "esp32-hal-tinyusb.h"
#define FW_VERSION "0.4.5"   // before layout.h, because the screen title shows it
#include "layout.h"
#include "splash.h"
#include "USBMSC.h"
#include "drive.h"

static const int PIN_MOSI = 45, PIN_SCLK = 40, PIN_CS = 42;
static const int PIN_DC = 41, PIN_RST = 39, PIN_BL = 48;
static const int PIN_BOOT = 0;
static const uint8_t DEFAULT_ROTATION = 1;

Arduino_DataBus *bus = new Arduino_ESP32SPI(PIN_DC, PIN_CS, PIN_SCLK, PIN_MOSI, GFX_NOT_DEFINED);
// The 172-pixel panel is in the center of a 240-pixel controller: offset 34.
Arduino_GFX *gfx = new Arduino_ST7789(bus, PIN_RST, DEFAULT_ROTATION, true, 172, 320, 34, 0, 34, 0);

USBCDC HostSerial;
Preferences prefs;

String hostName = "Waiting for agent";
String hostIp = "-";
String notice;              // countdown of the factory reset
bool driveOn = true;
bool known = false;         // an agent sent the name and the address
String line;
uint8_t rotation = DEFAULT_ROTATION;

// Boot splash: the logo stays for 1.5 seconds. A message or a push of BOOT replaces it immediately.
// All other functions start behind it.
static const uint32_t SPLASH_MS = 1500;
bool splashOn = false;
uint32_t splashAt = 0;

bool splashHolds() { return splashOn && millis() - splashAt < SPLASH_MS && !notice.length(); }

void drawScreen() {
  if (splashHolds()) return;
  splashOn = false;
  const char *status = notice.length() ? notice.c_str()
    : known ? "" : driveOn ? "Open the drive HOSTINFO" : "The drive is off";
  drawLayout(gfx, {hostName.c_str(), hostIp.c_str(), status, notice.length() > 0});
}

void rotateScreen() {
  rotation = (rotation + 1) % 4;
  gfx->setRotation(rotation);
  splashOn = false;
  drawScreen();
  prefs.putUChar("rotation", rotation);
}

void factoryReset() {
  prefs.clear();
  gfx->fillScreen(0);
  drawBlock(gfx, {"Factory reset done. Release the button.", 0xFFFF, 2, 40, 100});
  // A restart with BOOT held could put the chip in write mode.
  while (digitalRead(PIN_BOOT) == LOW) delay(20);
  delay(800);
  ESP.restart();
}

// A short push is 30 ms to 800 ms, and it operates on release. A push of 10 seconds is the factory reset.
void readButton() {
  static bool stable = false, last = false;
  static uint32_t changed = 0, pushed = 0;
  static int shown = 0;                   // the number on the screen, 0 = no countdown
  bool now = digitalRead(PIN_BOOT) == LOW;
  uint32_t t = millis();
  if (now != last) { last = now; changed = t; }
  if (stable && t - pushed >= 4000) {
    int left = 10 - (int)((t - pushed) / 1000);
    if (left <= 0) factoryReset();
    if (left != shown) { shown = left; notice = "Factory reset: " + String(left); drawScreen(); }
  }
  if (now == stable || t - changed < 30) return;
  stable = now;
  if (stable) { pushed = t; return; }
  if (shown) { shown = 0; notice = ""; drawScreen(); }
  else if (t - pushed <= 800) rotateScreen();
}

void saveDrive(bool on) {
  prefs.putBool("drive", on);
  delay(300);
  ESP.restart();
}

void handleLine(String s) {
  s.trim();
  if (s == "PING") {
    HostSerial.println("PONG " FW_VERSION);
  } else if (s == "STATUS") {
    HostSerial.println("STATUS " + hostName + "|" + hostIp);
  } else if (s.startsWith("INFO ")) {
    String rest = s.substring(5);
    int sp = rest.indexOf(' ');
    if (sp < 1) { HostSerial.println("ERR INFO needs a name and an IP address"); return; }
    String n = rest.substring(0, sp).substring(0, 50);
    String i = rest.substring(sp + 1).substring(0, 45);
    if (!known || n != hostName || i != hostIp) { known = true; hostName = n; hostIp = i; drawScreen(); }
    HostSerial.println("OK INFO");
  } else if (s == "ROTATE") {
    rotateScreen();
    HostSerial.println("OK ROTATE " + String(rotation));
  } else if (s == "DRIVE 0" || s == "DRIVE 1") {
    HostSerial.println("OK " + s);
    HostSerial.flush();
    saveDrive(s == "DRIVE 1");
  } else if (s == "REBOOT") {
    HostSerial.println("OK REBOOT");
    HostSerial.flush();
    delay(100);
    ESP.restart();
  } else if (s == "BOOTLOADER") {
    HostSerial.println("OK BOOTLOADER");
    HostSerial.flush();
    delay(100);
    usb_persist_restart(RESTART_BOOTLOADER);
  } else if (s == "CONFIG") {
    HostSerial.println(String("CONFIG drive=") + (driveOn ? 1 : 0) + " rotation=" + rotation + " heap=" + ESP.getFreeHeap());
  } else if (s.length()) {
    HostSerial.println("ERR unknown command");
  }
}

// The USB drive is read-only. Its content is a part of this program (drive.h).
static int32_t driveRead(uint32_t lba, uint32_t offset, void *buffer, uint32_t size) {
  uint32_t at = lba * 512 + offset;
  uint32_t n = at < DRIVE_SIZE ? min(size, DRIVE_SIZE - at) : 0;
  if (n) memcpy(buffer, DRIVE + at, n);
  if (n < size) memset((uint8_t *)buffer + n, 0, size - n);
  return size;
}

static int32_t driveWrite(uint32_t, uint32_t, uint8_t *, uint32_t) { return -1; }

static void startDrive() {
  // Made only if it is on: the constructor adds the drive to the USB device.
  static USBMSC *msc = new USBMSC();
  msc->vendorID("T5N Labs");
  msc->productID("HostInfoStick");
  msc->productRevision("1.0");
  msc->onRead(driveRead);
  msc->onWrite(driveWrite);
  msc->isWritable(false);
  msc->mediaPresent(true);
  msc->begin(DRIVE_SECTORS, 512);
}

void setup() {
  pinMode(PIN_BOOT, INPUT_PULLUP);
  ledcAttach(PIN_BL, 20000, 10);          // 20 kHz: no stripes in the picture of a phone
  ledcWrite(PIN_BL, 0);
  prefs.begin("hinfostick", false);
  driveOn = prefs.getBool("drive", true);
  rotation = prefs.getUChar("rotation", DEFAULT_ROTATION) % 4;
  gfx->begin();
  gfx->setRotation(rotation);
  drawSplash(gfx);
  splashOn = true;
  splashAt = millis();
  ledcWrite(PIN_BL, 1024);
  // A computer that opens or closes the port must not restart the board.
  HostSerial.enableReboot(false);
  HostSerial.begin(115200);
  if (driveOn) startDrive();
  USB.productName("HostInfoStick");
  USB.manufacturerName("T5N Labs");
  USB.begin();
}

void loop() {
  while (HostSerial.available()) {
    char c = HostSerial.read();
    if (c == '\n') { handleLine(line); line = ""; }
    else if (line.length() < 400) line += c;
  }
  readButton();
  if (splashOn && !splashHolds()) drawScreen();
  delay(2);
}
