#!/bin/sh
# Host Info Stick agent for Linux with systemd.
#   sudo sh install.sh            installs the agent
#   sudo sh install.sh --remove   removes it
#   sudo sh install.sh --once     shows the name and address one time, installs nothing
#   sudo sh install.sh --portable the same, but runs until Ctrl+C or until you disconnect the board
cd "$(dirname "$0")" || exit 1
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
A=/usr/local/sbin/hostinfostick-agent
S=/etc/systemd/system/hostinfostick@.service
U=/etc/udev/rules.d/99-hostinfostick.rules

port() {
  for l in /dev/serial/by-id/usb-*_HostInfoStick_*; do
    [ -e "$l" ] && { basename "$(readlink -f "$l")"; return 0; }
  done
  return 1
}

if [ "$1" = --once ]; then
  P=$(port) || { echo "The Host Info Stick is not found."; exit 1; }
  timeout 8 sh ./hostinfostick-agent "/dev/$P"
  echo "Done. Nothing was installed."
  exit 0
fi

if [ "$1" = --portable ]; then
  P=$(port) || { echo "The Host Info Stick is not found."; exit 1; }
  echo "Portable mode. Nothing is installed. Push Ctrl+C to stop."
  exec sh ./hostinfostick-agent "/dev/$P"
fi

command -v systemctl >/dev/null && [ -d /run/systemd/system ] || { echo "This computer does not use systemd. Use --once."; exit 1; }

if [ "$1" = --remove ]; then
  P=$(port) && systemctl stop "hostinfostick@$P.service" 2>/dev/null
  rm -f "$A" "$S" "$U"
  systemctl daemon-reload
  udevadm control --reload
  echo "The agent is removed."
  exit 0
fi

mkdir -p /usr/local/sbin
install -m 0755 hostinfostick-agent "$A" &&
install -m 0644 "hostinfostick@.service" "$S" &&
install -m 0644 99-hostinfostick.rules "$U" || { echo "The installation failed."; exit 1; }
systemctl daemon-reload
udevadm control --reload
P=$(port) || { echo "The agent is installed. Now connect the Host Info Stick."; exit 0; }
# The board is already connected: use the new rule for its port, then start the agent again.
udevadm trigger --action=change --name-match="/dev/$P"
udevadm settle --timeout=10
systemctl reset-failed "hostinfostick@$P.service" 2>/dev/null
systemctl restart "hostinfostick@$P.service"
sleep 5
if systemctl is-active --quiet "hostinfostick@$P.service"; then
  echo "The agent is installed. Look at the screen of the Host Info Stick."
else
  echo "The agent is installed, but it does not operate. Its last messages:"
  journalctl -u "hostinfostick@$P.service" -n 5 --no-pager
  exit 1
fi
