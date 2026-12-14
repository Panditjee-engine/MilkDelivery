"""Loaded before test collection. No outbound sockets or local dotenv secrets."""
import os
import socket

def denied(*args, **kwargs):
    raise RuntimeError('QA safety guard: network access denied; use an explicit mock')

socket.socket.connect = denied
socket.socket.connect_ex = denied
socket.create_connection = denied
socket.getaddrinfo = denied
socket.socket.sendto = denied
os.environ.update(MONGO_URL='mongodb://127.0.0.1:1/qa_isolated?serverSelectionTimeoutMS=100', DB_NAME='qa_isolated', SECRET_KEY='qa-only-not-a-production-secret', RUN_LOCAL_BOTTLE_TESTS='0')
import dotenv
dotenv.load_dotenv = lambda *args, **kwargs: False

