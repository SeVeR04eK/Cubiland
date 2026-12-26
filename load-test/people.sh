#!/bin/sh
# Runs in the k6 container. Without an address for each person, all of them
# together would run into the rate limit for one.
set -eu
last=99
while [ "$last" -lt 249 ]; do
    last=$((last + 1))
    ip address add "172.30.80.$last/24" dev eth0
done
exec k6 run --quiet --local-ips=172.30.80.100-172.30.80.249 /load-test/people.js
