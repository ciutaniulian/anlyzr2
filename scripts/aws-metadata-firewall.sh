#!/usr/bin/env bash
set -euo pipefail
# Docker forwards before SNAT: only this fixed backend IP on this bridge gets IMDS.
# Containers drop NET_RAW and cannot attach host networking or alter their address.
iptables -w -N DOCKER-USER 2>/dev/null || iptables -w -L DOCKER-USER >/dev/null
iptables -w -N ANLYZR-METADATA 2>/dev/null || iptables -w -L ANLYZR-METADATA >/dev/null
iptables -w -C ANLYZR-METADATA -i br-anlyzr -s 172.30.77.10/32 -j RETURN 2>/dev/null ||
  iptables -w -I ANLYZR-METADATA 1 -i br-anlyzr -s 172.30.77.10/32 -j RETURN
iptables -w -C ANLYZR-METADATA -j REJECT 2>/dev/null ||
  iptables -w -A ANLYZR-METADATA -j REJECT
iptables -w -C DOCKER-USER -d 169.254.169.254/32 -j ANLYZR-METADATA 2>/dev/null ||
  iptables -w -I DOCKER-USER 1 -d 169.254.169.254/32 -j ANLYZR-METADATA
