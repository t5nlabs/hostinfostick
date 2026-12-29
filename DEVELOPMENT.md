# Development

## Folders

| Folder | Content |
|---|---|
| `firmware/hostinfostick/` | Arduino program |
| `agent/windows/` | Agent for Windows, in PowerShell |
| `agent/linux/` | Agent for Linux with systemd, as a shell script |
| `drive/` | The other files of the USB drive |
| `installer/` | Page of the browser installer |
| `tools/` | Programs that make and test the parts |

After each change in `agent/` or `drive/`, run `python tools/make-drive.py`. It writes `firmware/hostinfostick/drive.h`, which is the USB drive.

## Compile

You need Arduino CLI 1.6.1, the board package `esp32:esp32` 4.0.0 and the library `GFX Library for Arduino` 1.7.0.

```
arduino-cli core install esp32:esp32@4.0.0 --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli lib install "GFX Library for Arduino@1.7.0"
arduino-cli compile --build-path build --fqbn esp32:esp32:esp32s3:USBMode=default,CDCOnBoot=default,FlashSize=16M,PartitionScheme=app3M_fat9M_16MB,PSRAM=opi firmware/hostinfostick
```

`CDCOnBoot` must be `default`. The program starts USB itself, so that the USB device name is correct before the computer reads it.

## Names

The product name is Host Info Stick. The USB device name is `HostInfoStick`, with no spaces, because the agents and the Linux device path use it.

## Write the firmware

- **From a browser:** make the installer page as shown below.
- **On Windows, with esptool:** copy `build/hostinfostick.ino.bin` to `tools/`, then run `tools/upload-app.ps1 hostinfostick.ino.bin`.

## Browser installer

The installer is a folder of static files. It needs no other server.

```
npm pack esp-web-tools@10.5.2
python tools/make-installer.py --build build --tools esp-web-tools-10.5.2.tgz --out site
python tools/test-installer.py --build build --site site
```

- The page must have an HTTPS address, or `localhost` for a test.
- The page has the look of t5nlabs.com. Its logo and fonts are in `installer/brand/`. If you change the program for your own use, replace the logo: see `NAME-AND-LOGO.md`.
- The page asks the board for its version. If the board has this firmware, the page starts write mode through USB, and BOOT is not necessary.
- An update keeps the settings. The user can select a full erase.
- The files operate with a strict content security policy that permits only the same website.
- `test-installer.py` uses a simulated board. It needs Playwright and Google Chrome. It does not replace a test on a real board.

## Serial commands

Send one command on each line. `tools/send.ps1 "PING"` does this on Windows.

| Command | Result |
|---|---|
| `PING` | The firmware version |
| `INFO <name> <address>` | Shows the name and the address |
| `STATUS` | Tells what the screen shows |
| `ROTATE` | Turns the picture 90 degrees |
| `DRIVE 0`, `DRIVE 1` | Turns the USB drive off or on, and restarts the board |
| `CONFIG` | Tells the settings |
| `REBOOT` | Restarts the board |
| `BOOTLOADER` | Starts write mode |

## Boot splash

The screen shows the T5N Labs logo for 1.5 seconds at each start. The USB functions start behind it. The picture is in `logo.h`, made by `tools/make-logo.py`. If you publish a changed version, use your own picture: see [NAME-AND-LOGO.md](NAME-AND-LOGO.md).
