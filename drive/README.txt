HOSTINFO

This drive is read-only. Its files put the name and the IP address of
this computer on the screen of the Host Info Stick.

WINDOWS
  Install.cmd        Installs the agent. Approve the administrator prompt.
  Run portable.cmd   Runs from this drive. Installs nothing. Stops when you
                     close the window or disconnect the board.
  Run one time.cmd   Shows the name and address, and stops. Installs nothing.
  Remove.cmd         Removes the agent.

LINUX (Debian and other systems with systemd)
  Open a terminal in the folder "linux" of this drive.
  sudo sh install.sh            Installs the agent.
  sudo sh install.sh --once     Shows the name and address. Installs nothing.
  sudo sh install.sh --portable Runs until Ctrl+C. Installs nothing.
  sudo sh install.sh --remove   Removes the agent.
  On a server with no desktop, connect the drive to its own folder first:
    sudo mkdir -p /run/hostinfo
    sudo mount -o ro /dev/disk/by-label/HOSTINFO /run/hostinfo
    cd /run/hostinfo/linux
  When you are done:
    cd /
    sudo umount /run/hostinfo
  Do not use /mnt. This can hide other drives of the server.

BUTTON "BOOT" ON THE BOARD
  Short push    Turns the picture 90 degrees.
  10 seconds    Factory reset. The drive is on again.

Made by T5N Labs.
