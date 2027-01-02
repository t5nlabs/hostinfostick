# Host Info Stick

A USB stick with a small screen that shows the name and the IP address of the computer that it is in.

<img src="docs/photo.jpg" width="360" alt="The stick on a desk. Its screen shows Host Info Stick 0.4.5 and Waiting for agent.">

With the agent on the computer, the screen shows the name and the address (picture from a simulated screen):

<img src="docs/screen.png" width="360" alt="A screen with the name my-server and the address 192.168.1.50.">

Use it on a server or a mini PC that has no monitor. A small program on the computer, the agent, sends the name and the address to the stick through USB. The installer of the agent is on the stick.

A [T5N Labs](https://t5nlabs.com) project. [Read the article](https://t5nlabs.com/articles/usb-stick-shows-which-server/): why we built it, how it works and its limits.

## What it does

- Shows the host name and the IPv4 address, and shows a change of the address.
- Operates with nobody signed in, because the agent is a service.
- Carries the agent installer for Windows and Linux on a small read-only USB drive.
- Turns the picture in four directions.

## What it does not do

- It cannot show the address **before** the agent is on the computer. You need access to the computer one time.
- It does not type, and it does not control the computer.
- It does not use Wi-Fi, the internet or an account.
- It does not know if the agent stops. The screen keeps the last name and address until the stick starts again.

## What you need

| Item | Details |
|---|---|
| Board | [Waveshare ESP32-S3-LCD-1.47](https://www.waveshare.com/esp32-s3-lcd-1.47.htm), with the USB-A plug and no touch screen. This is not an affiliate link |
| To write the firmware | Google Chrome, Microsoft Edge, or Firefox 151 or later, on a computer |
| For the agent | Windows, or Linux with systemd |

The versions of the board with a touch screen and the version 1.47B are different boards. We have not tested them.

## Install

1. **Write the firmware.** Open the [installer page](https://t5nlabs.com/projects/host-info-stick/install/), connect the board, and follow the steps.
2. **Connect the stick** to the computer that you want to identify. The screen shows "Waiting for agent", and a drive with the name `HOSTINFO` appears.
3. **Install the agent** from that drive:

| System | Command | To remove it |
|---|---|---|
| Windows | Open `Install.cmd`, and approve the administrator prompt | `Remove.cmd` |
| Linux | `sudo sh install.sh` in the folder `linux` | `sudo sh install.sh --remove` |

On a Linux server with no desktop, you must connect the drive by hand first. Read `README.txt` on a different computer before you start: it has the commands.

The name and the address show on the screen after some seconds. You can also use the stick without an installation: see `README.txt` on the drive.

## Known problem in version 0.4.5

On a Raspberry Pi OS desktop, the agent does not show the name and the address. The log says `cannot create /dev/ttyACM0: Permission denied`. This can also occur on other Linux computers that have the package `openocd`: its USB rule gives the port to a different group. We will correct this in the next version.

Until then, run this on the computer after the installation. Then disconnect the stick and connect it again:

```
echo 'ACTION!="remove", SUBSYSTEM=="tty", KERNEL=="ttyACM*", ATTRS{idVendor}=="303a", ATTRS{product}=="HostInfoStick", GROUP="dialout", MODE="0660"' | sudo tee /etc/udev/rules.d/99-hostinfostick-group.rules
sudo udevadm control --reload
```

## Buttons and commands

| Action | Result |
|---|---|
| Push BOOT quickly | The picture turns 90 degrees. The stick remembers the direction |
| Hold BOOT for 10 seconds | Factory reset: the usual direction, and the drive is on. Release the button before zero to stop the reset |
| Send `DRIVE 0` or `DRIVE 1` through the serial port | Turns the USB drive off or on |

Do not hold BOOT while you connect the stick. The chip then goes into write mode, and the screen stays dark. Disconnect it and connect it again.

## Tested

| Item | Tested with versions 0.4.4 and 0.4.5, on 2026-12-29 |
|---|---|
| Board | One Waveshare ESP32-S3-LCD-1.47 |
| Agent | Windows 11 and Debian 13: installation, connection again, removal |
| Full installation by one other person | Windows: 3 minutes, no problems |
| Browser installer | Chrome, Edge and Firefox on Windows |
| Restart of the computer | The Windows agent starts again by itself |
| Problem | Raspberry Pi OS desktop, tested on 2027-01-01: see **Known problem in version 0.4.5** |
| Not tested | Other systems |
| Does not operate | The browser installer in DuckDuckGo for Windows |

## Security

- The firmware has no Wi-Fi, keyboard or mouse function. It cannot connect to a network or type.
- The drive is read-only for the computer.
- Any program on the computer that can use the serial port can send commands to the stick, with no password. The commands change the screen, the settings and the firmware mode.
- On Windows, the agent runs as SYSTEM, from a folder that only an administrator can change. On Linux, it runs as a temporary user with few rights.
- The screen shows the name and address to all persons who can see it.

To report a security problem, see [SECURITY.md](SECURITY.md).

## Change it

[DEVELOPMENT.md](DEVELOPMENT.md) tells you how to compile the firmware. [CONTRIBUTING.md](CONTRIBUTING.md) tells you how to help.

## Licence

The code has the [MIT licence](LICENSE). Commercial use of the code is permitted.

The licence does not include the T5N Labs name, logo and characters. **You must not sell anything that has them:** see [NAME-AND-LOGO.md](NAME-AND-LOGO.md). [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) has the licences of the libraries.
