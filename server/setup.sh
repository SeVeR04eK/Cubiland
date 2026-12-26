#!/bin/sh
# Prepares a new server with Ubuntu 24.04 for Cubiland. Run it once, as root:
#   scp server/setup.sh root@SERVER:  &&  ssh root@SERVER sh setup.sh
# It installs Docker, creates the user "cubiland", and closes everything except
# SSH with a key, HTTP and HTTPS. Running it again does no harm.
set -eu

fail() {
    echo "$1" >&2
    exit 1
}

[ "$(id -u)" = 0 ] || fail "Run this as root."
. /etc/os-release
[ "$ID" = ubuntu ] || fail "This is for Ubuntu, not for $ID."
# Signing in with a password is switched off below.
[ -s /root/.ssh/authorized_keys ] || fail "Add your SSH key to /root/.ssh/authorized_keys first."

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -q -y
# Ubuntu installs security updates by itself with unattended-upgrades.
apt-get install -q -y ca-certificates curl git openssh-server ufw unattended-upgrades

# Docker from its own packages, because those of Ubuntu are older.
install -d -m 755 /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
cat > /etc/apt/sources.list.d/docker.list << EOF
deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable
EOF
apt-get update -q
apt-get install -q -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Building the images needs more memory than running them.
if [ -z "$(swapon --show --noheadings)" ]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

id cubiland > /dev/null 2>&1 || useradd --create-home --shell /bin/bash cubiland
usermod --append --groups docker cubiland
install -d -m 700 -o cubiland -g cubiland /home/cubiland/.ssh
# Later runs leave the keys that were added since.
if [ ! -e /home/cubiland/.ssh/authorized_keys ]; then
    install -m 600 -o cubiland -g cubiland /root/.ssh/authorized_keys /home/cubiland/.ssh/authorized_keys
fi

cat > /etc/ssh/sshd_config.d/10-cubiland.conf << EOF
PasswordAuthentication no
PermitRootLogin prohibit-password
EOF
sshd -t
systemctl try-reload-or-restart ssh

# Docker opens the ports of Nginx past this firewall. No other container has any.
ufw allow OpenSSH
ufw allow 80,443/tcp
ufw --force enable

echo "Done. Go on as the user cubiland: ssh cubiland@SERVER"
