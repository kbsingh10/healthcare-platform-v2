#!/bin/sh
# Certbot renews certificates in its own container; reload Nginx twice a day to pick them up.
( while :; do sleep 12h; nginx -s reload; done ) &
