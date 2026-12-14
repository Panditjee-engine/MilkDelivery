"""Permit only this runner's temporary MongoDB; block all other network access."""
import os
import socket
port = int(os.environ['QA_MONGO_PORT'])
original_connect = socket.socket.connect
original_resolve = socket.getaddrinfo
def connect(self, address):
    if not isinstance(address, tuple) or address[:2] != ('127.0.0.1', port):
        raise RuntimeError('QA: only disposable MongoDB may be contacted')
    return original_connect(self, address)
def resolve(host, requested_port, *args, **kwargs):
    if host != '127.0.0.1' or int(requested_port) != port:
        raise RuntimeError('QA: external DNS/network denied')
    return original_resolve(host, requested_port, *args, **kwargs)
socket.socket.connect = connect
socket.getaddrinfo = resolve
def denied(*a, **k): raise RuntimeError('QA: network denied')
socket.socket.connect_ex = denied
socket.socket.sendto = denied
import dotenv
dotenv.load_dotenv = lambda *a, **k: False
