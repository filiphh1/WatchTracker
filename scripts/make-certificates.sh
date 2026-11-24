#!/bin/sh
# Creates a private certificate authority (CA) and an HTTPS certificate for WatchTracker on your home network.
#
#   sh make-certificates.sh <folder> <address> [more addresses...]
#   e.g.  sh make-certificates.sh /share/watchtracker/certs 192.168.1.50 homeassistant.local
#
# Addresses are the IPs and/or names you will type in the browser. Needs only `openssl`.
# Results:
#   <folder>/app/server-cert.pem, server-key.pem -> what the app uses (mount <folder>/app as /certs)
#   <folder>/ca/ca-cert.pem                      -> install this on every phone/computer once, so they trust the app
#   <folder>/ca/ca-key.pem                       -> keep private; only needed to renew the server certificate
# Running it again keeps an existing CA (devices stay trusted) and only renews the server certificate.
set -eu

if [ "$#" -lt 2 ]; then
  echo "Usage: sh $0 <folder> <address> [more addresses...]" >&2
  exit 1
fi
dir=$1
shift
mkdir -p "$dir/ca" "$dir/app"
cd "$dir"
umask 077

# Subject alternative names: IPs as IP:, everything else as DNS:.
san=""
for a in "$@"; do
  case "$a" in
    *[!0-9.]*) entry="DNS:$a" ;;
    *) entry="IP:$a" ;;
  esac
  san="${san:+$san,}$entry"
done

if [ ! -f ca/ca-key.pem ] || [ ! -f ca/ca-cert.pem ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 3650 \
    -keyout ca/ca-key.pem -out ca/ca-cert.pem -subj "/CN=WatchTracker home CA" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" 2>/dev/null
  echo "Created a new CA: $dir/ca/ca-cert.pem"
else
  echo "Keeping the existing CA: $dir/ca/ca-cert.pem"
fi

cat >server.ext <<EOF
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=$san
EOF
openssl req -newkey rsa:2048 -nodes -sha256 -keyout app/server-key.pem -out server.csr -subj "/CN=$1" 2>/dev/null
# 825 days is the longest validity Apple devices accept for a server certificate.
openssl x509 -req -in server.csr -CA ca/ca-cert.pem -CAkey ca/ca-key.pem -CAcreateserial \
  -out app/server-cert.pem -days 825 -sha256 -extfile server.ext 2>/dev/null
rm -f server.csr server.ext ca/ca-cert.srl
chmod 644 ca/ca-cert.pem app/server-cert.pem

echo "Server certificate for $san (valid 825 days): $dir/app"
echo "Next: install ca/ca-cert.pem on your devices (see docs/INSTALL.md)."
